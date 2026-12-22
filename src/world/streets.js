import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  extrudeToXZ,
  scaleUV,
  roundedRectRingShape,
  roundedRectPoints,
  resampleClosedPath,
  mulberry32,
  range
} from './utils.js';

/**
 * 真实道路系统（替代底图上的平面画线）：
 *  - 沥青路面（独立材质、6m 平铺颗粒）+ 路缘石 + 抬高人行道 + 草坡路肩
 *  - 车道边线 / 中线虚线 / 斑马线 / 停止线 / 双黄线
 *  - 井盖、雨水篦子
 *  - 百卉广场环路（圆角矩形环）、宁夏路（城市主干道）三维化
 *  - 校园草坡土丘（微地形起伏，树木自动避让）
 */

const ROAD_TOP = 0.05;
const WALK_TOP = 0.16;
const KERB_TOP = 0.2;
const KERB_W = 0.26;
const WALK_W = 2.4;
const VERGE_W = 1.8;

/** 从区间 seg 中挖掉 cuts（均为 [a,b]） */
function subtractIntervals(seg, cuts) {
  let segs = [seg];
  for (const [c0, c1] of cuts) {
    const out = [];
    for (const [a, b] of segs) {
      if (c1 <= a || c0 >= b) {
        out.push([a, b]);
        continue;
      }
      if (c0 > a) out.push([a, c0]);
      if (c1 < b) out.push([c1, b]);
    }
    segs = out;
  }
  return segs.filter(([a, b]) => b - a > 0.35);
}

/** 平面 Shape → 水平面片（朝上），用于实色标线环 */
function flatShape(shape, y) {
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.rotateY(Math.PI);
  g.translate(0, y, 0);
  return g;
}

/** 斜草坡条带（朝上法线自动判定） */
function vergeQuad(parts, horiz, a0, a1, pNear, pFar, yNear, yFar) {
  const P = (a, p, y) => (horiz ? [a, y, p] : [p, y, a]);
  const v = [P(a0, pNear, yNear), P(a1, pNear, yNear), P(a1, pFar, yFar), P(a0, pFar, yFar)];
  const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
  const w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
  const ny = u[2] * w[0] - u[0] * w[2];
  const order = ny >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  const pos = [];
  const uv = [];
  const ap = [a0, a1, a1, a0];
  const pp = [pNear, pNear, pFar, pFar];
  for (const k of order) {
    pos.push(v[k][0], v[k][1], v[k][2]);
    uv.push((ap[k] - a0) / 3.2, (pp[k] - pNear) / 3.2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  parts.push(g);
}

export function buildStreets({ scene, config, mats }) {
  const group = new THREE.Group();
  group.name = 'streets';
  const L = config.layout;
  const rand = mulberry32(77123);

  const asphalt = [];
  const kerbs = [];
  const walks = [];
  const verges = [];
  const white = [];
  const yellow = [];
  const iron = [];
  const bermParts = [];

  /* 轴对齐标线：a 为道路轴向范围，p 为垂直方向范围 */
  const bar = (parts, horiz, a0, a1, p0, p1, y) => {
    const len = a1 - a0;
    const wid = p1 - p0;
    if (len <= 0.01 || wid <= 0.01) return;
    const cx = (a0 + a1) / 2;
    const cz = (p0 + p1) / 2;
    if (horiz) parts.push(new THREE.BoxGeometry(len, 0.012, wid).translate(cx, y, cz));
    else parts.push(new THREE.BoxGeometry(wid, 0.012, len).translate(cx, y, cz));
  };

  /* 抬高板（人行道 / 路缘石 / 路面），顶面 yTop，底面 0 */
  const slab = (parts, horiz, a0, a1, p0, p1, yTop, tile) => {
    const len = a1 - a0;
    const wid = p1 - p0;
    if (len <= 0.05 || wid <= 0.05) return;
    const cx = (a0 + a1) / 2;
    const cz = (p0 + p1) / 2;
    const g = horiz ? boxGeo(len, yTop, wid, tile, tile) : boxGeo(wid, yTop, len, tile, tile);
    g.translate(cx, yTop / 2, cz);
    parts.push(g);
  };

  /* ---------- 1. 校园道路（沥青 + 路缘石 + 人行道 + 草坡 + 标线） ---------- */
  const blds = L.buildings.map((b) => ({
    x0: b.x - b.w / 2,
    x1: b.x + b.w / 2,
    z0: b.z - b.d / 2,
    z1: b.z + b.d / 2
  }));
  const real = L.roads.filter((r) => r.style !== 'parking');
  const tops = new Map();
  real.forEach((r, i) => tops.set(r.id, ROAD_TOP + (i % 4) * 0.004));

  real.forEach((r) => {
    const horiz = r.x1 - r.x0 >= r.z1 - r.z0;
    const axis0 = horiz ? r.x0 : r.z0;
    const axis1 = horiz ? r.x1 : r.z1;
    const perp0 = horiz ? r.z0 : r.x0;
    const perp1 = horiz ? r.z1 : r.x1;
    const top = tops.get(r.id);
    const yM = top + 0.008;

    // 沥青路面
    slab(asphalt, horiz, axis0, axis1, perp0, perp1, top, 6);

    // 交叉口（打断路缘石 / 人行道 / 标线）
    const crossCuts = [];
    const crossings = [];
    for (const o of real) {
      if (o === r) continue;
      const overlap = r.x0 < o.x1 && r.x1 > o.x0 && r.z0 < o.z1 && r.z1 > o.z0;
      if (!overlap) continue;
      const oMargin = o.style === 'campus' ? KERB_W + WALK_W + 0.25 : 0.45;
      const oA0 = horiz ? o.x0 : o.z0;
      const oA1 = horiz ? o.x1 : o.z1;
      crossCuts.push([oA0 - oMargin, oA1 + oMargin]);
      crossings.push({ o, g0: oA0 - oMargin, g1: oA1 + oMargin });
    }

    const mid = (perp0 + perp1) / 2;
    const inCross = (a) => crossCuts.some(([c0, c1]) => a > c0 && a < c1);

    if (r.style === 'campus') {
      // 车道边线（实线）
      for (const [a0, a1] of subtractIntervals([axis0 + 0.4, axis1 - 0.4], crossCuts)) {
        bar(white, horiz, a0, a1, perp0 + 0.32, perp0 + 0.44, yM);
        bar(white, horiz, a0, a1, perp1 - 0.44, perp1 - 0.32, yM);
      }
      // 中线虚线
      for (let a = axis0 + 2.2; a + 2.8 < axis1 - 1.5; a += 6.6) {
        if (inCross(a + 1.4)) continue;
        bar(white, horiz, a, a + 2.8, mid - 0.075, mid + 0.075, yM);
      }
      // 交叉口斑马线（条带沿行车方向）
      for (const cr of crossings) {
        if (cr.o.style !== 'campus' && cr.o.style !== 'city') continue;
        for (const [z0, z1] of [
          [cr.g0 - 3.6, cr.g0 - 0.4],
          [cr.g1 + 0.4, cr.g1 + 3.6]
        ]) {
          if (z0 < axis0 + 0.3 || z1 > axis1 - 0.3) continue;
          for (let p = perp0 + 0.85; p + 0.45 <= perp1 - 0.85 + 0.01; p += 0.95) {
            bar(white, horiz, z0 + 0.2, z1 - 0.2, p, p + 0.45, yM);
          }
        }
      }
      // 路侧：路缘石 + 人行道 + 草坡路肩
      for (const side of [-1, 1]) {
        const edge = side > 0 ? perp1 : perp0;
        const kerbP0 = side > 0 ? edge : edge - KERB_W;
        const kerbP1 = side > 0 ? edge + KERB_W : edge;
        const walkP0 = side > 0 ? edge + KERB_W : edge - KERB_W - WALK_W;
        const walkP1 = side > 0 ? edge + KERB_W + WALK_W : edge - KERB_W;
        // 与建筑冲突的沿轴区间
        const bCuts = [];
        for (const b of blds) {
          const bx0 = horiz ? b.x0 : b.z0;
          const bx1 = horiz ? b.x1 : b.z1;
          const bp0 = horiz ? b.z0 : b.x0;
          const bp1 = horiz ? b.z1 : b.x1;
          const corridorMin = Math.min(kerbP0, walkP0) - 0.5;
          const corridorMax = Math.max(kerbP1, walkP1) + 0.5;
          if (bp1 > corridorMin && bp0 < corridorMax && bx1 > axis0 && bx0 < axis1) {
            bCuts.push([bx0 - 0.6, bx1 + 0.6]);
          }
        }
        const cuts = [...crossCuts, ...bCuts];
        for (const [a0, a1] of subtractIntervals([axis0, axis1], cuts)) {
          slab(kerbs, horiz, a0, a1, kerbP0, kerbP1, KERB_TOP, 2.2);
          slab(walks, horiz, a0, a1, walkP0, walkP1, WALK_TOP, 2.4);
        }
        // 草坡路肩：从人行道外缘 0.16 缓降到地面 0
        const pNear = side > 0 ? walkP1 : walkP0;
        const pFar = side > 0 ? walkP1 + VERGE_W : walkP0 - VERGE_W;
        for (const [a0, a1] of subtractIntervals([axis0, axis1], cuts)) {
          const len = a1 - a0;
          if (len < 1.2) continue;
          const n = Math.max(1, Math.ceil(len / 8));
          for (let i = 0; i < n; i++) {
            const s0 = a0 + (len * i) / n;
            const s1 = a0 + (len * (i + 1)) / n;
            vergeQuad(verges, horiz, s0, s1, pNear, pFar, WALK_TOP, 0.0);
          }
        }
      }
    } else if (r.style === 'service') {
      // 后勤道路：仅中线虚线
      for (let a = axis0 + 2; a + 2.0 < axis1 - 1; a += 6.2) {
        if (inCross(a + 1.0)) continue;
        bar(white, horiz, a, a + 2.0, mid - 0.065, mid + 0.065, yM);
      }
    }

    // 井盖 + 雨水篦子
    for (let a = axis0 + 9 + rand() * 6; a < axis1 - 6; a += 20 + rand() * 10) {
      const half = Math.max(1.2, (perp1 - perp0) * 0.26);
      const off = (rand() < 0.5 ? -1 : 1) * range(rand, 1.1, half);
      const disc = new THREE.CircleGeometry(0.36, 14);
      disc.rotateX(-Math.PI / 2);
      disc.translate(horiz ? a : mid + off, top + 0.005, horiz ? mid + off : a);
      iron.push(disc);
    }
    if (r.style === 'campus') {
      for (let a = axis0 + 11; a < axis1 - 4; a += 19) {
        if (inCross(a)) continue;
        for (const side of [-1, 1]) {
          const p = side > 0 ? perp1 - 0.3 : perp0 + 0.3;
          const g = new THREE.BoxGeometry(horiz ? 0.72 : 0.3, 0.014, horiz ? 0.3 : 0.72);
          g.translate(horiz ? a : p, top + 0.008, horiz ? p : a);
          iron.push(g);
        }
      }
    }
  });

  /* ---------- 2. 百卉广场环路（圆角矩形环）三维化 ---------- */
  const loop = L.plaza.loopRoad;
  const cz = loop.centerZ;
  const loopTop = 0.055;
  const lyM = loopTop + 0.008;
  {
    const deck = extrudeToXZ(
      roundedRectRingShape(0, cz, loop.w + loop.width, loop.d + loop.width, loop.r + loop.width / 2, loop.width),
      loopTop
    );
    scaleUV(deck, 1 / 6, 1 / 6);
    asphalt.push(deck);
    // 外侧 / 内侧路缘石环
    const kOuter = extrudeToXZ(
      roundedRectRingShape(
        0,
        cz,
        loop.w + loop.width + KERB_W * 2,
        loop.d + loop.width + KERB_W * 2,
        loop.r + loop.width / 2 + KERB_W,
        KERB_W
      ),
      KERB_TOP
    );
    scaleUV(kOuter, 1 / 2.2, 1 / 2.2);
    kerbs.push(kOuter);
    const kInner = extrudeToXZ(
      roundedRectRingShape(0, cz, loop.w - loop.width, loop.d - loop.width, loop.r - loop.width / 2, KERB_W),
      KERB_TOP
    );
    scaleUV(kInner, 1 / 2.2, 1 / 2.2);
    kerbs.push(kInner);
    // 外侧人行道沿用底图（84..87 铺装带）；不再叠加 3D 环，避免横穿前庭停车区
    // 车道边线（环）
    white.push(
      flatShape(
        roundedRectRingShape(
          0,
          cz,
          loop.w + loop.width - 0.9,
          loop.d + loop.width - 0.9,
          loop.r + loop.width / 2 - 0.45,
          0.12
        ),
        lyM
      )
    );
    white.push(
      flatShape(
        roundedRectRingShape(
          0,
          cz,
          loop.w - loop.width + 0.9,
          loop.d - loop.width + 0.9,
          loop.r - loop.width / 2 + 0.45,
          0.12
        ),
        lyM
      )
    );
    // 中线虚线（沿环路）
    const cl = resampleClosedPath(roundedRectPoints(0, cz, loop.w, loop.d, loop.r, 10), 6.4, 0.4);
    for (const p of cl) {
      const g = new THREE.BoxGeometry(2.7, 0.012, 0.15);
      g.rotateY(Math.atan2(-p.tz, p.tx));
      g.translate(p.x, lyM, p.z);
      white.push(g);
    }
    // 东西通道口斑马线（x = ±72，z = 58）
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 11; k++) {
        const x = sx * (67.3 + k * 0.95);
        white.push(new THREE.BoxGeometry(0.45, 0.012, 3.2).translate(x, lyM, L.plaza.paths.sideY));
      }
    }
    // 南北中轴步道口斑马线（z = -7 / 123）
    for (const zc of [-7, 123]) {
      for (let k = 0; k < 11; k++) {
        const z = zc - 4.75 + k * 0.95;
        white.push(new THREE.BoxGeometry(3.2, 0.012, 0.45).translate(0, lyM, z));
      }
    }
  }

  /* ---------- 3. 宁夏路（南侧城市主干道）三维化 ---------- */
  {
    const NZ0 = 158;
    const NZ1 = 184;
    const nTop = 0.05;
    const nY = nTop + 0.008;
    slab(asphalt, true, -240, 240, NZ0, NZ1, nTop, 6);
    // 中央双黄线
    bar(yellow, true, -240, 240, 170.77, 170.93, nY);
    bar(yellow, true, -240, 240, 171.27, 171.43, nY);
    // 车道虚线
    for (const z of [163.5, 167.2, 175.0, 178.7]) {
      for (let x = -238; x + 3.4 < 238; x += 8.2) {
        bar(white, true, x, x + 3.4, z - 0.07, z + 0.07, nY);
      }
    }
    // 边线
    bar(white, true, -240, 240, NZ0 + 0.32, NZ0 + 0.44, nY);
    bar(white, true, -240, 240, NZ1 - 0.44, NZ1 - 0.32, nY);
    // 校门前斑马线
    for (let z = 159.25; z + 0.45 <= NZ1 - 1.0; z += 1.0) {
      bar(white, true, -1.8, 1.8, z, z + 0.45, nY);
    }
    // 停止线
    bar(white, true, -7.2, -0.4, 168.2, 168.55, nY);
    bar(white, true, 0.4, 7.2, 173.45, 173.8, nY);

    // 北侧人行道（z 153.5..158）
    const laneCuts = [
      [-18.6, -8.6],
      [8.6, 18.6]
    ];
    // 两翼：|x| >= 28
    for (const [x0, x1] of [
      [-240, -28],
      [28, 240]
    ]) {
      slab(walks, true, x0, x1, 153.5, NZ0 - KERB_W, WALK_TOP, 2.4);
      slab(kerbs, true, x0, x1, NZ0 - KERB_W, NZ0, KERB_TOP, 2.2);
    }
    // 中段：|x| <= 28，z 从 155 起，避开两条车行道
    for (const [x0, x1] of subtractIntervals([-28, 28], laneCuts)) {
      slab(walks, true, x0, x1, 155, NZ0 - KERB_W, WALK_TOP, 2.4);
      slab(kerbs, true, x0, x1, NZ0 - KERB_W, NZ0, KERB_TOP, 2.2);
    }
    // 车行道口与主路之间补齐沥青（z 157..158）
    for (const [x0, x1] of laneCuts) slab(asphalt, true, x0, x1, 157, NZ0, nTop, 6);
    // 南侧人行道（z 184..190）
    slab(kerbs, true, -240, 240, NZ1, NZ1 + KERB_W, KERB_TOP, 2.2);
    slab(walks, true, -240, 240, NZ1 + KERB_W, 190, WALK_TOP, 2.4);
    // 井盖
    for (let x = -220; x < 230; x += 34 + rand() * 10) {
      const disc = new THREE.CircleGeometry(0.38, 14);
      disc.rotateX(-Math.PI / 2);
      disc.translate(x, nTop + 0.005, rand() < 0.5 ? 168.6 : 174.4);
      iron.push(disc);
    }
  }

  /* ---------- 4. 草坡土丘（真实起伏微地形） ---------- */
  for (const b of L.berms || []) {
    const g = new THREE.PlaneGeometry(2, 2, 18, 18);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i);
      const v = pos.getZ(i);
      const d = Math.min(1, Math.hypot(u, v));
      const h = b.h * Math.pow(Math.cos((d * Math.PI) / 2), 2);
      pos.setY(i, h);
      uv.setXY(i, (b.cx + u * b.rx) / 3.2, (b.cz + v * b.rz) / 3.2);
    }
    g.scale(b.rx, 1, b.rz);
    g.translate(b.cx, 0.02, b.cz);
    g.computeVertexNormals();
    bermParts.push(g);
  }

  /* ---------- 5. 合并输出 ---------- */
  addMerged(group, asphalt, mats.asphalt, { name: 'road-asphalt', cast: false, receive: true });
  addMerged(group, kerbs, mats.stoneLight, { name: 'road-kerbs', cast: true, receive: true });
  addMerged(group, walks, mats.paving, { name: 'road-sidewalks', cast: false, receive: true });
  addMerged(group, verges, mats.grass, { name: 'road-verges', cast: false, receive: true });
  addMerged(group, white, mats.roadWhite, { name: 'road-markings-white', cast: false, receive: true });
  addMerged(group, yellow, mats.roadYellow, { name: 'road-markings-yellow', cast: false, receive: true });
  addMerged(group, iron, mats.metalDark, { name: 'road-ironwork', cast: false, receive: true });
  addMerged(group, bermParts, mats.grass, { name: 'campus-berms', cast: false, receive: true });

  scene.add(group);
  return { group };
}

export default buildStreets;
