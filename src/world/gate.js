import * as THREE from 'three';
import { addMerged, boxGeo, planBox, normalizeGeo, mergeParts } from './utils.js';

function remapAtlasUV(geo, panel, count) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, (uv.getX(i) + panel) / count);
  }
  uv.needsUpdate = true;
  return geo;
}

function pyramidRoof(w, d, h, overhang) {
  const g = new THREE.ConeGeometry(1, 1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.scale((w + overhang * 2) / Math.SQRT2, h, (d + overhang * 2) / Math.SQRT2);
  return g;
}

function fenceRun(parts, x0, x1, z, yBase, h) {
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  parts.push(planBox(len, 0.07, 0.08, cx, yBase + h, z));
  parts.push(planBox(len, 0.06, 0.07, cx, yBase + 0.1, z));
  const step = 0.22;
  const n = Math.floor(len / step);
  for (let i = 1; i < n; i++) {
    const x = x0 + (len * i) / n;
    parts.push(planBox(0.045, h, 0.045, x, yBase + 0.06, z));
  }
  // 立柱
  const posts = Math.max(2, Math.round(len / 3.2));
  for (let i = 0; i <= posts; i++) {
    const x = x0 + (len * i) / posts;
    parts.push(planBox(0.12, h + 0.16, 0.12, x, yBase, z));
  }
}

function slidingGate(parts, x, z0, z1, y0, h) {
  const len = z1 - z0;
  const cz = (z0 + z1) / 2;
  // 外框
  parts.push(planBox(0.09, h, 0.1, x, y0, z0));
  parts.push(planBox(0.09, h, 0.1, x, y0, z1));
  parts.push(planBox(0.09, 0.1, len, x, y0 + h - 0.1, cz));
  parts.push(planBox(0.09, 0.1, len, x, y0 + 0.08, cz));
  parts.push(planBox(0.07, 0.07, len, x, y0 + h * 0.52, cz));
  const n = Math.floor(len / 0.2);
  for (let i = 1; i < n; i++) {
    const z = z0 + (len * i) / n;
    parts.push(planBox(0.045, h - 0.16, 0.045, x, y0 + 0.08, z));
  }
  // 底部滑轮
  parts.push(planBox(0.22, 0.14, 0.32, x, 0.0, z0 + 0.5));
  parts.push(planBox(0.22, 0.14, 0.32, x, 0.0, z1 - 0.5));
}

/**
 * 校门：四字石牌、门柱与校徽、人行/车行门洞、铁艺围墙、红顶门房。
 */
export function buildGate({ scene, config, mats }) {
  const G = config.layout.gate;
  const z = G.z;
  const group = new THREE.Group();
  group.name = 'gate';

  const stoneBeige = [];
  const stoneLight = [];
  const stoneWarm = [];
  const graniteDark = [];
  const granite = [];
  const metalDark = [];
  const roofRed = [];
  const glassDark = [];
  const gold = [];
  const hedge = [];
  const bulbs = [];
  const signFaces = [];
  const emblems = [];

  /* ---------- 1. 校名石牌 ---------- */
  const S = G.sign;
  const totalW = S.count * S.blockW + (S.count - 1) * S.gap;

  // 基座
  stoneWarm.push(boxGeo(S.plinthW, S.plinthH, S.plinthD, 3, 3).translate(0, S.plinthH / 2, z));
  stoneLight.push(boxGeo(S.plinthW + 0.34, 0.13, S.plinthD + 0.34, 3, 3).translate(0, S.plinthH + 0.065, z));
  // 基座两侧绿篱花池
  for (const side of [-1, 1]) {
    stoneBeige.push(boxGeo(1.0, 0.46, 1.45, 2, 2).translate(side * (S.plinthW / 2 + 0.72), 0.23, z));
    hedge.push(boxGeo(0.86, 0.5, 1.28, 2, 2).translate(side * (S.plinthW / 2 + 0.72), 0.62, z));
  }

  const baseY = S.plinthH + 0.13;
  const yCenter = baseY + S.blockH / 2;
  for (let i = 0; i < S.count; i++) {
    const cx = (i - (S.count - 1) / 2) * (S.blockW + S.gap);
    // 深色花岗岩碑体
    graniteDark.push(boxGeo(S.blockW, S.blockH, S.blockD, 2, 2).translate(cx, yCenter, z));
    // 顶部压顶细线
    granite.push(boxGeo(S.blockW + 0.04, 0.05, S.blockD + 0.04, 2, 2).translate(cx, yCenter + S.blockH / 2 + 0.025, z));
    // 正反面字牌（图集 4 格）
    const front = new THREE.PlaneGeometry(S.blockW * 0.98, S.blockH * 0.98);
    remapAtlasUV(front, i, S.count);
    front.translate(cx, yCenter, z + S.blockD / 2 + 0.014);
    signFaces.push(front);

    const back = new THREE.PlaneGeometry(S.blockW * 0.98, S.blockH * 0.98);
    remapAtlasUV(back, i, S.count);
    back.rotateY(Math.PI);
    back.translate(cx, yCenter, z - S.blockD / 2 - 0.014);
    signFaces.push(back);

    // 碑前地灯
    metalDark.push(boxGeo(0.2, 0.14, 0.26, 1, 1).translate(cx, 0.07, z + S.plinthD / 2 + 0.55));
    bulbs.push(boxGeo(0.14, 0.06, 0.18, 1, 1).translate(cx, 0.17, z + S.plinthD / 2 + 0.55));
  }

  /* ---------- 2. 门柱 + 校徽 ---------- */
  const P = G.pylon;
  for (const side of [-1, 1]) {
    const px = side * P.x;
    stoneWarm.push(boxGeo(P.w + 0.44, 0.7, P.d + 0.44, 2.5, 2.5).translate(px, 0.35, P.z));
    stoneBeige.push(boxGeo(P.w, P.h - 0.7, P.d, 2.5, 2.5).translate(px, 0.7 + (P.h - 0.7) / 2, P.z));
    stoneLight.push(boxGeo(P.w + 0.36, 0.28, P.d + 0.36, 2.5, 2.5).translate(px, P.h + 0.14, P.z));
    // 柱顶灯
    metalDark.push(new THREE.CylinderGeometry(0.22, 0.3, 0.2, 8).translate(px, P.h + 0.38, P.z));
    bulbs.push(new THREE.SphereGeometry(0.23, 12, 8).translate(px, P.h + 0.72, P.z));
    // 校徽（南、北两面）
    const ef = new THREE.PlaneGeometry(1.32, 1.32);
    ef.translate(px, 4.55, P.z + P.d / 2 + 0.016);
    emblems.push(ef);
    const eb = new THREE.PlaneGeometry(1.32, 1.32);
    eb.rotateY(Math.PI);
    eb.translate(px, 4.55, P.z - P.d / 2 - 0.016);
    emblems.push(eb);
    // 柱身竖向凹槽
    for (const off of [-0.42, 0.42]) {
      stoneWarm.push(boxGeo(0.08, P.h - 1.6, 0.05, 1, 1).translate(px + off, 0.7 + (P.h - 0.7) / 2 + 0.2, P.z + P.d / 2 + 0.025));
    }
  }

  /* ---------- 3. 两侧矮墙 + 铁艺栏杆 ---------- */
  const buildWall = (W) => {
    for (const side of [-1, 1]) {
      const x0 = W.inner;
      const x1 = W.outer;
      const cx = side * (x0 + x1) / 2;
      const len = x1 - x0;
      stoneBeige.push(boxGeo(len, W.h, W.d, 3, 3).translate(cx, W.h / 2, z));
      stoneLight.push(boxGeo(len + 0.08, 0.13, W.d + 0.18, 3, 3).translate(cx, W.h + 0.065, z));
      stoneWarm.push(boxGeo(len + 0.1, 0.2, W.d + 0.14, 3, 3).translate(cx, 0.1, z));
      if (side === 1) fenceRun(metalDark, x0 + 0.15, x1 - 0.15, z, W.h + 0.12, W.fenceH);
      else fenceRun(metalDark, -(x1 - 0.15), -(x0 + 0.15), z, W.h + 0.12, W.fenceH);
    }
  };
  buildWall(G.wall);
  buildWall(G.outerWall);

  // 门柱与矮墙之间的铁艺连接段（行人门旁）
  for (const side of [-1, 1]) {
    const xa = side * (P.x + P.w / 2 + 0.05);
    const xb = side * (G.wall.inner - 0.05);
    const len = Math.abs(xb - xa);
    const cx = (xa + xb) / 2;
    metalDark.push(planBox(len, 0.07, 0.08, cx, 2.1, z));
    metalDark.push(planBox(len, 0.06, 0.07, cx, 0.35, z));
    for (let i = 0; i <= 6; i++) {
      const x = xa + ((xb - xa) * i) / 6;
      metalDark.push(planBox(0.055, 1.85, 0.055, x, 0.3, z));
    }
  }

  /* ---------- 4. 伸缩门（收起状态） ---------- */
  slidingGate(metalDark, -(G.vehicleLanes.outer + 0.42), z - 3.4, z + 1.0, 0.1, 1.8);
  slidingGate(metalDark, G.vehicleLanes.outer + 0.42, z - 3.4, z + 1.0, 0.1, 1.8);

  /* ---------- 5. 红顶门房 ---------- */
  const H = G.gatehouse;
  for (const side of [-1, 1]) {
    const hx = side * H.x;
    const hz = H.z;
    // 台基
    stoneWarm.push(boxGeo(H.w + 0.7, 0.26, H.d + 0.7, 3, 3).translate(hx, 0.13, hz));
    // 墙体
    stoneLight.push(boxGeo(H.w, H.h, H.d, 3.5, 3.5).translate(hx, 0.26 + H.h / 2, hz));
    // 勒脚
    stoneBeige.push(boxGeo(H.w + 0.1, 0.75, H.d + 0.1, 3, 3).translate(hx, 0.26 + 0.375, hz));
    // 檐口
    stoneLight.push(boxGeo(H.w + 1.2, 0.2, H.d + 1.2, 3, 3).translate(hx, 0.26 + H.h + 0.1, hz));
    // 红瓦四坡顶
    const roof = pyramidRoof(H.w, H.d, H.roofH, H.overhang);
    roof.translate(hx, 0.26 + H.h + 0.2 + H.roofH / 2, hz);
    roofRed.push(roof);
    // 屋脊宝顶
    const finial = new THREE.SphereGeometry(0.18, 10, 8);
    finial.translate(hx, 0.26 + H.h + 0.2 + H.roofH + 0.06, hz);
    gold.push(finial);

    // 南立面窗（两扇）+ 窗框
    const wy = 0.26 + 2.05;
    for (const wxOff of [-2.1, 2.1]) {
      const wx = hx + wxOff;
      glassDark.push(planBox(1.55, 1.45, 0.08, wx, wy, hz + H.d / 2 + 0.02));
      // 窗框
      stoneBeige.push(planBox(1.85, 0.14, 0.14, wx, wy + 1.45, hz + H.d / 2 + 0.04));
      stoneBeige.push(planBox(1.85, 0.14, 0.14, wx, wy - 0.12, hz + H.d / 2 + 0.04));
      stoneBeige.push(planBox(0.14, 1.7, 0.14, wx - 0.85, wy - 0.1, hz + H.d / 2 + 0.04));
      stoneBeige.push(planBox(0.14, 1.7, 0.14, wx + 0.85, wy - 0.1, hz + H.d / 2 + 0.04));
      // 窗棂
      stoneBeige.push(planBox(0.07, 1.45, 0.12, wx, wy, hz + H.d / 2 + 0.06));
      stoneBeige.push(planBox(1.55, 0.07, 0.12, wx, wy + 0.48, hz + H.d / 2 + 0.06));
    }
    // 面向来车方向（内侧）的窗
    const innerX = hx - side * (H.w / 2 + 0.02);
    glassDark.push(boxGeo(0.08, 1.45, 1.6, 1, 1).translate(innerX, wy + 0.72, hz));
    stoneBeige.push(boxGeo(0.14, 0.14, 1.9, 1, 1).translate(innerX - side * 0.02, wy + 1.45, hz));
    stoneBeige.push(boxGeo(0.14, 0.14, 1.9, 1, 1).translate(innerX - side * 0.02, wy - 0.12, hz));
  }

  /* ---------- 6. 合并输出 ---------- */
  addMerged(group, stoneBeige, mats.stoneBeige, { name: 'gate-stone-beige' });
  addMerged(group, stoneLight, mats.stoneLight, { name: 'gate-stone-light' });
  addMerged(group, stoneWarm, mats.stoneWarm, { name: 'gate-stone-warm' });
  addMerged(group, graniteDark, mats.graniteDark, { name: 'gate-monoliths' });
  addMerged(group, granite, mats.granite, { name: 'gate-caps' });
  addMerged(group, metalDark, mats.metalDark, { name: 'gate-metal', cast: false });
  addMerged(group, roofRed, mats.roofRed, { name: 'gate-roofs' });
  addMerged(group, glassDark, mats.glassDark, { name: 'gate-windows', cast: false });
  addMerged(group, gold, mats.gold, { name: 'gate-gold', cast: false });
  addMerged(group, hedge, mats.hedge, { name: 'gate-hedge' });
  addMerged(group, bulbs, mats.lampBulb, { name: 'gate-bulbs', cast: false, receive: false });
  addMerged(group, signFaces, mats.gateFace, { name: 'gate-sign-faces', cast: false, receive: true });
  addMerged(group, emblems, mats.emblem, { name: 'gate-emblems', cast: false, receive: false });

  scene.add(group);
  return { group };
}

export default buildGate;
