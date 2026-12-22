import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------ */
/* 数学与随机                                                          */
/* ------------------------------------------------------------------ */

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rand, a, b) {
  return a + (b - a) * rand();
}

export function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}

/* ------------------------------------------------------------------ */
/* 几何辅助                                                            */
/* ------------------------------------------------------------------ */

/**
 * 带世界尺度 UV 的 BoxGeometry：贴图按 tileU / tileV 米重复，合并后仍保持纹理密度一致。
 * BoxGeometry 顶点顺序：+X, -X, +Y, -Y, +Z, -Z，每面 4 个顶点。
 */
export function boxGeo(w, h, d, tileU = 4, tileV = tileU) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h]
  ];
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = dims[f];
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, (uv.getX(idx) * fw) / tileU, (uv.getY(idx) * fh) / tileV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** 水平面 PlaneGeometry（XZ 平面，朝上），UV 按米缩放 */
export function planeGeoXZ(w, d, tile = 4, wSeg = 1, dSeg = 1) {
  const geo = new THREE.PlaneGeometry(w, d, wSeg, dSeg);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  }
  uv.needsUpdate = true;
  return geo;
}

/** 水平圆盘（XZ 平面，朝上），UV 按直径/tile 缩放 */
export function circleGeoXZ(radius, tile = 4, segments = 56) {
  const geo = new THREE.CircleGeometry(radius, segments);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  const k = (radius * 2) / tile;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  }
  uv.needsUpdate = true;
  return geo;
}

/** 水平圆环（XZ 平面，朝上） */
export function ringGeoXZ(inner, outer, tile = 4, segments = 64) {
  const geo = new THREE.RingGeometry(inner, outer, segments);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  const k = (outer * 2) / tile;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  }
  uv.needsUpdate = true;
  return geo;
}

/** 为几何体写入统一顶点色（合并后用于 vertexColors 材质） */
export function colorize(geo, color) {
  const c = new THREE.Color(color);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** 统一为可合并格式：非索引、仅保留 position/normal/uv/可选 color */
export function normalizeGeo(geo, keepColor = false) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g.clearGroups();
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal' || name === 'uv') continue;
    if (keepColor && name === 'color') continue;
    g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

/** 合并若干几何体（同材质静态件） */
export function mergeParts(parts, keepColor = false) {
  const list = parts.filter(Boolean).map((g) => normalizeGeo(g, keepColor));
  if (!list.length) return null;
  const merged = mergeGeometries(list, false);
  if (!merged) throw new Error('mergeParts: 几何体属性不一致，合并失败');
  return merged;
}

/** 平移 / 旋转 / 缩放几何体（原地并返回） */
export function transformGeo(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
  m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, new THREE.Vector3(scale[0], scale[1], scale[2]));
  geo.applyMatrix4(m);
  return geo;
}

/** 在 XZ 平面上放置一个 Box 的快捷方式（中心 x,z，底面 y） */
export function planBox(w, h, d, x, y, z, rotY = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotY) g.rotateY(rotY);
  g.translate(x, y + h / 2, z);
  return g;
}

export function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return geo;
}

/* ------------------------------------------------------------------ */
/* 平面坐标（XZ）Shape 工具                                            */
/* 说明：ExtrudeGeometry 在 XY 平面绘制并沿 +Z 挤出；                       */
/* 经 rotateX(-90°) + rotateY(180°) 后：                                  */
/*   shape.x → -planX, shape.y → planZ, 挤出方向 → +Y。                    */
/* 因此所有平面形状通过 planShapeFromPoints 自动转换。                      */
/* ------------------------------------------------------------------ */

export function extrudeToXZ(shape, height, { bevel = 0, curveSegments = 10 } = {}) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    steps: 1,
    curveSegments,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1
  });
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI);
  if (bevel > 0) geo.translate(0, -bevel, 0);
  return geo;
}

export function planShapeFromPoints(points, holes = []) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(-x, z);
    else shape.lineTo(-x, z);
  });
  shape.closePath();
  for (const hole of holes) {
    const path = new THREE.Path();
    hole.forEach(([x, z], i) => {
      if (i === 0) path.moveTo(-x, z);
      else path.lineTo(-x, z);
    });
    path.closePath();
    shape.holes.push(path);
  }
  return shape;
}

/**
 * 生成圆角矩形轮廓点（平面坐标 XZ，逆时针：下边→右边→上边→左边）。
 * 中心 (cx, cz)，宽 w（X），深 d（Z），圆角半径 r。
 */
export function roundedRectPoints(cx, cz, w, d, r, seg = 8) {
  const hw = w / 2;
  const hd = d / 2;
  const rr = Math.min(r, hw, hd);
  const x0 = cx - hw;
  const x1 = cx + hw;
  const z0 = cz - hd;
  const z1 = cz + hd;
  const pts = [];
  const arc = (ccx, ccz, a0, a1) => {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + ((a1 - a0) * i) / seg;
      pts.push([ccx + Math.cos(a) * rr, ccz + Math.sin(a) * rr]);
    }
  };
  // 下边（+Z）从左到右；右下角：角度 90° → 0°（注意 Z 轴向下，视觉上为逆时针）
  pts.push([x0 + rr, z1]);
  pts.push([x1 - rr, z1]);
  arc(x1 - rr, z1 - rr, Math.PI / 2, 0);
  // 右边（X=x1）从下到上
  pts.push([x1, z0 + rr]);
  arc(x1 - rr, z0 + rr, 0, -Math.PI / 2);
  // 上边（-Z）从右到左
  pts.push([x0 + rr, z0]);
  arc(x0 + rr, z0 + rr, -Math.PI / 2, -Math.PI);
  // 左边（X=x0）从上到下
  pts.push([x0, z1 - rr]);
  arc(x0 + rr, z1 - rr, Math.PI, Math.PI / 2);
  // 去掉相邻重复点
  const out = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4) out.push(p);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) out.pop();
  return out;
}

/** 圆角矩形环（带孔）Shape，中心 (cx,cz) */
export function roundedRectRingShape(cx, cz, w, d, r, band) {
  const outer = roundedRectPoints(cx, cz, w, d, r, 10);
  const inner = roundedRectPoints(cx, cz, w - band * 2, d - band * 2, Math.max(0.4, r - band), 10);
  return planShapeFromPoints(outer, [inner]);
}

/** 圆角矩形面 Shape */
export function roundedRectShape(cx, cz, w, d, r) {
  return planShapeFromPoints(roundedRectPoints(cx, cz, w, d, r, 10));
}

/** 环形扇区多边形（平面 XZ，圆心 cx,cz，半径 rIn/rOut，角度 a0→a1，弧度） */
export function arcSectorPoints(cx, cz, rIn, rOut, a0, a1, seg = 18) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg;
    pts.push([cx + Math.cos(a) * rOut, cz + Math.sin(a) * rOut]);
  }
  for (let i = seg; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / seg;
    pts.push([cx + Math.cos(a) * rIn, cz + Math.sin(a) * rIn]);
  }
  return pts;
}

/** 闭合折线重采样（按弧长），返回带切线/外法线的采样点 */
export function resampleClosedPath(points, spacing, offset = 0) {
  const n = points.length;
  const segLen = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLen.push(l);
    total += l;
  }
  const count = Math.max(4, Math.floor(total / spacing));
  const step = total / count;
  const result = [];
  let seg = 0;
  let acc = 0;
  let dist = ((offset % total) + total) % total;
  for (let k = 0; k < count; k++) {
    while (seg < n - 1 && acc + segLen[seg] < dist) {
      acc += segLen[seg];
      seg++;
    }
    const a = points[seg];
    const b = points[(seg + 1) % n];
    const l = segLen[seg] || 1e-6;
    const t = clamp((dist - acc) / l, 0, 1);
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const tx = (b[0] - a[0]) / l;
    const tz = (b[1] - a[1]) / l;
    result.push({ x, z, tx, tz, nx: -tz, nz: tx });
    dist = (dist + step) % total;
  }
  return result;
}

/** 圆形排列辅助 */
export function polar(cx, cz, r, angle) {
  return [cx + Math.cos(angle) * r, cz + Math.sin(angle) * r];
}

/** 深拷贝几何并沿世界变换合并 */
export function instanceGeo(geo, transforms) {
  return transforms.map((t) => transformGeo(geo.clone(), t));
}

/** 将同材质部件合并为一个 Mesh 并加入父节点 */
export function addMerged(parent, parts, material, { cast = true, receive = true, name = '' } = {}) {
  const merged = mergeParts(parts);
  if (!merged) return null;
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}
