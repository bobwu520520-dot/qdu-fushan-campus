import * as THREE from 'three';
import { addMerged, boxGeo, planeGeoXZ, scaleUV } from './utils.js';

/* ------------------------------------------------------------------ */
/* 几何辅助                                                            */
/* ------------------------------------------------------------------ */

/** 在 ZY 平面画多边形，沿 X 方向拉伸 width（居中）；UV 按 4m 一循环缩放 */
function prismX(pointsZY, width, uvScale = 0.25) {
  const shape = new THREE.Shape();
  pointsZY.forEach(([z, y], i) => (i === 0 ? shape.moveTo(-z, y) : shape.lineTo(-z, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2, 0, 0);
  scaleUV(geo, uvScale, uvScale);
  return geo;
}

/** 水平两点的薄墙（用于八字形斜墙），p0/p1 为 {x,z} */
function wallBetween(p0, p1, h, thick, y0, tile = 2.4) {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz);
  const g = boxGeo(len, h, thick, tile, tile);
  g.rotateY(-Math.atan2(dz, dx));
  g.translate((p0.x + p1.x) / 2, y0 + h / 2, (p0.z + p1.z) / 2);
  return g;
}

/** 空间中两点之间的细长杆件（截面 w × h，长轴沿连线） */
function ribBetween(p0, p1, w, h) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const g = new THREE.BoxGeometry(w, h, len);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
  return g;
}

/** 梯形斜面四边形（bl, br, tr, tl），UV 0..1 */
function slopedQuad(bl, br, tr, tl) {
  const pos = new Float32Array([...bl, ...br, ...tr, ...bl, ...tr, ...tl]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** 水平多边形薄面（pts 为 [x,z] 序列），用于入口凹廊吊顶 */
function planPoly(pts, y) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z)));
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, y, 0);
  scaleUV(geo, 0.25, 0.25);
  return geo;
}

/**
 * 浮山校区图书馆（依据实景照片重建）：
 *  - 抬高台基（正面台阶两侧为架空廊）+ 40m 宽 20 级大台阶 + 实体斜挡墙与不锈钢扶手；
 *  - 中央体块：浅米白石材网格立面，顶部通长白色檐带，其上为下宽上窄的梯形斜坡玻璃采光顶；
 *  - 入口凹廊：八字形棕红花岗岩侧墙 + 四根圆柱 + 深色玻璃门厅，两侧为两层高蓝色反射玻璃幕墙；
 *  - 两端高起的题字端楼：西楼竖排“图书馆”，东楼“明德博学 守正出奇”（2 列 × 4 行）；
 *  - 采光顶后的屋顶机房层、屋面设备、平台球形灌木。
 */
export function buildLibrary({ scene, config, mats }) {
  const L = config.layout.library;
  const T = L.terrace;
  const ST = L.steps;
  const B = L.building;
  const U = T.undercroft;

  const group = new THREE.Group();
  group.name = 'library';

  const stoneBeige = [];
  const stoneLight = [];
  const stoneWarm = [];
  const graniteBrown = [];
  const skylight = [];
  const metalDark = [];
  const metalLight = [];
  const roofMetal = [];
  const undercroft = [];
  const topiary = [];
  const glassWalls = []; // 蓝色反射玻璃幕墙（libraryGlass 材质）

  const stairHalf = ST.width / 2;
  const cheekX = stairHalf + ST.cheekW / 2;
  const openHalf = stairHalf + ST.cheekW + 0.15; // 台基正面被台阶+挡墙占据的宽度

  /* ================================================================ */
  /* 1. 台基（正面架空廊 + 女儿墙）与顶面铺装                            */
  /* ================================================================ */
  const terraceW = T.x1 - T.x0;
  const zIn = T.z1 - U.inset; // 架空廊内退线
  const bodyD = zIn - T.z0;
  // 台基主体（内退至架空廊后）
  stoneWarm.push(boxGeo(terraceW, T.topY, bodyD, 4, 4).translate(0, T.topY / 2, (T.z0 + zIn) / 2));
  // 架空廊：深色内墙 + 顶板
  const bandH = T.topY - U.h;
  undercroft.push(boxGeo(terraceW, U.h, 0.3).translate(0, U.h / 2, zIn + 0.16));
  stoneLight.push(boxGeo(terraceW, 0.35, U.inset, 3, 3).translate(0, U.h + 0.175, (zIn + T.z1) / 2));
  // 正面女儿墙（台阶两侧各一段）+ 架空廊立柱
  for (const side of [-1, 1]) {
    const x0 = side === 1 ? openHalf : T.x0;
    const x1 = side === 1 ? T.x1 : -openHalf;
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    stoneBeige.push(boxGeo(w, bandH, U.inset, 4, 4).translate(cx, U.h + 0.35 + (bandH - 0.35) / 2, (zIn + T.z1) / 2));
    // 女儿墙压顶
    stoneLight.push(boxGeo(w + 0.1, 0.14, U.inset + 0.16, 3, 3).translate(cx, T.topY + 0.07, (zIn + T.z1) / 2 - 0.02));
    // 架空廊立柱（暖色石材方柱）
    const inner = side === 1 ? x0 + 1.2 : x0 + 1.0;
    const outer = side === 1 ? x1 - 1.0 : x1 - 1.2;
    for (let x = inner; x <= outer + 0.01; x += U.pierStep) {
      stoneWarm.push(boxGeo(U.pierW, U.h + 0.35, U.inset - 0.25, 2.4, 2.4).translate(x, (U.h + 0.35) / 2, (zIn + T.z1) / 2 - 0.12));
    }
    // 架空廊内侧暖色踢脚
    stoneWarm.push(boxGeo(w, 0.35, 0.2, 3, 3).translate(cx, 0.175, T.z1 - 0.1));
  }
  // 台基正面两端转角包边
  for (const side of [-1, 1]) {
    stoneLight.push(boxGeo(0.5, T.topY, U.inset + 0.1, 3, 3).translate(side * (T.x1 - 0.2), T.topY / 2, (zIn + T.z1) / 2));
  }
  // 台基顶面铺装
  const topPavingGeo = planeGeoXZ(terraceW - 0.5, T.z1 - T.z0 - 0.4, 4);
  const topPaving = new THREE.Mesh(topPavingGeo, mats.paving);
  topPaving.position.set(0, T.topY + 0.02, (T.z0 + T.z1) / 2 - 0.1);
  topPaving.receiveShadow = true;
  topPaving.name = 'library-terrace-paving';
  group.add(topPaving);
  // 台基两侧压顶
  for (const side of [-1, 1]) {
    stoneLight.push(boxGeo(0.34, 0.3, T.z1 - T.z0, 3, 3).translate(side * (T.x1 - 0.15), T.topY + 0.15, (T.z0 + T.z1) / 2));
  }

  /* ================================================================ */
  /* 2. 大台阶（20 级）+ 实体斜挡墙 + 不锈钢扶手                          */
  /* ================================================================ */
  const stepTopY = ST.count * ST.rise; // 4.0
  for (let i = 0; i < ST.count; i++) {
    const topY = (i + 1) * ST.rise;
    const zc = ST.z1 - (i + 0.5) * ST.run;
    // 踏面主体（暖米色石材）+ 前沿亮色防滑条（形成清晰的横向踏步线）
    stoneBeige.push(boxGeo(ST.width, topY, ST.run, 3, 3).translate(0, topY / 2, zc));
    stoneLight.push(boxGeo(ST.width, 0.075, 0.18, 3, 3).translate(0, topY - 0.0375, zc + ST.run / 2 - 0.05));
    // 踏步下口阴影线（深色细条，模拟踏步阴影）
    metalDark.push(boxGeo(ST.width, 0.03, 0.04).translate(0, topY - 0.075, zc + ST.run / 2 + 0.02));
  }
  // 台阶底部收边
  stoneWarm.push(boxGeo(ST.width + 0.2, 0.12, 0.5, 3, 3).translate(0, 0.06, ST.z1 + 0.2));
  // 两侧实体斜挡墙
  const cheekBaseY = 0.78;
  const cheekTopY = stepTopY + ST.cheekH; // 4.72
  const cheekZ0 = ST.z1 + 0.9; // 挡墙底端（略伸出踏步）
  const cheekZ1 = ST.z0;
  for (const side of [-1, 1]) {
    const cx = side * cheekX;
    const prof = [
      [cheekZ0, 0],
      [cheekZ1, 0],
      [cheekZ1, cheekTopY],
      [cheekZ0, cheekBaseY]
    ];
    stoneBeige.push(prismX(prof, ST.cheekW).translate(cx, 0, 0));
    // 斜压顶（略挑出）
    const dz = cheekZ1 - cheekZ0;
    const dy = cheekTopY - cheekBaseY;
    const slopeLen = Math.hypot(dz, dy);
    const ang = Math.atan2(dy, -dz);
    const cap = boxGeo(ST.cheekW + 0.16, 0.16, slopeLen + 0.2, 3, 3);
    cap.rotateX(ang);
    cap.translate(cx, (cheekTopY + cheekBaseY) / 2 + 0.1, (cheekZ0 + cheekZ1) / 2);
    stoneLight.push(cap);
    // 挡墙外侧面暖色勒脚
    stoneWarm.push(
      boxGeo(0.18, 0.55, slopeLen * 0.94, 2, 2).translate(cx + side * (ST.cheekW / 2 + 0.02), 0.3, (cheekZ0 + cheekZ1) / 2)
    );
    // 不锈钢扶手（压顶以上 0.95m）+ 立柱
    const rp0 = new THREE.Vector3(cx, cheekBaseY + 0.16 + 0.95, cheekZ0 - 0.15);
    const rp1 = new THREE.Vector3(cx, cheekTopY + 0.16 + 0.95, cheekZ1 + 0.15);
    metalLight.push(ribBetween(rp0, rp1, 0.075, 0.075));
    const posts = 6;
    for (let k = 0; k <= posts; k++) {
      const t = k / posts;
      const pz = rp0.z + (rp1.z - rp0.z) * t;
      const pyTop = rp0.y + (rp1.y - rp0.y) * t;
      const pyBase = cheekBaseY + 0.16 + (cheekTopY - cheekBaseY) * t;
      const h = Math.max(0.2, pyTop - pyBase);
      metalLight.push(new THREE.BoxGeometry(0.055, h, 0.055).translate(cx, pyBase + h / 2, pz));
    }
  }

  /* ================================================================ */
  /* 3. 中央体块 + 两端题字端楼                                         */
  /* ================================================================ */
  const baseY = B.baseY;
  const C = B.entrance;
  const P = B.pavilion;
  const centerW = B.centerHalfW * 2;
  const centerD = B.frontZ - B.backZ;
  const centerCz = (B.frontZ + B.backZ) / 2;
  const centerTop = baseY + B.centerH;
  const recessZ = B.frontZ - C.depth; // 入口凹廊玻璃门厅所在 z
  const openY1 = baseY + C.h; // 凹廊开口顶标高

  // 中央体块（米白石材网格）：主盒体退至凹廊之后，正面墙层围绕入口开口拼接
  stoneBeige.push(boxGeo(centerW, B.centerH, recessZ - B.backZ, 4.5, 4.5).translate(0, baseY + B.centerH / 2, (recessZ + B.backZ) / 2));
  const frontD = B.frontZ - recessZ;
  const frontCz = (B.frontZ + recessZ) / 2;
  const sideW = B.centerHalfW - C.halfW;
  for (const side of [-1, 1]) {
    // 正面两侧墙垛（含大玻璃窗后墙体）
    stoneBeige.push(boxGeo(sideW, B.centerH, frontD, 4.5, 4.5).translate(side * (C.halfW + sideW / 2), baseY + B.centerH / 2, frontCz));
    // 勒脚（避让入口开口）
    stoneWarm.push(
      boxGeo(sideW + 0.05, B.plinthH, centerD + 0.1, 3, 3).translate(side * (C.halfW + sideW / 2 + 0.025), baseY + B.plinthH / 2, centerCz)
    );
  }
  // 入口上方过梁墙（开口顶 → 体块顶）
  const lintelH = centerTop - openY1;
  stoneBeige.push(boxGeo(C.halfW * 2, lintelH, frontD, 4.5, 4.5).translate(0, openY1 + lintelH / 2, frontCz));

  // 顶部白色通长檐带（略挑出，采光顶坐落其上）
  const F = B.fascia;
  const fasciaTop = centerTop + 0.6;
  stoneLight.push(
    boxGeo(centerW + F.over * 2, F.h, F.out + 0.2, 4, 4).translate(0, fasciaTop - F.h / 2, B.frontZ + (F.out - 0.2) / 2)
  );
  // 檐带下口阴影缝（深色细线）
  metalDark.push(boxGeo(centerW + F.over * 2 + 0.04, 0.1, 0.12).translate(0, fasciaTop - F.h - 0.04, B.frontZ + F.out + 0.02));

  // 两端题字端楼（前凸 2.1m，高于中央体块）
  const pavW = P.x1 - P.x0;
  const pavCx = (P.x0 + P.x1) / 2;
  const pavD = P.frontZ - B.backZ;
  const pavCz = (P.frontZ + B.backZ) / 2;
  for (const side of [-1, 1]) {
    stoneBeige.push(boxGeo(pavW, P.h, pavD, 4.5, 4.5).translate(side * pavCx, baseY + P.h / 2, pavCz));
    // 勒脚
    stoneWarm.push(boxGeo(pavW + 0.12, B.plinthH, pavD + 0.12, 3, 3).translate(side * pavCx, baseY + B.plinthH / 2, pavCz));
    // 顶部白色檐口（四面挑出）
    stoneLight.push(boxGeo(pavW + 0.5, P.cornice, pavD + 0.5, 4, 4).translate(side * pavCx, baseY + P.h + P.cornice / 2, pavCz));
    // 女儿墙（内退 0.15）
    const par = P.parapet;
    const parY = baseY + P.h + P.cornice + par / 2;
    stoneBeige.push(boxGeo(pavW - 0.3, par, 0.32, 4, 4).translate(side * pavCx, parY, P.frontZ - 0.16));
    stoneBeige.push(boxGeo(pavW - 0.3, par, 0.32, 4, 4).translate(side * pavCx, parY, B.backZ + 0.16));
    stoneBeige.push(boxGeo(0.32, par, pavD - 0.3, 4, 4).translate(side * (P.x1 - 0.16), parY, pavCz));
    stoneBeige.push(boxGeo(0.32, par, pavD - 0.3, 4, 4).translate(side * (P.x0 + 0.16), parY, pavCz));
    // 女儿墙压顶
    stoneLight.push(boxGeo(pavW - 0.1, 0.1, 0.44, 4, 4).translate(side * pavCx, parY + par / 2 + 0.05, P.frontZ - 0.16));
    // 端楼正面竖向凹缝（每 2.6m 一条浅槽，增强石材分格尺度感）
    for (let dx = 2.6; dx < pavW - 1.2; dx += 2.6) {
      const px = side * (P.x0 + dx);
      const h = P.h - B.plinthH - 0.6;
      metalDark.push(boxGeo(0.06, h, 0.05).translate(px, baseY + B.plinthH + h / 2, P.frontZ + 0.01));
    }
  }

  /* ================================================================ */
  /* 4. 入口凹廊（八字形棕红花岗岩侧墙 + 四根圆柱 + 玻璃门厅）             */
  /* ================================================================ */
  const openY0 = baseY;
  // 玻璃门厅墙（蓝色反射玻璃，8 开间 × 2 层）
  {
    const g = new THREE.PlaneGeometry(C.glassHalfW * 2, C.h);
    scaleUV(g, 2.0, 1.0);
    g.translate(0, openY0 + C.h / 2, recessZ + 0.02);
    glassWalls.push(g);
  }
  // 门厅玻璃框架与门（深色金属）
  metalDark.push(boxGeo(C.glassHalfW * 2 + 0.3, 0.16, 0.24).translate(0, openY0 + 0.1, recessZ + 0.12));
  metalDark.push(boxGeo(C.glassHalfW * 2 + 0.3, 0.16, 0.24).translate(0, openY1 - 0.08, recessZ + 0.12));
  for (const x of [-5.4, -1.8, 0, 1.8, 5.4]) {
    metalDark.push(boxGeo(0.14, C.h, 0.22).translate(x, openY0 + C.h / 2, recessZ + 0.12));
  }
  metalDark.push(boxGeo(C.glassHalfW * 2, 0.12, 0.2).translate(0, openY0 + 2.9, recessZ + 0.12));
  // 门把手（不锈钢长拉手）
  for (const x of [-0.32, 0.32]) {
    metalLight.push(boxGeo(0.06, 1.3, 0.1).translate(x, openY0 + 1.75, recessZ + 0.26));
  }
  // 八字形棕红花岗岩侧墙（前口 ±halfW @ frontZ → 门厅 ±glassHalfW @ recessZ）
  const halfW = C.halfW;
  for (const side of [-1, 1]) {
    graniteBrown.push(
      wallBetween({ x: side * halfW, z: B.frontZ }, { x: side * C.glassHalfW, z: recessZ }, C.h + 0.25, 0.5, openY0 - 0.05)
    );
    // 侧墙前端收口（正对观察者的棕色端面）
    graniteBrown.push(boxGeo(0.62, C.h + 0.3, 0.34, 2.4, 2.4).translate(side * (halfW + 0.1), openY0 + (C.h + 0.3) / 2, B.frontZ + 0.1));
  }
  // 凹廊吊顶（棕色花岗岩）
  graniteBrown.push(
    planPoly(
      [
        [-halfW, B.frontZ],
        [halfW, B.frontZ],
        [C.glassHalfW, recessZ],
        [-C.glassHalfW, recessZ]
      ],
      openY1
    )
  );
  // 入口上方过梁（白色石材，四根圆柱承托）
  stoneLight.push(boxGeo(halfW * 2 + 0.7, 0.72, 0.95, 4, 4).translate(0, openY1 + 0.36, B.frontZ + 0.12));
  stoneLight.push(boxGeo(halfW * 2 + 1.0, 0.16, 1.25, 4, 4).translate(0, openY1 + 0.78, B.frontZ + 0.2));
  // 四根圆柱（白色石材，带柱础与柱头）
  for (const px of C.columnsX) {
    const colZ = B.frontZ - 0.55;
    const col = new THREE.CylinderGeometry(C.columnR * 0.94, C.columnR, C.columnH, 20);
    col.translate(px, openY0 + C.columnH / 2, colZ);
    stoneLight.push(col);
    const base = new THREE.CylinderGeometry(C.columnR + 0.12, C.columnR + 0.16, 0.22, 20);
    base.translate(px, openY0 + 0.11, colZ);
    stoneLight.push(base);
    const cap = new THREE.CylinderGeometry(C.columnR + 0.14, C.columnR * 0.94, 0.2, 20);
    cap.translate(px, openY0 + C.columnH - 0.08, colZ);
    stoneLight.push(cap);
  }

  /* ================================================================ */
  /* 5. 入口两侧两层高玻璃幕墙（蓝色反射玻璃 + 白色窗套 + 深色窗框）        */
  /* ================================================================ */
  const Wn = B.windows;
  for (const side of [-1, 1]) {
    const cx = side * Wn.centerX;
    const x0 = cx - Wn.width / 2;
    const x1 = cx + Wn.width / 2;
    const y0 = Wn.y0;
    const y1 = Wn.y0 + Wn.h;
    // 玻璃面
    {
      const g = new THREE.PlaneGeometry(Wn.width, Wn.h);
      scaleUV(g, 2.5, 1.0);
      g.translate(cx, y0 + Wn.h / 2, B.frontZ + 0.02);
      glassWalls.push(g);
    }
    // 白色石材窗套（外凸 0.36，形成凹窗层次）
    const frameD = 0.36;
    stoneLight.push(boxGeo(Wn.width + 0.9, 0.5, frameD, 4, 4).translate(cx, y1 + 0.25, B.frontZ + frameD / 2 - 0.06));
    stoneLight.push(boxGeo(Wn.width + 0.9, 0.36, frameD + 0.1, 4, 4).translate(cx, y0 - 0.18, B.frontZ + frameD / 2 - 0.02));
    stoneLight.push(boxGeo(0.45, Wn.h + 0.6, frameD, 4, 4).translate(x0 - 0.22, y0 + Wn.h / 2, B.frontZ + frameD / 2 - 0.06));
    stoneLight.push(boxGeo(0.45, Wn.h + 0.6, frameD, 4, 4).translate(x1 + 0.22, y0 + Wn.h / 2, B.frontZ + frameD / 2 - 0.06));
    // 窗下棕红花岗岩墙裙
    graniteBrown.push(boxGeo(Wn.width + 0.4, Wn.sillH, 0.24, 2.4, 2.4).translate(cx, y0 - 0.36 - Wn.sillH / 2, B.frontZ + 0.1));
    // 深色铝合金竖梃 + 横梃
    const bay = Wn.width / Wn.bays;
    for (let i = 0; i <= Wn.bays; i++) {
      const mx = x0 + i * bay;
      metalDark.push(boxGeo(0.1, Wn.h, 0.14).translate(mx, y0 + Wn.h / 2, B.frontZ + 0.1));
    }
    metalDark.push(boxGeo(Wn.width, 0.1, 0.14).translate(cx, y0 + Wn.h * 0.62, B.frontZ + 0.1));
    metalDark.push(boxGeo(Wn.width, 0.12, 0.14).translate(cx, y1 - 0.06, B.frontZ + 0.1));
    metalDark.push(boxGeo(Wn.width, 0.12, 0.14).translate(cx, y0 + 0.06, B.frontZ + 0.1));
  }

  /* ================================================================ */
  /* 6. 梯形斜坡玻璃采光顶 + 屋顶机房层                                  */
  /* ================================================================ */
  const SK = B.skylightRoof;
  const RM = B.roofMonitor;
  const bw = SK.bottomHalfW;
  const tw = SK.topHalfW;
  // 采光顶玻璃斜面
  skylight.push(
    slopedQuad([-bw, SK.y0, SK.frontZ], [bw, SK.y0, SK.frontZ], [tw, SK.y1, SK.backZ], [-tw, SK.y1, SK.backZ])
  );
  // 玻璃肋（沿坡面竖向分格）+ 横向檩条
  const bl = new THREE.Vector3(-bw, SK.y0, SK.frontZ);
  const br = new THREE.Vector3(bw, SK.y0, SK.frontZ);
  const tr = new THREE.Vector3(tw, SK.y1, SK.backZ);
  const tl = new THREE.Vector3(-tw, SK.y1, SK.backZ);
  const up = new THREE.Vector3(0, 0.1, 0);
  for (let i = 0; i <= SK.bays; i++) {
    const u = i / SK.bays;
    const p0 = new THREE.Vector3().lerpVectors(bl, br, u).add(up);
    const p1 = new THREE.Vector3().lerpVectors(tl, tr, u).add(up);
    metalLight.push(ribBetween(p0, p1, 0.09, 0.12));
  }
  for (const t of [0.02, 0.34, 0.67, 0.985]) {
    const q0 = new THREE.Vector3().lerpVectors(bl, tl, t).add(up);
    const q1 = new THREE.Vector3().lerpVectors(br, tr, t).add(up);
    metalLight.push(ribBetween(q0, q1, 0.1, 0.1));
  }
  // 采光顶两侧收边 + 斜边下三角墙面
  for (const side of [-1, 1]) {
    metalLight.push(
      ribBetween(
        new THREE.Vector3(side * (bw + 0.05), SK.y0 + 0.05, SK.frontZ),
        new THREE.Vector3(side * (tw + 0.05), SK.y1 + 0.05, SK.backZ),
        0.34,
        0.3
      )
    );
    const tri = prismX(
      [
        [SK.frontZ, SK.y0],
        [SK.backZ, SK.y0],
        [SK.backZ, SK.y1]
      ],
      0.3,
      0.25
    );
    tri.translate(side * (bw - 0.15), 0, 0);
    stoneBeige.push(tri);
  }
  // 采光顶顶部横向白色压顶 / 底部白色窗台
  stoneLight.push(boxGeo(tw * 2 + 0.9, 0.34, 0.5, 4, 4).translate(0, SK.y1 + 0.12, SK.backZ - 0.05));
  stoneLight.push(boxGeo(bw * 2 + 0.7, 0.32, 0.55, 4, 4).translate(0, SK.y0 - 0.1, SK.frontZ + 0.05));

  // 屋顶机房层（采光顶之后的抬高体块）
  const rmD = RM.frontZ - RM.backZ;
  const rmCz = (RM.frontZ + RM.backZ) / 2;
  stoneBeige.push(boxGeo(RM.halfW * 2, RM.y1 - RM.y0, rmD, 4.5, 4.5).translate(0, RM.y0 + (RM.y1 - RM.y0) / 2, rmCz));
  stoneLight.push(boxGeo(RM.halfW * 2 + 0.5, 0.4, rmD + 0.5, 4, 4).translate(0, RM.y1 + 0.2, rmCz));
  // 机房层正面横向带窗（深色玻璃带）
  {
    const g = new THREE.PlaneGeometry(RM.halfW * 2 - 6, RM.bandH);
    scaleUV(g, 3.4, 0.42);
    g.translate(0, RM.y1 - 0.45 - RM.bandH / 2, RM.frontZ + 0.03);
    glassWalls.push(g);
  }
  metalDark.push(boxGeo(RM.halfW * 2 - 5.8, 0.14, 0.16).translate(0, RM.y1 - 0.43, RM.frontZ + 0.08));
  metalDark.push(boxGeo(RM.halfW * 2 - 5.8, 0.14, 0.16).translate(0, RM.y1 - 0.47 - RM.bandH, RM.frontZ + 0.08));

  // 中央体块屋面女儿墙与设备
  for (const side of [-1, 1]) {
    const w = B.centerHalfW - RM.halfW;
    const cx = side * (RM.halfW + w / 2);
    stoneBeige.push(boxGeo(w - 0.2, 0.62, 0.3, 4, 4).translate(cx, centerTop + 0.3, B.backZ + 0.16));
    stoneBeige.push(boxGeo(w - 0.2, 0.62, 0.3, 4, 4).translate(cx, centerTop + 0.3, RM.backZ + 0.1));
    roofMetal.push(boxGeo(4.6, 1.35, 2.8, 2, 2).translate(side * 29.5, centerTop + 0.68, -80));
    roofMetal.push(boxGeo(3.2, 1.05, 2.2, 2, 2).translate(side * 29.5, centerTop + 0.53, -86.5));
    roofMetal.push(boxGeo(2.4, 0.9, 2.0, 2, 2).translate(side * 29.5, centerTop + 0.45, -74));
    stoneLight.push(boxGeo(2.0, 1.6, 2.0, 3, 3).translate(side * 28.5, centerTop + 0.8, -91));
  }
  // 端楼屋面设备
  for (const side of [-1, 1]) {
    const ry = baseY + P.h + P.cornice;
    roofMetal.push(boxGeo(4.0, 1.3, 2.6, 2, 2).translate(side * 44, ry + 0.65, -84));
    roofMetal.push(boxGeo(3.0, 1.0, 2.2, 2, 2).translate(side * 44, ry + 0.5, -74));
    stoneLight.push(boxGeo(2.2, 1.7, 2.2, 3, 3).translate(side * 44, ry + 0.85, -92));
  }

  /* ================================================================ */
  /* 7. 端楼题字（西“图书馆”，东“明德博学 守正出奇”）                    */
  /* ================================================================ */
  const SG = B.sign;
  {
    const g = new THREE.PlaneGeometry(SG.width, SG.height);
    g.translate(SG.x, SG.y, SG.z);
    const m = new THREE.Mesh(g, mats.librarySign);
    m.name = 'library-sign';
    m.renderOrder = 3;
    group.add(m);
  }
  const MT = B.motto;
  {
    const g = new THREE.PlaneGeometry(MT.width, MT.height);
    g.translate(MT.x, MT.y, MT.z);
    const m = new THREE.Mesh(g, mats.libraryMotto);
    m.name = 'library-motto';
    m.renderOrder = 3;
    group.add(m);
  }

  /* ================================================================ */
  /* 8. 球形修剪灌木（平台前缘 + 台阶底两侧，实景特征）                   */
  /* ================================================================ */
  const ballGeo = new THREE.SphereGeometry(1, 16, 12);
  const balls = [
    [-15.6, -45.2, 1.42],
    [15.6, -45.2, 1.42],
    [-29.5, -45.6, 1.36],
    [29.5, -45.6, 1.36],
    [-43.5, -46.0, 1.3],
    [43.5, -46.0, 1.3],
    [-56.0, -47.0, 1.25],
    [56.0, -47.0, 1.25]
  ];
  for (const [bx, bz, r] of balls) {
    const g = ballGeo.clone();
    g.scale(r, r * 0.92, r);
    g.translate(bx, baseY + r * 0.92 * 0.9, bz);
    topiary.push(g);
  }
  for (const side of [-1, 1]) {
    for (const [dz, r] of [[-27.2, 1.15], [-23.6, 0.95]]) {
      const g = ballGeo.clone();
      g.scale(r, r * 0.9, r);
      g.translate(side * 24.4, r * 0.9 * 0.9 + 0.05, dz);
      topiary.push(g);
    }
  }
  ballGeo.dispose();

  /* ================================================================ */
  /* 9. 合并输出                                                        */
  /* ================================================================ */
  addMerged(group, stoneBeige, mats.stoneBeige, { name: 'library-beige' });
  addMerged(group, stoneLight, mats.stoneLight, { name: 'library-light' });
  addMerged(group, stoneWarm, mats.stoneWarm, { name: 'library-warm' });
  addMerged(group, graniteBrown, mats.graniteBrown, { name: 'library-granite-brown' });
  addMerged(group, skylight, mats.skylight, { name: 'library-skylight-roof', cast: false });
  addMerged(group, metalDark, mats.metalDark, { name: 'library-metal-dark', cast: false });
  addMerged(group, metalLight, mats.metalLight, { name: 'library-metal-light', cast: false });
  addMerged(group, roofMetal, mats.roofMetal, { name: 'library-roof-units' });
  addMerged(group, undercroft, mats.undercroft, { name: 'library-undercroft', cast: false });
  addMerged(group, topiary, mats.topiary, { name: 'library-topiary' });
  addMerged(group, glassWalls, mats.libraryGlass, { name: 'library-glass-walls', cast: false, receive: false });

  scene.add(group);
  return { group };
}

export default buildLibrary;
