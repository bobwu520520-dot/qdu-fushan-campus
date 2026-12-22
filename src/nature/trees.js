import * as THREE from 'three';
import { mulberry32, range, pick, mergeParts } from '../world/utils.js';

/* ------------------------------------------------------------------ */
/* 空间辅助                                                            */
/* ------------------------------------------------------------------ */
function insideRoundedRect(x, z, cx, cz, w, d, r, margin = 0) {
  const hw = w / 2 + margin;
  const hd = d / 2 + margin;
  const rr = r + margin;
  const qx = Math.abs(x - cx) - (hw - rr);
  const qz = Math.abs(z - cz) - (hd - rr);
  if (qx > rr || qz > rr) return false;
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  return ox * ox + oz * oz <= rr * rr;
}

/* ------------------------------------------------------------------ */
/* 针叶树（松 / 雪松）几何：五层伞状圆锥                                    */
/* ------------------------------------------------------------------ */
function createConiferGeometry() {
  const tiers = [
    { r: 0.34, h: 0.44, y: 0.36 },
    { r: 0.285, h: 0.4, y: 0.55 },
    { r: 0.225, h: 0.36, y: 0.72 },
    { r: 0.155, h: 0.32, y: 0.87 },
    { r: 0.085, h: 0.26, y: 0.985 }
  ];
  const parts = tiers.map((t) => new THREE.ConeGeometry(t.r, t.h, 9, 1).translate(0, t.y, 0));
  const geo = mergeParts(parts);
  geo.computeBoundingBox();
  const top = geo.boundingBox.max.y;
  geo.scale(1, 1 / top, 1);
  return geo;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ================================================================== */
/* 树木与灌木                                                          */
/* ================================================================== */
export function buildTrees({ scene, config, mats, quality }) {
  const group = new THREE.Group();
  group.name = 'vegetation';
  const V = config.vegetation;
  const L = config.layout;
  const lowFactor = quality.low ? config.render.quality.lowTreeFactor : 1;

  /* ---------- 1. 避让区 ---------- */
  const rects = [];
  const addRect = (x0, z0, x1, z1) => {
    if (x1 > x0 && z1 > z0) rects.push({ x0, z0, x1, z1 });
  };
  const addCenter = (x, z, w, d, m) => addRect(x - w / 2 - m, z - d / 2 - m, x + w / 2 + m, z + d / 2 + m);

  for (const b of L.buildings) addCenter(b.x, b.z, b.w, b.d, 4.2);
  const T = L.library.terrace;
  addCenter((T.x0 + T.x1) / 2, (T.z0 + T.z1) / 2, T.x1 - T.x0, T.z1 - T.z0, 4.5);
  addRect(-47, -126, 47, -90); // 双子楼
  addRect(50, -98, 106, -60); // 东翼
  addRect(-106, -98, -50, -60); // 西翼
  addCenter(L.clockTower.x, L.clockTower.z, 13, 13, 0); // 钟楼广场
  addCenter(L.pond.pavilion.x, L.pond.pavilion.z, 13, 13, 0); // 亭
  // 校门与入口
  addRect(-21, 112, 21, 156);
  for (const side of [-1, 1]) {
    addCenter(side * L.gate.gatehouse.x, L.gate.gatehouse.z, L.gate.gatehouse.w, L.gate.gatehouse.d, 3.2);
    addRect(side > 0 ? 18 : -68, 146.4, side > 0 ? 68 : -18, 151.6);
    addRect(side > 0 ? 7.0 : -20.4, 113, side > 0 ? 20.4 : -7.0, 156);
  }
  for (const r of L.roads) {
    // 校园道路：避让范围覆盖 路缘石 + 人行道 + 草坡路肩；城市道路保持原有较窄避让（保留行道树列）
    const m = r.style === 'campus' ? 4.9 : 2.2;
    addRect(r.x0 - m, r.z0 - m, r.x1 + m, r.z1 + m);
  }

  const loop = L.plaza.loopRoad;
  const loopW = loop.w + 2 * (loop.parkingOffset + loop.parkingWidth / 2);
  const loopD = loop.d + 2 * (loop.parkingOffset + loop.parkingWidth / 2);
  const loopR = loop.r + loop.parkingOffset + loop.parkingWidth / 2;
  const pond = L.pond;

  function isBlocked(x, z, type, allowWillowBank = false) {
    // 环路 + 外侧停车带
    if (insideRoundedRect(x, z, 0, loop.centerZ, loopW, loopD, loopR, 2.6)) return true;
    // 建筑与道路矩形
    for (const r of rects) {
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true;
    }
    // 水池
    const e = ((x - pond.x) / (pond.rx + 2.2)) ** 2 + ((z - pond.z) / (pond.rz + 2.2)) ** 2;
    // 草坡土丘（避免树木长在坡顶或半坡）
    for (const b of L.berms || []) {
      const d = ((x - b.cx) / (b.rx + 1.6)) ** 2 + ((z - b.cz) / (b.rz + 1.6)) ** 2;
      if (d < 1) return true;
    }
    if (type === 'willow') {
      if (allowWillowBank) {
        return !(e > 1.06 && e < 1.62);
      }
      if (e < 1.15) return true;
    } else if (e < 1.0) {
      return true;
    }
    return false;
  }

  /* ---------- 2. 生成树木记录 ---------- */
  const trees = [];
  const heights = V.treeTargetHeight;

  function tooClose(x, z, minDist) {
    const m2 = minDist * minDist;
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const dx = t.x - x;
      const dz = t.z - z;
      if (dx * dx + dz * dz < m2) return true;
    }
    return false;
  }

  // 2.1 随机林带
  for (const zone of V.zones) {
    const rand = mulberry32(zone.seed);
    const target = Math.max(1, Math.round(zone.count * lowFactor));
    let placed = 0;
    let attempts = 0;
    const maxAttempts = target * 70;
    while (placed < target && attempts < maxAttempts) {
      attempts++;
      const x = range(rand, zone.x0, zone.x1);
      const z = range(rand, zone.z0, zone.z1);
      let type = pick(rand, zone.types);
      if (type === 'willow' && zone.id !== 'baibaiGarden') type = 'broadleaf';
      if (isBlocked(x, z, type, zone.id === 'baibaiGarden')) continue;
      if (tooClose(x, z, 2.7)) continue;
      const [h0, h1] = heights[type];
      trees.push({ x, z, type, H: range(rand, h0, h1), seed: Math.floor(rand() * 1e9) });
      placed++;
    }
  }

  // 2.2 行道树
  for (const row of V.rows) {
    const rand = mulberry32(hashString(row.id));
    const [h0, h1] = heights[row.type];
    const hs = row.heightScale || 1;
    for (let v = row.from; v <= row.to + 1e-6; v += row.step) {
      if (row.skip.some(([a, b]) => v > a && v < b)) continue;
      const p = v + range(rand, -row.jitter, row.jitter);
      let x;
      let z;
      if (row.axis === 'x') {
        x = p;
        z = row.fixed + range(rand, -row.jitter, row.jitter);
      } else {
        x = row.fixed + range(rand, -row.jitter, row.jitter);
        z = p;
      }
      if (isBlocked(x, z, row.type, false)) continue;
      if (tooClose(x, z, 3.4)) continue;
      trees.push({ x, z, type: row.type, H: range(rand, h0, h1) * hs, seed: Math.floor(rand() * 1e9) });
    }
  }

  // 2.3 指定特写树（图书馆前雪松、百卉园垂柳）
  for (const sp of V.specials) {
    const [h0, h1] = heights[sp.type];
    trees.push({ x: sp.x, z: sp.z, type: sp.type, H: (h0 + h1) * 0.5 * (sp.scale || 1), seed: Math.floor((sp.x * 131 + sp.z * 71) ** 2) % 100000 });
  }

  /* ---------- 3. 生成树干 / 树冠 / 针叶树实例元数据 ---------- */
  const trunkMeta = [];
  const blobs = [];
  const conifers = [];

  const paletteKey = {
    broadleaf: 'foliage',
    cherry: 'cherry',
    ginkgo: 'ginkgo',
    willow: 'willow',
    pine: 'conifer',
    cedar: 'conifer'
  };

  for (const t of trees) {
    const rand = mulberry32(t.seed);
    const isConifer = t.type === 'pine' || t.type === 'cedar';
    const trunkH = isConifer ? t.H * 0.17 : t.H * 0.42;
    const trunkR = isConifer ? 0.26 + t.H * 0.012 : 0.19 + t.H * 0.022;
    trunkMeta.push({ x: t.x, z: t.z, trunkH, trunkR, rotY: range(rand, 0, 6.28) });

    if (isConifer) {
      conifers.push({
        x: t.x,
        z: t.z,
        H: t.H,
        spread: t.type === 'cedar' ? 0.54 : 0.68,
        species: t.type,
        rotY: range(rand, 0, 6.28),
        pick: Math.floor(rand() * 8),
        shade: range(rand, 0.86, 1.08)
      });
      continue;
    }

    const H = t.H;
    const yaw = range(rand, 0, 6.28);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const addBlob = (ox, oy, oz, r, flat = 0.86) => {
      const rx = ox * cy - oz * sy;
      const rz = ox * sy + oz * cy;
      blobs.push({
        x: t.x + rx,
        y: oy,
        z: t.z + rz,
        sx: r,
        sy: r * flat,
        sz: r * range(rand, 0.92, 1.06),
        rotY: range(rand, 0, 6.28),
        palette: paletteKey[t.type],
        pick: Math.floor(rand() * 10),
        shade: range(rand, 0.86, 1.09)
      });
    };

    if (t.type === 'ginkgo') {
      const R = H * 0.2;
      addBlob(0, H * 0.62, 0, R * 1.06, 1.0);
      addBlob(R * 0.12, H * 0.75, R * 0.05, R * 1.0, 1.06);
      addBlob(-R * 0.1, H * 0.87, -R * 0.05, R * 0.84, 1.1);
      addBlob(0, H * 0.955, 0, R * 0.6, 1.15);
    } else if (t.type === 'cherry') {
      const R = H * 0.33;
      addBlob(0, H * 0.73, 0, R, 0.78);
      addBlob(R * 0.62, H * 0.67, R * 0.12, R * 0.7, 0.78);
      addBlob(-R * 0.58, H * 0.68, -R * 0.15, R * 0.7, 0.78);
      addBlob(R * 0.05, H * 0.89, -R * 0.05, R * 0.58, 0.8);
    } else if (t.type === 'willow') {
      const R = H * 0.26;
      addBlob(0, H * 0.84, 0, R, 0.82);
      addBlob(R * 0.58, H * 0.68, R * 0.2, R * 0.58, 1.22);
      addBlob(-R * 0.55, H * 0.67, -R * 0.25, R * 0.56, 1.24);
      addBlob(R * 0.1, H * 0.66, -R * 0.6, R * 0.52, 1.2);
      addBlob(-R * 0.1, H * 0.68, R * 0.58, R * 0.5, 1.18);
    } else {
      const R = H * 0.255;
      addBlob(0, H * 0.76, 0, R, 0.88);
      addBlob(R * 0.58, H * 0.67, R * 0.18, R * 0.72, 0.86);
      addBlob(-R * 0.52, H * 0.69, -R * 0.3, R * 0.7, 0.86);
      addBlob(R * 0.05, H * 0.9, -R * 0.12, R * 0.62, 0.84);
    }
  }

  /* ---------- 4. 灌木 ---------- */
  const bushes = [];
  for (const zone of V.bushZones) {
    const rand = mulberry32(zone.seed);
    const target = Math.max(2, Math.round(zone.count * lowFactor));
    let placed = 0;
    let attempts = 0;
    while (placed < target && attempts < target * 40) {
      attempts++;
      const x = range(rand, zone.x0, zone.x1);
      const z = range(rand, zone.z0, zone.z1);
      if (isBlocked(x, z, 'bush', false)) continue;
      let ok = true;
      for (const b of bushes) {
        if ((b.x - x) ** 2 + (b.z - z) ** 2 < 1.6) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const r = range(rand, 0.55, 1.35);
      bushes.push({
        x,
        z,
        y: r * 0.52,
        sx: r,
        sy: r * range(rand, 0.62, 0.8),
        sz: r * range(rand, 0.85, 1.15),
        rotY: range(rand, 0, 6.28),
        pick: Math.floor(rand() * 10),
        shade: range(rand, 0.7, 0.98)
      });
      placed++;
    }
  }

  /* ---------- 5. 实例化网格 ---------- */
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // 5.1 树干
  const trunkGeo = new THREE.CylinderGeometry(0.72, 1, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.trunk, trunkMeta.length);
  trunks.name = 'tree-trunks';
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  trunkMeta.forEach((t, i) => {
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.trunkR, t.trunkH, t.trunkR);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  group.add(trunks);

  // 5.2 阔叶树冠（十二面体 36 面，兼顾低多边形质感与性能）
  const canopyGeo = new THREE.DodecahedronGeometry(1, 0);
  const canopies = new THREE.InstancedMesh(canopyGeo, mats.canopy, blobs.length);
  canopies.name = 'tree-canopies';
  canopies.castShadow = true;
  canopies.receiveShadow = true;
  group.add(canopies);

  // 5.3 针叶树
  const coniferGeo = createConiferGeometry();
  const coniferMesh = new THREE.InstancedMesh(coniferGeo, mats.conifer, Math.max(1, conifers.length));
  coniferMesh.name = 'conifer-trees';
  coniferMesh.castShadow = true;
  coniferMesh.receiveShadow = true;
  coniferMesh.count = conifers.length;
  conifers.forEach((c, i) => {
    dummy.position.set(c.x, 0, c.z);
    dummy.rotation.set(0, c.rotY, 0);
    dummy.scale.set(c.H * c.spread, c.H, c.H * c.spread);
    dummy.updateMatrix();
    coniferMesh.setMatrixAt(i, dummy.matrix);
  });
  coniferMesh.instanceMatrix.needsUpdate = true;
  coniferMesh.computeBoundingSphere();
  group.add(coniferMesh);

  // 5.4 灌木
  const bushGeo = new THREE.IcosahedronGeometry(1, 1);
  const bushMesh = new THREE.InstancedMesh(bushGeo, mats.bush, Math.max(1, bushes.length));
  bushMesh.name = 'bushes';
  bushMesh.castShadow = false;
  bushMesh.receiveShadow = true;
  bushMesh.count = bushes.length;
  bushes.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(i, dummy.matrix);
  });
  bushMesh.instanceMatrix.needsUpdate = true;
  bushMesh.computeBoundingSphere();
  group.add(bushMesh);

  /* ---------- 6. 季节配色 / 冬季稀疏化 ---------- */
  function applySeason(seasonKey) {
    const s = config.environment.seasons[seasonKey];
    if (!s) return;
    const pal = {
      foliage: s.foliage,
      cherry: s.cherry,
      ginkgo: s.ginkgo,
      willow: s.willow,
      conifer: s.conifer
    };
    const winter = seasonKey === 'winter';

    blobs.forEach((b, i) => {
      const p = pal[b.palette] || s.foliage;
      let k = 1;
      if (winter) {
        k = b.palette === 'cherry' ? 0.7 : b.palette === 'willow' ? 0.8 : 0.74;
      }
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.sx * k, b.sy * k, b.sz * k);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
      tmpColor.set(p[b.pick % p.length]).multiplyScalar(b.shade);
      canopies.setColorAt(i, tmpColor);
    });
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;

    conifers.forEach((c, i) => {
      tmpColor.set(s.conifer[c.pick % s.conifer.length]).multiplyScalar(c.shade);
      coniferMesh.setColorAt(i, tmpColor);
    });
    if (coniferMesh.instanceColor) coniferMesh.instanceColor.needsUpdate = true;

    bushes.forEach((b, i) => {
      tmpColor.set(s.foliage[b.pick % s.foliage.length]).multiplyScalar(b.shade);
      bushMesh.setColorAt(i, tmpColor);
    });
    if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  }

  applySeason(config.environment.defaultSeason);

  scene.add(group);
  return {
    group,
    applySeason,
    stats: { trees: trees.length, blobs: blobs.length, conifers: conifers.length, bushes: bushes.length }
  };
}

export default buildTrees;
