import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  planBox,
  planeGeoXZ,
  transformGeo,
  mulberry32,
  range,
  pick
} from './utils.js';
import { drawClockFace as redrawClockFace } from './textures.js';

/* ------------------------------------------------------------------ */
/* 四坡屋顶（红瓦坡顶，办公楼 / 国际学术交流中心实景特征）                 */
/* ------------------------------------------------------------------ */
function hipRoofGeo(w, d, h, overhang = 0.9) {
  const a = w / 2 + overhang;
  const b = d / 2 + overhang;
  const c = Math.max(0, a - b * 0.92); // 屋脊半长
  const v = [
    // 前坡（+Z）
    [-a, 0, b], [a, 0, b], [c, h, 0],
    [-a, 0, b], [c, h, 0], [-c, h, 0],
    // 后坡（-Z）
    [a, 0, -b], [-a, 0, -b], [-c, h, 0],
    [a, 0, -b], [-c, h, 0], [c, h, 0],
    // 左坡（-X）
    [-a, 0, -b], [-a, 0, b], [-c, h, 0],
    // 右坡（+X）
    [a, 0, b], [a, 0, -b], [c, h, 0],
    // 檐口底面（封底）
    [-a, 0, -b], [a, 0, -b], [a, 0, b],
    [-a, 0, -b], [a, 0, b], [-a, 0, b]
  ];
  const pos = new Float32Array(v.length * 3);
  v.forEach((p, i) => {
    pos[i * 3] = p[0];
    pos[i * 3 + 1] = p[1];
    pos[i * 3 + 2] = p[2];
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ */
/* 细节辅助：楼名牌 / 无障碍坡道 / 落水管 / 空调外机                       */
/* ------------------------------------------------------------------ */

/** 楼名牌（图集 UV 映射到小平面，朝南 +Z） */
function plaquePlane(x, y, z, w, h, uv) {
  if (!uv) return null;
  const g = new THREE.PlaneGeometry(w, h);
  const a = g.attributes.uv;
  a.setXY(0, uv.u0, uv.vBottom);
  a.setXY(1, uv.u1, uv.vBottom);
  a.setXY(2, uv.u0, uv.vTop);
  a.setXY(3, uv.u1, uv.vTop);
  a.needsUpdate = true;
  g.translate(x, y, z);
  return g;
}

/** 无障碍坡道：三棱柱坡体（北高南低）+ 两侧不锈钢扶手与立柱 */
function addRamp(P, xCenter, w, zHigh, yHigh, zLow, yLow) {
  const dz = zLow - zHigh;
  const dy = yHigh - yLow;
  const len = Math.hypot(dz, dy);
  const slope = Math.atan2(dy, dz);
  const shape = new THREE.Shape();
  shape.moveTo(-zHigh, yHigh);
  shape.lineTo(-zHigh, 0);
  shape.lineTo(-zLow, 0);
  shape.closePath();
  const body = new THREE.ExtrudeGeometry(shape, { depth: w, steps: 1, bevelEnabled: false });
  body.rotateY(Math.PI / 2);
  body.translate(xCenter - w / 2, 0, 0);
  P.stoneWarm.push(body);
  for (const side of [-1, 1]) {
    const rx = xCenter + side * (w / 2 - 0.09);
    const rail = new THREE.CylinderGeometry(0.035, 0.035, len + 0.16, 8);
    rail.rotateX(slope - Math.PI / 2);
    rail.translate(rx, (yHigh + yLow) / 2 + 0.92, (zHigh + zLow) / 2);
    P.gymRibParts.push(rail);
    for (const t of [0.05, 0.5, 0.95]) {
      const pz = zHigh + dz * t;
      const py = yHigh - dy * t;
      const post = new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8);
      post.translate(rx, py + 0.475, pz);
      P.gymRibParts.push(post);
    }
  }
}

/** 立面落水管（深色金属细管） */
function addDownpipe(P, x, z, y0, y1) {
  P.metalParts.push(boxGeo(0.15, y1 - y0, 0.15, 1, 1).translate(x, (y0 + y1) / 2, z));
}

/** 空调外机（浅灰白箱体 + 深色百叶） */
function addAcUnit(P, x, y, z) {
  P.acParts.push(boxGeo(0.86, 0.58, 0.36, 1, 1).translate(x, y, z));
  P.metalParts.push(boxGeo(0.7, 0.42, 0.04, 1, 1).translate(x, y, z + 0.2));
}

/* ------------------------------------------------------------------ */
/* 办公楼 / 国际学术交流中心：退台 + 红瓦四坡顶 + 中央塔楼 + 大台阶       */
/* ------------------------------------------------------------------ */
function buildOfficeBlock(b, P) {
  const wallH = (b.floors - 1) * 3.8; // 主体 4 层
  const frontZ = b.z + b.d / 2;
  // 主体
  P.facadeParts.cream.push(boxGeo(b.w, wallH, b.d, 16, 7.6).translate(b.x, wallH / 2, b.z));
  P.stoneWarm.push(boxGeo(b.w + 0.35, 0.9, b.d + 0.35, 3, 3).translate(b.x, 0.45, b.z));
  P.stoneLight.push(boxGeo(b.w + 0.9, 0.42, b.d + 0.9, 3, 3).translate(b.x, wallH + 0.21, b.z));

  // 二层退台
  const w2 = b.w * 0.74;
  const d2 = b.d * 0.62;
  const h2 = 3.8;
  const z2 = b.z - b.d * 0.06;
  P.facadeParts.cream.push(boxGeo(w2, h2, d2, 16, 7.6).translate(b.x, wallH + h2 / 2, z2));
  P.stoneLight.push(boxGeo(w2 + 0.7, 0.34, d2 + 0.7, 3, 3).translate(b.x, wallH + h2 + 0.17, z2));
  P.redRoofParts.push(hipRoofGeo(w2, d2, 2.5, 1.0).translate(b.x, wallH + h2 + 0.34, z2));

  // 中央塔楼（起于二层退台标高）
  const w3 = b.w * 0.34;
  const d3 = b.d * 0.46;
  const h3 = 10.0;
  P.facadeParts.cream.push(boxGeo(w3, h3, d3, 16, 7.6).translate(b.x, wallH + h3 / 2, z2));
  P.stoneLight.push(boxGeo(w3 + 0.6, 0.36, d3 + 0.6, 3, 3).translate(b.x, wallH + h3 + 0.18, z2));
  // 塔楼竖向窗带
  for (let i = -2; i <= 2; i++) {
    P.glassParts.push(boxGeo(1.15, h3 * 0.62, 0.12, 1, 1).translate(b.x + i * w3 * 0.16, wallH + h3 * 0.52, z2 + d3 / 2 + 0.05));
  }
  P.redRoofParts.push(hipRoofGeo(w3, d3, 3.0, 0.9).translate(b.x, wallH + h3 + 0.36, z2));

  // 主入口门厅玻璃 + 雨棚
  const cw = Math.min(14, b.w * 0.5);
  P.glassParts.push(boxGeo(cw * 0.86, 3.5, 0.12, 1, 1).translate(b.x, 1.95, frontZ + 0.06));
  P.stoneLight.push(boxGeo(cw + 1.6, 0.42, 3.4, 3, 3).translate(b.x, 4.15, frontZ + 1.7));
  P.stoneLight.push(boxGeo(0.6, 4.0, 0.6, 2, 2).translate(b.x - cw * 0.46, 2.0, frontZ + 2.9));
  P.stoneLight.push(boxGeo(0.6, 4.0, 0.6, 2, 2).translate(b.x + cw * 0.46, 2.0, frontZ + 2.9));

  // 宽大台阶（三级平台）
  P.stoneWarm.push(boxGeo(b.w * 0.72, 0.22, 3.0, 3, 3).translate(b.x, 0.11, frontZ + 1.8));
  P.stoneWarm.push(boxGeo(b.w * 0.6, 0.22, 2.2, 3, 3).translate(b.x, 0.33, frontZ + 1.4));
  P.stoneWarm.push(boxGeo(b.w * 0.5, 0.22, 1.5, 3, 3).translate(b.x, 0.55, frontZ + 1.0));

  // 白色景观石（实景中台阶旁的景石雕塑：多面体切面造型）
  const rockGeo = new THREE.DodecahedronGeometry(1.9, 0);
  rockGeo.scale(1.0, 1.35, 0.72);
  rockGeo.rotateY(0.5);
  rockGeo.rotateZ(0.12);
  rockGeo.translate(b.x + b.w * 0.36, 2.55, frontZ + 3.5);
  P.stoneLight.push(rockGeo);
  const rock2 = new THREE.DodecahedronGeometry(1.15, 0);
  rock2.scale(1.0, 1.05, 0.8);
  rock2.rotateY(1.1);
  rock2.translate(b.x + b.w * 0.36 + 2.0, 1.15, frontZ + 3.1);
  P.stoneLight.push(rock2);

  // 入口两侧绿篱
  const hedgeW = b.w * 0.2;
  P.hedgeParts.push(boxGeo(hedgeW, 0.85, 1.5, 2.5, 2.5).translate(b.x - cw * 0.72 - hedgeW / 2, 0.43, frontZ + 2.2));
  P.hedgeParts.push(boxGeo(hedgeW, 0.85, 1.5, 2.5, 2.5).translate(b.x + cw * 0.72 + hedgeW / 2, 0.43, frontZ + 2.2));

  // 屋面设备
  P.roofMetal.push(boxGeo(3.0, 1.1, 2.2, 2, 2).translate(b.x - w2 * 0.3, wallH + 0.4 + 0.55, z2 + d2 * 0.18));
  P.roofMetal.push(boxGeo(2.6, 1.0, 2.0, 2, 2).translate(b.x + w2 * 0.3, wallH + 0.4 + 0.5, z2 - d2 * 0.1));

  // 层间线脚（每层一道）
  for (let f = 1; f < b.floors - 1; f++) {
    P.stoneLight.push(boxGeo(b.w + 0.22, 0.16, b.d + 0.22, 3, 3).translate(b.x, f * 3.8, b.z));
  }
  // 转角壁柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      P.stoneLight.push(
        boxGeo(0.8, wallH, 0.8, 3, 3).translate(b.x + sx * (b.w / 2 - 0.3), wallH / 2, b.z + sz * (b.d / 2 - 0.3))
      );
    }
  }
  // 落水管
  for (const sx of [-1, 1]) {
    addDownpipe(P, b.x + sx * (b.w / 2 - 1.3), frontZ + 0.09, 0.9, wallH);
    addDownpipe(P, b.x + sx * (b.w / 2 - 1.3), b.z - b.d / 2 - 0.09, 0.9, wallH);
  }
  // 空调外机（入口两侧立面，错落布置）
  const acSeed = mulberry32(Math.round((b.x + 800) * 11 + (b.z + 800) * 5));
  for (let f = 0; f < b.floors - 2; f++) {
    for (const sx of [-1, 1]) {
      if (range(acSeed, 0, 1) > 0.55) continue;
      const ax = b.x + sx * range(acSeed, cw * 0.75 + 2.2, b.w * 0.42);
      addAcUnit(P, ax, f * 3.8 + 0.36, frontZ + 0.2);
    }
  }
  // 楼名牌（门厅雨棚上方）
  P.plaqueParts.push(plaquePlane(b.x, 5.55, frontZ + 0.1, 4.2, 1.35, P.plaqueUv));
  // 无障碍坡道（大台阶东侧）
  addRamp(P, b.x + b.w * 0.36 + 1.35, 1.4, frontZ + 1.0, 0.66, frontZ + 6.0, 0.02);
}

/* ------------------------------------------------------------------ */
/* 科技馆：灰色框架 + 大面积蓝色玻璃幕墙 + 竖向石肋                        */
/* ------------------------------------------------------------------ */
function buildGlassHall(b, P) {
  const wallH = b.floors * 3.8;
  const frontZ = b.z + b.d / 2;
  P.facadeParts.gray.push(boxGeo(b.w, wallH, b.d, 16, 7.6).translate(b.x, wallH / 2, b.z));
  P.stoneWarm.push(boxGeo(b.w + 0.35, 1.0, b.d + 0.35, 3, 3).translate(b.x, 0.5, b.z));
  P.stoneLight.push(boxGeo(b.w + 1.0, 0.55, b.d + 1.0, 3, 3).translate(b.x, wallH + 0.27, b.z));

  // 主立面玻璃幕墙（通高大面积蓝色反射玻璃，比例贴近真实幕墙）
  const gw = b.w * 0.78;
  const gh = wallH - 1.9;
  const gy = 1.0 + gh / 2;
  const g = new THREE.PlaneGeometry(gw, gh);
  g.translate(b.x, gy, frontZ + 0.1);
  P.curtainParts.push(g);
  // 幕墙竖梃与横梃
  const bays = 12;
  for (let i = 0; i <= bays; i++) {
    P.metalParts.push(boxGeo(0.11, gh, 0.18, 1, 1).translate(b.x - gw / 2 + (gw * i) / bays, gy, frontZ + 0.2));
  }
  const rows = 6;
  for (let k = 1; k < rows; k++) {
    P.metalParts.push(boxGeo(gw, 0.11, 0.18, 1, 1).translate(b.x, 1.0 + (gh * k) / rows, frontZ + 0.2));
  }
  // 白色石材幕墙细边框
  P.stoneLight.push(boxGeo(gw + 0.9, 0.5, 0.55, 3, 3).translate(b.x, 0.75, frontZ + 0.22));
  P.stoneLight.push(boxGeo(gw + 0.9, 0.5, 0.55, 3, 3).translate(b.x, 1.0 + gh + 0.25, frontZ + 0.22));
  P.stoneLight.push(boxGeo(0.42, gh + 1.0, 0.55, 3, 3).translate(b.x - gw / 2 - 0.21, gy + 0.25, frontZ + 0.22));
  P.stoneLight.push(boxGeo(0.42, gh + 1.0, 0.55, 3, 3).translate(b.x + gw / 2 + 0.21, gy + 0.25, frontZ + 0.22));
  // 两侧竖向石肋（位于幕墙与建筑转角之间的余量内）
  const margin = (b.w - gw) / 2;
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const off = gw / 2 + margin * (0.32 + k * 0.42);
      P.stoneLight.push(boxGeo(0.46, wallH - 1.4, 0.5, 2, 2).translate(b.x + side * off, wallH / 2 + 0.35, frontZ + 0.22));
    }
  }
  // 入口雨棚 + 台阶（居中，压在幕墙前）
  P.stoneLight.push(boxGeo(gw * 0.36, 0.36, 3.0, 3, 3).translate(b.x, 4.5, frontZ + 1.6));
  P.stoneLight.push(boxGeo(0.42, 4.3, 0.42, 2, 2).translate(b.x - gw * 0.15, 2.15, frontZ + 2.9));
  P.stoneLight.push(boxGeo(0.42, 4.3, 0.42, 2, 2).translate(b.x + gw * 0.15, 2.15, frontZ + 2.9));
  P.stoneWarm.push(boxGeo(gw * 0.46, 0.24, 2.4, 3, 3).translate(b.x, 0.12, frontZ + 1.6));
  P.stoneWarm.push(boxGeo(gw * 0.38, 0.24, 1.6, 3, 3).translate(b.x, 0.36, frontZ + 1.2));
  // 屋面设备
  P.roofMetal.push(boxGeo(5.0, 1.6, 3.2, 2, 2).translate(b.x - 8, wallH + 0.55 + 0.8, b.z - 3));
  P.roofMetal.push(boxGeo(3.6, 1.2, 2.6, 2, 2).translate(b.x + 9, wallH + 0.55 + 0.6, b.z + 2));
  // 层间线脚
  for (let f = 1; f < b.floors; f++) {
    P.stoneLight.push(boxGeo(b.w + 0.2, 0.16, b.d + 0.2, 3, 3).translate(b.x, f * 3.8, b.z));
  }
  // 转角壁柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      P.stoneLight.push(
        boxGeo(0.85, wallH, 0.85, 3, 3).translate(b.x + sx * (b.w / 2 - 0.32), wallH / 2, b.z + sz * (b.d / 2 - 0.32))
      );
    }
  }
  // 落水管
  for (const sx of [-1, 1]) {
    addDownpipe(P, b.x + sx * (b.w / 2 - 1.4), frontZ + 0.09, 0.9, wallH);
    addDownpipe(P, b.x + sx * (b.w / 2 - 1.4), b.z - b.d / 2 - 0.09, 0.9, wallH);
  }
  // 楼名牌（幕墙西侧石墙凹槽内）
  const plaqueOff = gw / 2 + margin * 0.53;
  P.plaqueParts.push(plaquePlane(b.x - plaqueOff, 5.1, frontZ + 0.04, 1.25, 0.66, P.plaqueUv));
  // 无障碍坡道（入口台阶东侧）
  addRamp(P, b.x + gw * 0.23 + 1.25, 1.4, frontZ + 0.9, 0.6, frontZ + 5.4, 0.02);
}

/* ------------------------------------------------------------------ */
/* 体育馆：大跨度拱形（筒壳）金属屋面 + 玻璃入口                           */
/* ------------------------------------------------------------------ */
function buildGym(b, P) {
  const wallH = 11.6;
  const frontZ = b.z + b.d / 2;
  P.facadeParts.gray.push(boxGeo(b.w, wallH, b.d, 16, 7.6).translate(b.x, wallH / 2, b.z));
  P.stoneWarm.push(boxGeo(b.w + 0.4, 1.1, b.d + 0.4, 3, 3).translate(b.x, 0.55, b.z));
  P.stoneLight.push(boxGeo(b.w + 0.8, 0.45, b.d + 0.8, 3, 3).translate(b.x, wallH + 0.22, b.z));
  // 筒壳屋面（半圆柱沿 X 轴，弧面朝上）
  const r = b.d / 2 + 1.0;
  const roofY = wallH + 0.45;
  const roof = new THREE.CylinderGeometry(r, r, b.w + 2.2, 36, 1, false, 0, Math.PI);
  roof.rotateZ(Math.PI / 2);
  roof.translate(b.x, roofY, b.z);
  P.barrelParts.push(roof);
  // 环向加劲肋（沿长度方向等距的半圆细带，表现金属屋面板分格）
  const ribCount = Math.round((b.w + 2.2) / 4.3);
  for (let i = 0; i <= ribCount; i++) {
    const dx = -(b.w + 2.2) / 2 + ((b.w + 2.2) * i) / ribCount;
    const rib = new THREE.CylinderGeometry(r + 0.07, r + 0.07, 0.32, 36, 1, true, 0, Math.PI);
    rib.rotateZ(Math.PI / 2);
    rib.translate(b.x + dx, roofY, b.z);
    P.gymRibParts.push(rib);
  }
  // 纵向檩条分格（两道细带，位于弧面 35° / 145° 处）
  for (const a of [Math.PI * 0.2, Math.PI * 0.8]) {
    const purlin = new THREE.CylinderGeometry(r + 0.045, r + 0.045, b.w + 2.4, 36, 1, true, a - 0.022, 0.044);
    purlin.rotateZ(Math.PI / 2);
    purlin.translate(b.x, roofY, b.z);
    P.gymRibParts.push(purlin);
  }
  // 檐口收边 + 屋脊通风帽
  P.gymRibParts.push(boxGeo(b.w + 2.6, 0.34, 0.55, 2, 2).translate(b.x, roofY + 0.1, b.z + r - 0.06));
  P.gymRibParts.push(boxGeo(b.w + 2.6, 0.34, 0.55, 2, 2).translate(b.x, roofY + 0.1, b.z - r + 0.06));
  P.gymRibParts.push(boxGeo(b.w + 0.8, 0.34, 1.5, 2, 2).translate(b.x, roofY + r + 0.06, b.z));
  // 屋面横向采光带
  for (const dx of [-b.w * 0.26, 0, b.w * 0.26]) {
    const strip = new THREE.CylinderGeometry(r + 0.06, r + 0.06, 1.6, 36, 1, false, Math.PI * 0.34, Math.PI * 0.32);
    strip.rotateZ(Math.PI / 2);
    strip.translate(b.x + dx, roofY, b.z);
    P.glassParts.push(strip);
  }
  // 正面玻璃门厅
  const gw = b.w * 0.42;
  P.glassParts.push(boxGeo(gw, 4.6, 0.14, 1, 1).translate(b.x, 2.5, frontZ + 0.07));
  P.stoneLight.push(boxGeo(gw + 2.2, 0.46, 3.2, 3, 3).translate(b.x, 5.1, frontZ + 1.7));
  P.stoneWarm.push(boxGeo(gw + 4.0, 0.24, 2.8, 3, 3).translate(b.x, 0.12, frontZ + 1.8));
  P.stoneWarm.push(boxGeo(gw + 2.6, 0.24, 2.0, 3, 3).translate(b.x, 0.36, frontZ + 1.4));
  // 侧面竖向窗带
  for (const side of [-1, 1]) {
    for (let k = -2; k <= 2; k++) {
      P.glassParts.push(boxGeo(0.12, 5.4, 2.2, 1, 1).translate(b.x + side * (b.w / 2 + 0.05), 6.2, b.z + k * b.d * 0.16));
    }
  }
  // 层间线脚
  for (const fy of [4.4, 8.0]) {
    P.stoneLight.push(boxGeo(b.w + 0.22, 0.18, b.d + 0.22, 3, 3).translate(b.x, fy, b.z));
  }
  // 落水管（四角）
  for (const sx of [-1, 1]) {
    addDownpipe(P, b.x + sx * (b.w / 2 - 1.2), frontZ + 0.09, 0.9, wallH);
    addDownpipe(P, b.x + sx * (b.w / 2 - 1.2), b.z - b.d / 2 - 0.09, 0.9, wallH);
  }
  // 楼名牌（门厅雨棚上方）
  P.plaqueParts.push(plaquePlane(b.x, 6.25, frontZ + 0.1, 3.9, 1.25, P.plaqueUv));
  // 无障碍坡道（门厅台阶东侧）
  addRamp(P, b.x + gw / 2 + 2.0 + 1.3, 1.4, frontZ + 1.0, 0.6, frontZ + 5.8, 0.02);
}

/* ------------------------------------------------------------------ */
/* 姜黄色教学楼群                                                      */
/* ------------------------------------------------------------------ */
function buildTeachingBuildings(config, mats, quality, plaqueUvs = []) {
  const facadeParts = { ochre: [], cream: [], gray: [] };
  const stoneLight = [];
  const stoneWarm = [];
  const roofParts = [];
  const glassParts = [];
  const roofMetal = [];
  const redRoofParts = [];
  const curtainParts = [];
  const barrelParts = [];
  const gymRibParts = [];
  const hedgeParts = [];
  const metalParts = [];
  const plaqueParts = [];
  const acParts = [];
  const special = {
    facadeParts,
    stoneLight,
    stoneWarm,
    roofParts,
    glassParts,
    roofMetal,
    redRoofParts,
    curtainParts,
    barrelParts,
    gymRibParts,
    hedgeParts,
    metalParts,
    plaqueParts,
    acParts,
    plaqueUv: null
  };

  config.layout.buildings.forEach((b, bIdx) => {
    special.plaqueUv = plaqueUvs[bIdx] || null;
    if (b.style === 'office') {
      buildOfficeBlock(b, special);
      return;
    }
    if (b.style === 'glass') {
      buildGlassHall(b, special);
      return;
    }
    if (b.style === 'gym') {
      buildGym(b, special);
      return;
    }
    const wallH = b.floors * 3.8;
    // 主体：立面贴图按 16m（4 开间）× 7.6m（2 层）平铺
    const body = boxGeo(b.w, wallH, b.d, 16, 7.6);
    body.translate(b.x, wallH / 2, b.z);
    facadeParts[b.style].push(body);

    // 勒脚
    stoneWarm.push(boxGeo(b.w + 0.35, 0.85, b.d + 0.35, 3, 3).translate(b.x, 0.425, b.z));

    // 平屋面 + 女儿墙压顶
    roofParts.push(boxGeo(b.w + 0.9, 0.5, b.d + 0.9, 3, 3).translate(b.x, wallH + 0.25, b.z));
    stoneLight.push(boxGeo(b.w + 1.0, 0.22, b.d + 1.0, 3, 3).translate(b.x, wallH + 0.58, b.z));

    // 屋顶楼梯间 / 设备
    const seed = mulberry32(Math.round((b.x + 500) * 13 + (b.z + 500) * 7));
    const bulkW = Math.min(8, b.w * 0.2);
    const bulkD = Math.min(6, b.d * 0.28);
    const bx = b.x + range(seed, -b.w * 0.22, b.w * 0.22);
    const bz = b.z - range(seed, 0, b.d * 0.18);
    roofParts.push(boxGeo(bulkW, 2.4, bulkD, 3, 3).translate(bx, wallH + 0.5 + 1.2, bz));
    roofParts.push(boxGeo(bulkW + 0.4, 0.2, bulkD + 0.4, 3, 3).translate(bx, wallH + 2.95, bz));
    for (let k = 0; k < 3; k++) {
      const ax = b.x + range(seed, -b.w * 0.38, b.w * 0.38);
      const az = b.z + range(seed, -b.d * 0.3, b.d * 0.3);
      roofMetal.push(boxGeo(range(seed, 1.4, 2.8), range(seed, 0.8, 1.4), range(seed, 1.2, 2.2), 2, 2).translate(ax, wallH + 0.5 + 0.5, az));
    }

    // 南立面入口雨棚 + 门厅玻璃
    const frontZ = b.z + b.d / 2;
    const backZ = b.z - b.d / 2;
    const cw = Math.min(10, b.w * 0.24);
    if (b.z > -100) {
      stoneLight.push(boxGeo(cw, 0.36, 3.0, 3, 3).translate(b.x, 3.9, frontZ + 1.45));
      stoneWarm.push(boxGeo(cw + 0.2, 0.16, 3.2, 3, 3).translate(b.x, 4.16, frontZ + 1.45));
      glassParts.push(boxGeo(cw * 0.8, 3.2, 0.12, 1, 1).translate(b.x, 1.75, frontZ + 0.06));
      // 入口台阶
      stoneWarm.push(boxGeo(cw + 2.2, 0.22, 2.6, 3, 3).translate(b.x, 0.11, frontZ + 1.9));
      stoneWarm.push(boxGeo(cw + 1.4, 0.22, 1.8, 3, 3).translate(b.x, 0.33, frontZ + 1.5));
      // 入口两侧竖柱
      stoneLight.push(boxGeo(0.55, 3.9, 0.55, 2, 2).translate(b.x - cw * 0.42, 1.95, frontZ + 2.6));
      stoneLight.push(boxGeo(0.55, 3.9, 0.55, 2, 2).translate(b.x + cw * 0.42, 1.95, frontZ + 2.6));
    }
    // 侧立面少量竖向装饰带
    for (const side of [-1, 1]) {
      const sx = b.x + side * (b.w / 2 + 0.06);
      stoneLight.push(boxGeo(0.3, wallH, 1.0, 2, 2).translate(sx, wallH / 2, b.z - b.d * 0.28));
      stoneLight.push(boxGeo(0.3, wallH, 1.0, 2, 2).translate(sx, wallH / 2, b.z + b.d * 0.28));
    }

    // 层间线脚（每层一道，强化楼层水平划分）
    for (let f = 1; f < b.floors; f++) {
      stoneLight.push(boxGeo(b.w + 0.26, 0.16, b.d + 0.26, 3, 3).translate(b.x, f * 3.8, b.z));
    }
    // 转角壁柱
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        stoneLight.push(
          boxGeo(0.75, wallH, 0.75, 3, 3).translate(b.x + sx * (b.w / 2 - 0.28), wallH / 2, b.z + sz * (b.d / 2 - 0.28))
        );
      }
    }
    // 正背立面壁柱（每 8m 一道，避开入口与楼名牌）
    for (let px = b.x - b.w / 2 + 4; px < b.x + b.w / 2 - 2; px += 8) {
      if (Math.abs(px - b.x) < 3.0) continue;
      stoneLight.push(boxGeo(0.5, wallH - 0.85, 0.24, 2, 2).translate(px, 0.85 + (wallH - 0.85) / 2, frontZ + 0.12));
      stoneLight.push(boxGeo(0.5, wallH - 0.85, 0.24, 2, 2).translate(px, 0.85 + (wallH - 0.85) / 2, backZ - 0.12));
    }
    // 落水管
    for (const sx of [-1, 1]) {
      addDownpipe(special, b.x + sx * (b.w / 2 - 1.2), frontZ + 0.09, 0.9, wallH);
      addDownpipe(special, b.x + sx * (b.w / 2 - 1.2), backZ - 0.09, 0.9, wallH);
    }
    // 空调外机（各层错落布置在窗间墙上）
    const acSeed = mulberry32(Math.round((b.x + 900) * 17 + (b.z + 900) * 3));
    for (let f = 0; f < b.floors; f++) {
      const n = f === 0 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        if (range(acSeed, 0, 1) > 0.62) continue;
        const ax = b.x + range(acSeed, -b.w * 0.4, b.w * 0.4);
        if (Math.abs(ax - b.x) < cw * 0.6 + 1.3) continue;
        addAcUnit(special, ax, f * 3.8 + 0.36, frontZ + 0.2);
      }
    }
    if (b.z > -100) {
      // 楼名牌（门厅雨棚上方）
      plaqueParts.push(plaquePlane(b.x, 4.92, frontZ + 0.1, 3.3, 1.05, special.plaqueUv));
      // 无障碍坡道（入口台阶东侧）
      addRamp(special, b.x + (cw + 2.2) / 2 + 1.55, 1.35, frontZ + 0.9, 0.44, frontZ + 4.8, 0.02);
    }
  });

  return {
    facadeParts,
    stoneLight,
    stoneWarm,
    roofParts,
    glassParts,
    roofMetal,
    redRoofParts,
    curtainParts,
    barrelParts,
    gymRibParts,
    hedgeParts,
    metalParts,
    plaqueParts,
    acParts
  };
}

/* ------------------------------------------------------------------ */
/* 香港回归纪念钟                                                      */
/* ------------------------------------------------------------------ */
function buildClockTower(config, mats) {
  const C = config.layout.clockTower;
  const g = new THREE.Group();
  g.name = 'clock-tower';
  g.position.set(C.x, 0, C.z);

  const white = [];
  const trim = [];
  const glass = [];
  const metal = [];
  const gold = [];
  const faces = [];
  const bulbs = [];

  // 台基
  trim.push(boxGeo(5.6, 0.6, 5.6, 2.5, 2.5).translate(0, 0.3, 0));
  white.push(boxGeo(4.7, 0.7, 4.7, 2.5, 2.5).translate(0, 0.95, 0));
  trim.push(boxGeo(4.3, 0.28, 4.3, 2.5, 2.5).translate(0, 1.44, 0));

  // 三段收分塔身
  const yBase = 1.58;
  const shaftSegs = [
    { w: 3.9, y0: yBase, y1: 8.2 },
    { w: 3.5, y0: 8.2, y1: 14.6 },
    { w: 3.15, y0: 14.6, y1: 17.8 }
  ];
  for (const s of shaftSegs) {
    white.push(boxGeo(s.w, s.y1 - s.y0, s.w, 2.5, 2.5).translate(0, (s.y0 + s.y1) / 2, 0));
    trim.push(boxGeo(s.w + 0.24, 0.26, s.w + 0.24, 2.5, 2.5).translate(0, s.y1 - 0.05, 0));
  }
  // 竖向窄窗（四面）
  const slots = [
    { y: 5.1, h: 4.2, w: 0.34, off: 0.85, r: 1.96 },
    { y: 11.4, h: 3.8, w: 0.3, off: 0.76, r: 1.76 },
    { y: 16.2, h: 2.2, w: 0.28, off: 0.66, r: 1.585 }
  ];
  for (const sl of slots) {
    for (const side of [-1, 1]) {
      // 南 / 北
      glass.push(boxGeo(sl.w, sl.h, 0.1, 1, 1).translate(side * sl.off, sl.y, sl.r + 0.03));
      glass.push(boxGeo(sl.w, sl.h, 0.1, 1, 1).translate(side * sl.off, sl.y, -sl.r - 0.03));
      // 东 / 西
      glass.push(boxGeo(0.1, sl.h, sl.w, 1, 1).translate(sl.r + 0.03, sl.y, side * sl.off));
      glass.push(boxGeo(0.1, sl.h, sl.w, 1, 1).translate(-sl.r - 0.03, sl.y, side * sl.off));
    }
  }

  // 钟楼体块
  const clockHousingH = 4.0;
  const housingY = C.clockY;
  const housingW = 4.0;
  white.push(boxGeo(housingW, clockHousingH, housingW, 2.5, 2.5).translate(0, housingY, 0));
  trim.push(boxGeo(housingW + 0.5, 0.32, housingW + 0.5, 2.5, 2.5).translate(0, housingY + clockHousingH / 2 + 0.16, 0));
  trim.push(boxGeo(housingW + 0.34, 0.26, housingW + 0.34, 2.5, 2.5).translate(0, housingY - clockHousingH / 2 - 0.13, 0));
  // 四角小柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      white.push(boxGeo(0.42, clockHousingH + 0.3, 0.42, 2, 2).translate(sx * (housingW / 2 - 0.1), housingY, sz * (housingW / 2 - 0.1)));
    }
  }
  // 钟面
  const faceR = housingW / 2 + 0.035;
  const faceSize = C.clockSize;
  const faceY = housingY;
  const mkFace = (rotY, tx, tz) => {
    const geo = new THREE.PlaneGeometry(faceSize, faceSize);
    geo.rotateY(rotY);
    geo.translate(tx, faceY, tz);
    faces.push(geo);
  };
  mkFace(0, 0, faceR);
  mkFace(Math.PI, 0, -faceR);
  mkFace(Math.PI / 2, faceR, 0);
  mkFace(-Math.PI / 2, -faceR, 0);

  // 开放钟亭（belfry）
  const belfryY0 = housingY + clockHousingH / 2 + 0.32;
  const belfryH = 3.0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      white.push(boxGeo(0.46, belfryH, 0.46, 2, 2).translate(sx * 1.42, belfryY0 + belfryH / 2, sz * 1.42));
    }
  }
  // 横梁
  for (const sy of [belfryY0 + 0.35, belfryY0 + belfryH - 0.25]) {
    trim.push(boxGeo(3.3, 0.28, 0.32, 2, 2).translate(0, sy, 1.42));
    trim.push(boxGeo(3.3, 0.28, 0.32, 2, 2).translate(0, sy, -1.42));
    trim.push(boxGeo(0.32, 0.28, 3.3, 2, 2).translate(1.42, sy, 0));
    trim.push(boxGeo(0.32, 0.28, 3.3, 2, 2).translate(-1.42, sy, 0));
  }
  // 斜撑
  const brace = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    const gb = new THREE.BoxGeometry(0.14, 0.14, len);
    gb.rotateY(ang);
    gb.translate((x0 + x1) / 2, belfryY0 + belfryH / 2, (z0 + z1) / 2);
    metal.push(gb);
  };
  brace(-1.42, 1.42, -0.9, 1.42);
  brace(1.42, 1.42, 0.9, 1.42);
  brace(-1.42, -1.42, -0.9, -1.42);
  brace(1.42, -1.42, 0.9, -1.42);
  // 吊钟
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 0.85, 14, 1, true), mats.gold);
  bell.position.set(0, belfryY0 + belfryH - 0.95, 0);
  g.add(bell);
  metal.push(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6).translate(0, belfryY0 + belfryH - 0.32, 0));

  // 尖顶
  const spireBase = belfryY0 + belfryH + 0.12;
  const spireH = C.spireH;
  const spire = new THREE.ConeGeometry(2.75, spireH, 4, 1);
  spire.rotateY(Math.PI / 4);
  spire.translate(0, spireBase + spireH / 2, 0);
  white.push(spire);
  // 宝顶
  metal.push(new THREE.CylinderGeometry(0.06, 0.09, 1.2, 8).translate(0, spireBase + spireH + 0.5, 0));
  gold.push(new THREE.SphereGeometry(0.22, 12, 10).translate(0, spireBase + spireH + 1.05, 0));
  // 钟亭内照明
  bulbs.push(new THREE.SphereGeometry(0.16, 10, 8).translate(0, belfryY0 + 0.8, 0));

  addMerged(g, white, mats.clockWhite, { name: 'clock-white' });
  addMerged(g, trim, mats.clockTrim, { name: 'clock-trim' });
  addMerged(g, glass, mats.glassDark, { name: 'clock-slots', cast: false });
  addMerged(g, metal, mats.metalDark, { name: 'clock-metal', cast: false });
  addMerged(g, gold, mats.gold, { name: 'clock-gold', cast: false });
  addMerged(g, bulbs, mats.lampBulb, { name: 'clock-bulb', cast: false, receive: false });
  addMerged(g, faces, mats.clockFace, { name: 'clock-faces', cast: false, receive: false });
  return g;
}

/* ------------------------------------------------------------------ */
/* 百卉园：水池、曲桥、六角亭、睡莲、驳岸石                              */
/* ------------------------------------------------------------------ */
function buildPondGarden(config, mats, quality) {
  const P = config.layout.pond;
  const g = new THREE.Group();
  g.name = 'baihui-garden';

  // 水面（椭圆缩放圆盘，UV 保持 0..1 供水面 Shader 使用）
  const waterGeo = new THREE.CircleGeometry(1, 72);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.scale(P.rx, 1, P.rz);
  const water = new THREE.Mesh(waterGeo, mats.waterPond);
  water.position.set(P.x, P.waterY, P.z);
  water.renderOrder = 2;
  water.name = 'pond-water';
  g.add(water);

  // 驳岸石（InstancedMesh）
  const stoneCount = quality.low ? 24 : 42;
  const stoneGeo = new THREE.DodecahedronGeometry(0.8, 0);
  const stones = new THREE.InstancedMesh(stoneGeo, mats.granite, stoneCount);
  stones.name = 'pond-bank-stones';
  stones.castShadow = false;
  stones.receiveShadow = true;
  const sr = mulberry32(919);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2 + range(sr, -0.08, 0.08);
    const rx = P.rx + range(sr, -0.6, 0.7);
    const rz = P.rz + range(sr, -0.5, 0.6);
    const sx = range(sr, 0.7, 1.8);
    const sy = range(sr, 0.45, 0.95);
    const sz = range(sr, 0.7, 1.7);
    dummy.position.set(P.x + Math.cos(a) * rx, P.waterY + sy * 0.28, P.z + Math.sin(a) * rz);
    dummy.rotation.set(range(sr, 0, 3.1), range(sr, 0, 3.1), range(sr, 0, 3.1));
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  stones.instanceMatrix.needsUpdate = true;
  stones.computeBoundingSphere();
  g.add(stones);

  /* ---------- 六角亭 ---------- */
  const PV = P.pavilion;
  const pav = new THREE.Group();
  pav.name = 'baihui-pavilion';
  pav.position.set(PV.x, 0, PV.z);
  g.add(pav);

  const pvStone = [];
  const pvRed = [];
  const pvRoof = [];
  const pvGold = [];
  const pvBulb = [];

  // 台基
  pvStone.push(new THREE.CylinderGeometry(PV.r + 0.55, PV.r + 0.7, 0.5, 6).translate(0, 0.25, 0));
  pvStone.push(new THREE.CylinderGeometry(PV.r + 0.15, PV.r + 0.15, 0.2, 6).translate(0, 0.56, 0));
  const floorY = 0.66;
  // 六根朱红柱
  const colR = PV.r - 0.35;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const cx = Math.cos(a) * colR;
    const cz = Math.sin(a) * colR;
    pvRed.push(new THREE.CylinderGeometry(0.17, 0.2, PV.columnH, 10).translate(cx, floorY + PV.columnH / 2, cz));
    // 柱础
    pvStone.push(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 10).translate(cx, floorY + 0.11, cz));
    // 柱间坐凳栏杆（东侧入口留空）
    const nextA = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const nx = Math.cos(nextA) * colR;
    const nz = Math.sin(nextA) * colR;
    const isEntrance = Math.abs(((a + nextA) / 2) - 0) < 0.55 || Math.abs(Math.sin((a + nextA) / 2)) < 0.22;
    if (!isEntrance) {
      const len = Math.hypot(nx - cx, nz - cz);
      const ang = Math.atan2(nx - cx, nz - cz);
      const rail = new THREE.BoxGeometry(0.12, 0.1, len);
      rail.rotateY(ang);
      rail.translate((cx + nx) / 2, floorY + 0.62, (cz + nz) / 2);
      pvRed.push(rail);
      const rail2 = new THREE.BoxGeometry(0.09, 0.09, len);
      rail2.rotateY(ang);
      rail2.translate((cx + nx) / 2, floorY + 1.15, (cz + nz) / 2);
      pvRed.push(rail2);
    }
  }
  // 额枋
  const topY = floorY + PV.columnH;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const b = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const x0 = Math.cos(a) * colR;
    const z0 = Math.sin(a) * colR;
    const x1 = Math.cos(b) * colR;
    const z1 = Math.sin(b) * colR;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    const beam = new THREE.BoxGeometry(0.22, 0.34, len);
    beam.rotateY(ang);
    beam.translate((x0 + x1) / 2, topY - 0.22, (z0 + z1) / 2);
    pvRed.push(beam);
  }
  // 檐口与六角攒尖顶
  const eaveY = topY + 0.12;
  pvRoof.push(new THREE.CylinderGeometry(PV.r + 1.25, PV.r + 1.25, 0.16, 6).translate(0, eaveY, 0));
  const roofCone = new THREE.ConeGeometry(PV.r + 1.3, PV.roofH, 6, 1);
  roofCone.translate(0, eaveY + 0.08 + PV.roofH / 2, 0);
  pvRoof.push(roofCone);
  // 屋脊宝顶
  pvGold.push(new THREE.SphereGeometry(0.24, 12, 10).translate(0, eaveY + 0.08 + PV.roofH + 0.16, 0));
  pvGold.push(new THREE.CylinderGeometry(0.06, 0.1, 0.55, 8).translate(0, eaveY + 0.08 + PV.roofH + 0.55, 0));
  // 亭内灯笼
  pvBulb.push(new THREE.SphereGeometry(0.2, 12, 10).translate(0, topY - 0.75, 0));

  addMerged(pav, pvStone, mats.pavilionStone, { name: 'pavilion-stone' });
  addMerged(pav, pvRed, mats.pavilionRed, { name: 'pavilion-red' });
  addMerged(pav, pvRoof, mats.pavilionRoof, { name: 'pavilion-roof' });
  addMerged(pav, pvGold, mats.gold, { name: 'pavilion-finial', cast: false });
  addMerged(pav, pvBulb, mats.lampBulb, { name: 'pavilion-lantern', cast: false, receive: false });

  /* ---------- 曲桥 ---------- */
  const BR = P.bridge;
  const bridgeParts = [];
  const bridgeRed = [];
  const deckLen = Math.abs(BR.x1 - BR.x0);
  const deckCx = (BR.x0 + BR.x1) / 2;
  bridgeParts.push(boxGeo(deckLen, 0.24, BR.w, 3, 3).translate(deckCx, 0.56, BR.z));
  bridgeParts.push(boxGeo(deckLen + 0.4, 0.14, BR.w + 0.5, 3, 3).translate(deckCx, 0.43, BR.z));
  // 桥墩
  bridgeParts.push(boxGeo(0.8, 0.55, BR.w + 0.4, 2, 2).translate(deckCx - 1.9, 0.27, BR.z));
  bridgeParts.push(boxGeo(0.8, 0.55, BR.w + 0.4, 2, 2).translate(deckCx + 1.9, 0.27, BR.z));
  // 栏杆
  for (const side of [-1, 1]) {
    const zr = BR.z + side * (BR.w / 2 - 0.12);
    for (const px of [BR.x0 + 0.2, deckCx, BR.x1 - 0.2]) {
      bridgeRed.push(new THREE.BoxGeometry(0.14, 1.0, 0.14).translate(px, 1.15, zr));
    }
    bridgeRed.push(new THREE.BoxGeometry(deckLen - 0.2, 0.1, 0.1).translate(deckCx, 1.62, zr));
    bridgeRed.push(new THREE.BoxGeometry(deckLen - 0.2, 0.08, 0.08).translate(deckCx, 1.14, zr));
  }
  addMerged(g, bridgeParts, mats.pavilionStone, { name: 'garden-bridge' });
  addMerged(g, bridgeRed, mats.pavilionRed, { name: 'garden-bridge-rails' });

  /* ---------- 睡莲 ---------- */
  const padCount = quality.low ? 16 : P.pads;
  const padGeo = new THREE.CircleGeometry(1, 14);
  padGeo.rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeo, mats.lotus, padCount);
  pads.name = 'lotus-pads';
  pads.castShadow = false;
  pads.receiveShadow = false;
  const flowerCount = Math.max(4, Math.floor(padCount * 0.35));
  const flowerGeo = new THREE.IcosahedronGeometry(1, 0);
  const flowers = new THREE.InstancedMesh(flowerGeo, mats.lotusFlower, flowerCount);
  flowers.name = 'lotus-flowers';
  flowers.castShadow = false;
  const lr = mulberry32(6161);
  let fIdx = 0;
  for (let i = 0; i < padCount; i++) {
    const a = range(lr, 0, Math.PI * 2);
    const rr = Math.sqrt(lr()) * 0.78;
    const px = P.x + Math.cos(a) * P.rx * rr;
    const pz = P.z + Math.sin(a) * P.rz * rr;
    // 避开亭子与桥
    const nearPav = Math.hypot(px - PV.x, pz - PV.z) < PV.r + 2.2;
    const nearBridge = px > BR.x1 - 1 && px < BR.x0 + 1 && Math.abs(pz - BR.z) < BR.w + 1.2;
    const s = range(lr, 0.45, 1.15);
    dummy.position.set(nearPav || nearBridge ? P.x - 12 + range(lr, -8, 8) : px, P.waterY + 0.025, nearPav || nearBridge ? P.z + range(lr, -8, 8) : pz);
    dummy.rotation.set(0, range(lr, 0, 6.28), 0);
    dummy.scale.set(s, 1, s * range(lr, 0.8, 1.1));
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
    if (i % 3 === 0 && fIdx < flowerCount) {
      dummy.position.y = P.waterY + 0.18;
      dummy.scale.set(0.28, 0.24, 0.28);
      dummy.rotation.set(0, range(lr, 0, 6.28), 0);
      dummy.updateMatrix();
      flowers.setMatrixAt(fIdx, dummy.matrix);
      fIdx++;
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  pads.computeBoundingSphere();
  flowers.instanceMatrix.needsUpdate = true;
  flowers.computeBoundingSphere();
  g.add(pads, flowers);

  return { group: g, pads, flowers };
}

/* ------------------------------------------------------------------ */
/* 城市背景（InstancedMesh）                                           */
/* ------------------------------------------------------------------ */
function unitBoxWithUV(uRep, vRep) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
  }
  uv.needsUpdate = true;
  return geo;
}

function buildCity(config, mats, quality) {
  const C = config.layout.city;
  const rand = mulberry32(31337);
  const entries = [];
  const half = C.cell / 2;
  for (let gx = C.xMin + half; gx <= C.xMax; gx += C.cell) {
    for (let gz = C.zMin + half; gz <= C.zMax; gz += C.cell) {
      const x = gx + range(rand, -half * 0.3, half * 0.3);
      const z = gz + range(rand, -half * 0.3, half * 0.3);
      // 校园核心区留空
      const core = C.campusCore;
      if (x > core.x0 && x < core.x1 && z > core.z0 && z < core.z1) continue;
      // 宁夏路及两侧留空
      if (z > C.roadStrip.z0 - 4 && z < C.roadStrip.z1 + 2) continue;
      // 中轴南延视线通廊
      if (z >= C.southAxisGap.z0 && Math.abs(x) < C.southAxisGap.halfW) continue;
      if (rand() < C.skipProb) continue;
      if (quality.low && rand() > quality.cityFactor) continue;

      let tall = false;
      let h;
      if (z > C.southTowerBoost.z0 && z < C.southTowerBoost.z1 && rand() < 0.42) {
        tall = true;
        h = range(rand, C.southTowerBoost.minH, C.southTowerBoost.maxH);
      } else if (rand() < 0.08 && z > -260) {
        tall = true;
        h = range(rand, 42, 66);
      } else {
        const floors = 3 + Math.floor(rand() * 5);
        h = floors * 3.7 + range(rand, -1.5, 2.0);
      }
      const w = tall ? range(rand, 20, 29) : range(rand, 17, 29);
      const d = tall ? range(rand, 18, 27) : range(rand, 15, 25);
      const style = pick(rand, C.styles);
      const rot = rand() < 0.5 ? 0 : Math.PI / 2;
      const shade = range(rand, 0.86, 1.06);
      entries.push({ x, z, w, d, h, style, rot, tall, shade });
    }
  }

  const group = new THREE.Group();
  group.name = 'city-background';
  const classes = [
    { key: 'normal', tall: false, geo: unitBoxWithUV(2.5, 2.5) },
    { key: 'tall', tall: true, geo: unitBoxWithUV(2.5, 7.5) }
  ];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (const cls of classes) {
    for (const style of C.styles) {
      const list = entries.filter((e) => e.tall === cls.tall && e.style === style);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(cls.geo, mats.facades[style], list.length);
      mesh.name = `city-${style}-${cls.key}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      list.forEach((e, i) => {
        dummy.position.set(e.x, 0, e.z);
        dummy.rotation.set(0, e.rot, 0);
        dummy.scale.set(e.w, e.h, e.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.setRGB(e.shade, e.shade * 0.985, e.shade * 0.96);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  return { group, count: entries.length };
}

/* ================================================================== */
/* 校园周边总装                                                        */
/* ================================================================== */
export function buildCampus({ scene, config, mats, textures, quality }) {
  const group = new THREE.Group();
  group.name = 'campus-surroundings';

  /* ---------- 教学楼 ---------- */
  const tb = buildTeachingBuildings(config, mats, quality, textures.plaques ? textures.plaques.uvs : []);
  addMerged(group, tb.facadeParts.ochre, mats.facades.ochre, { name: 'teaching-ochre' });
  addMerged(group, tb.facadeParts.cream, mats.facades.cream, { name: 'teaching-cream' });
  addMerged(group, tb.facadeParts.gray, mats.facades.gray, { name: 'teaching-gray' });
  addMerged(group, tb.stoneLight, mats.stoneLight, { name: 'teaching-trims' });
  addMerged(group, tb.stoneWarm, mats.stoneWarm, { name: 'teaching-plinths' });
  addMerged(group, tb.roofParts, mats.roofConcrete, { name: 'teaching-roofs' });
  addMerged(group, tb.roofMetal, mats.roofMetal, { name: 'teaching-roof-units' });
  addMerged(group, tb.glassParts, mats.glassDark, { name: 'teaching-entrance-glass', cast: false });
  addMerged(group, tb.redRoofParts, mats.roofRed, { name: 'teaching-red-roofs' });
  addMerged(group, tb.curtainParts, mats.libraryGlass, { name: 'teaching-curtain-glass', cast: false, receive: false });
  addMerged(group, tb.barrelParts, mats.gymRoof, { name: 'gym-barrel-roof' });
  addMerged(group, tb.gymRibParts, mats.metalLight, { name: 'gym-roof-ribs' });
  addMerged(group, tb.hedgeParts, mats.hedge, { name: 'campus-hedges' });
  addMerged(group, tb.metalParts, mats.metalDark, { name: 'teaching-mullions', cast: false });
  addMerged(group, tb.acParts, mats.acUnit, { name: 'teaching-ac-units', cast: true, receive: true });
  addMerged(group, tb.plaqueParts, mats.plaque, { name: 'building-plaques', cast: false, receive: true });

  /* ---------- 钟楼 ---------- */
  const clockTower = buildClockTower(config, mats);
  group.add(clockTower);

  /* ---------- 百卉园水池与亭 ---------- */
  const pond = buildPondGarden(config, mats, quality);
  group.add(pond.group);

  /* ---------- 城市背景 ---------- */
  const city = buildCity(config, mats, quality);
  group.add(city.group);

  scene.add(group);

  // 钟面更新时间（每 5 分钟重绘一次即可）
  let lastClockKey = -1;
  const clockCanvas = textures.clock.userData.canvas;
  function setTime(hours) {
    const key = Math.round(hours * 12);
    if (key === lastClockKey) return;
    lastClockKey = key;
    redrawClockFace(clockCanvas, hours);
    textures.clock.needsUpdate = true;
  }
  setTime(config.environment.defaultTime);

  function setSeason(seasonKey) {
    const winter = seasonKey === 'winter';
    const autumn = seasonKey === 'autumn';
    pond.pads.visible = !winter;
    pond.flowers.visible = !winter;
    if (autumn) {
      mats.lotus.color.set('#8a8a45');
      mats.lotusFlower.color.set('#d9a25a');
    } else if (seasonKey === 'spring') {
      mats.lotus.color.set('#5b9a52');
      mats.lotusFlower.color.set('#f6b6c9');
    } else {
      mats.lotus.color.set('#4e8a4c');
      mats.lotusFlower.color.set('#f6b6c9');
    }
  }

  return { group, clockTower, pond: pond.group, city: city.group, setTime, setSeason };
}

export default buildCampus;
