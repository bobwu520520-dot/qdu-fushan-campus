import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  colorize,
  mergeParts,
  roundedRectPoints,
  resampleClosedPath,
  mulberry32,
  range,
  pick
} from './utils.js';

/* ------------------------------------------------------------------ */
/* 车辆几何：顶点色合并，实例色只染车身                                    */
/* ------------------------------------------------------------------ */
function createCarGeometry() {
  const parts = [];
  const addBox = (w, h, d, color, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    colorize(g, color);
    g.translate(x, y, z);
    parts.push(g);
  };
  const addWheel = (x, z) => {
    const g = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);
    colorize(g, '#0e1013');
    g.rotateZ(Math.PI / 2);
    g.translate(x, 0.34, z);
    parts.push(g);
  };

  // 车身（白色顶点色，供 instanceColor 染色）
  addBox(1.82, 0.6, 4.3, '#ffffff', 0, 0.63, 0);
  addBox(1.74, 0.2, 3.82, '#ffffff', 0, 1.0, -0.04);
  // 座舱玻璃 + 车顶
  addBox(1.58, 0.5, 2.15, '#17232f', 0, 1.26, -0.18);
  addBox(1.5, 0.1, 1.72, '#ffffff', 0, 1.53, -0.2);
  // A/B/C 柱
  for (const sx of [-1, 1]) {
    addBox(0.075, 0.52, 0.13, '#ffffff', sx * 0.77, 1.26, 0.78);
    addBox(0.075, 0.52, 0.13, '#ffffff', sx * 0.77, 1.26, -1.14);
    // 后视镜
    addBox(0.16, 0.1, 0.22, '#ffffff', sx * 0.96, 1.08, 0.62);
  }
  // 前后保险杠
  addBox(1.84, 0.2, 0.26, '#242930', 0, 0.42, 2.16);
  addBox(1.84, 0.2, 0.26, '#242930', 0, 0.42, -2.16);
  // 车轮
  addWheel(-0.86, 1.38);
  addWheel(0.86, 1.38);
  addWheel(-0.86, -1.38);
  addWheel(0.86, -1.38);
  // 灯具
  for (const sx of [-1, 1]) {
    addBox(0.38, 0.14, 0.07, '#fff0c4', sx * 0.56, 0.78, 2.155);
    addBox(0.42, 0.13, 0.07, '#c22a26', sx * 0.55, 0.8, -2.155);
  }
  return mergeParts(parts, true);
}

/* ------------------------------------------------------------------ */
/* 路灯几何：白色五球玉兰灯（实景特征）                                   */
/* ------------------------------------------------------------------ */
const LAMP_GLOBE_OFFSETS = [
  [0, 0, 7.05],
  [0.438, 0.438, 6.55],
  [-0.438, 0.438, 6.55],
  [-0.438, -0.438, 6.55],
  [0.438, -0.438, 6.55]
];

function createLampGeometry() {
  const poleParts = [
    new THREE.CylinderGeometry(0.2, 0.27, 0.45, 12).translate(0, 0.225, 0),
    new THREE.CylinderGeometry(0.085, 0.13, 5.4, 10).translate(0, 3.15, 0),
    new THREE.CylinderGeometry(0.17, 0.17, 0.16, 10).translate(0, 0.66, 0),
    new THREE.CylinderGeometry(0.14, 0.12, 0.22, 10).translate(0, 3.6, 0),
    new THREE.CylinderGeometry(0.11, 0.085, 0.9, 10).translate(0, 6.05, 0),
    new THREE.CylinderGeometry(0.07, 0.11, 0.22, 10).translate(0, 6.62, 0),
    new THREE.SphereGeometry(0.09, 10, 8).translate(0, 7.38, 0)
  ];
  // 4 根斜臂（灯杆 5.5m 处斜向上外伸至半径 0.62m、高 6.3m）
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const p0 = new THREE.Vector3(0, 5.5, 0);
    const p1 = new THREE.Vector3(Math.cos(a) * 0.62, 6.3, Math.sin(a) * 0.62);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const arm = new THREE.CylinderGeometry(0.028, 0.038, len, 8);
    arm.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    arm.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
    poleParts.push(arm);
    // 球托
    poleParts.push(new THREE.CylinderGeometry(0.12, 0.07, 0.1, 10).translate(p1.x, p1.y - 0.02, p1.z));
  }
  const bulbParts = [new THREE.SphereGeometry(0.3, 14, 12).translate(0, 7.05, 0)];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    bulbParts.push(new THREE.SphereGeometry(0.27, 14, 12).translate(Math.cos(a) * 0.62, 6.55, Math.sin(a) * 0.62));
  }
  return { pole: mergeParts(poleParts), bulb: mergeParts(bulbParts) };
}

/* ------------------------------------------------------------------ */
/* 路灯位置                                                            */
/* ------------------------------------------------------------------ */
function computeLampPositions(config) {
  const PL = config.layout.plaza;
  const loop = PL.loopRoad;
  const ring = PL.lampRing;
  const pts = resampleClosedPath(
    roundedRectPoints(0, loop.centerZ, loop.w + ring.offset * 2, loop.d + ring.offset * 2, loop.r + ring.offset, 8),
    ring.step,
    2.2
  );
  const lamps = [];
  for (const p of pts) {
    // 避开入口前广场、图书馆前庭与钟楼
    if (p.z > 110 && Math.abs(p.x) < 30) continue;
    if (p.z < 2) continue;
    if (Math.hypot(p.x - config.layout.clockTower.x, p.z - config.layout.clockTower.z) < 8.5) continue;
    if (Math.abs(p.z - 58) < 6 && Math.abs(Math.abs(p.x) - 72) < 5) continue;
    lamps.push({ x: p.x, z: p.z, baseY: 0.05, yaw: Math.atan2(-p.tz, p.tx) });
  }
  // 入口中轴两侧
  for (const z of [119.5, 131.5, 143.5]) {
    lamps.push({ x: -8.3, z, baseY: 0.06, yaw: 0 });
    lamps.push({ x: 8.3, z, baseY: 0.06, yaw: 0 });
  }
  // 图书馆前中轴步道两侧（坡地草坪内缘坐墙内侧）
  for (const z of [-12.5, -18.5, -24.5, -29.0]) {
    lamps.push({ x: -9.3, z, baseY: 0.07, yaw: 0 });
    lamps.push({ x: 9.3, z, baseY: 0.07, yaw: 0 });
  }
  // 台基前缘
  for (const x of [-54, -40, -27, 27, 40, 54]) {
    lamps.push({ x, z: -43.2, baseY: 4.04, yaw: 0 });
  }
  return lamps;
}

/* ================================================================== */
/* 道具总装：路灯 / 停放的车辆 / 国旗                                    */
/* ================================================================== */
export function buildProps({ scene, config, mats, quality }) {
  const group = new THREE.Group();
  group.name = 'props';
  const rand = mulberry32(20260118);

  /* ---------- 1. 路灯 ---------- */
  const lamps = computeLampPositions(config);
  const lampGeo = createLampGeometry();

  const poles = new THREE.InstancedMesh(lampGeo.pole, mats.lampPole, lamps.length);
  poles.name = 'lamp-poles';
  poles.castShadow = true;
  poles.receiveShadow = true;

  const bulbs = new THREE.InstancedMesh(lampGeo.bulb, mats.lampBulb, lamps.length);
  bulbs.name = 'lamp-bulbs';
  bulbs.castShadow = false;
  bulbs.receiveShadow = false;

  const poolGeo = new THREE.PlaneGeometry(9.5, 9.5);
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, mats.lampPool, lamps.length);
  pools.name = 'lamp-pools';
  pools.castShadow = false;
  pools.receiveShadow = false;
  pools.renderOrder = 1;

  const haloCount = LAMP_GLOBE_OFFSETS.length;
  const haloPositions = new Float32Array(lamps.length * haloCount * 3);
  const dummy = new THREE.Object3D();
  lamps.forEach((l, i) => {
    dummy.position.set(l.x, l.baseY, l.z);
    dummy.rotation.set(0, l.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    bulbs.setMatrixAt(i, dummy.matrix);

    // 地面光晕
    dummy.position.set(l.x, l.baseY + 0.03, l.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pools.setMatrixAt(i, dummy.matrix);

    // 光晕粒子位置（五球灯头，随灯杆朝向旋转）
    const cosY = Math.cos(l.yaw);
    const sinY = Math.sin(l.yaw);
    for (let k = 0; k < haloCount; k++) {
      const o = LAMP_GLOBE_OFFSETS[k];
      const idx = (i * haloCount + k) * 3;
      haloPositions[idx] = l.x + o[0] * cosY + o[1] * sinY;
      haloPositions[idx + 1] = l.baseY + o[2];
      haloPositions[idx + 2] = l.z - o[0] * sinY + o[1] * cosY;
    }
  });
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  pools.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  pools.computeBoundingSphere();
  group.add(poles, bulbs, pools);

  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
  const halos = new THREE.Points(haloGeo, mats.lampHalo);
  halos.name = 'lamp-halos';
  halos.frustumCulled = false;
  halos.renderOrder = 6;
  group.add(halos);

  /* ---------- 2. 车辆（InstancedMesh） ---------- */
  const carGeo = createCarGeometry();
  const carSlots = [];
  const PL = config.layout.plaza;
  const loop = PL.loopRoad;
  const clock = config.layout.clockTower;
  const fill = config.props.carFill;
  const lowK = quality.low ? fill.lowFactor : 1;

  // 2.1 环路外侧停车带（垂直式停车）
  const bays = resampleClosedPath(roundedRectPoints(0, loop.centerZ, loop.w, loop.d, loop.r, 10), loop.bayStep, 0.9);
  for (const p of bays) {
    if (p.z > 111 && Math.abs(p.x) < 30) continue;
    if (p.z < 2) continue;
    if (Math.abs(p.z - 58) < 5.5 && Math.abs(Math.abs(p.x) - 72) < 5.5) continue;
    const cx = p.x + p.nx * loop.bayOffset;
    const cz = p.z + p.nz * loop.bayOffset;
    if (Math.hypot(cx - clock.x, cz - clock.z) < 8) continue;
    if (rand() > fill.ring * lowK) continue;
    const yaw = Math.atan2(p.nx, p.nz) + (rand() < 0.5 ? Math.PI : 0);
    carSlots.push({ x: cx, y: 0.06, z: cz, yaw });
  }

  // 2.2 图书馆前庭停车位（台基前单排，位于坡地草坪外侧）
  for (const side of [-1, 1]) {
    for (let bx = 42.4; bx <= 56.8; bx += 2.9) {
      if (rand() > fill.forecourt * lowK) continue;
      carSlots.push({
        x: side * (bx + 1.45),
        y: 0.06,
        z: -35.5 + 2.6,
        yaw: (rand() < 0.5 ? 0 : Math.PI) + range(rand, -0.025, 0.025)
      });
    }
  }

  // 2.3 东翼前停车带
  for (let bx = 72; bx <= 105.4; bx += 2.9) {
    if (rand() > fill.east * lowK) continue;
    carSlots.push({ x: bx + 1.45, y: 0.06, z: -103.65, yaw: (rand() < 0.5 ? 0 : Math.PI) + range(rand, -0.02, 0.02) });
  }

  const cars = new THREE.InstancedMesh(carGeo, mats.carPaint, carSlots.length);
  cars.name = 'parked-cars';
  cars.castShadow = true;
  cars.receiveShadow = true;
  const cTmp = new THREE.Color();
  carSlots.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, c.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cars.setMatrixAt(i, dummy.matrix);
    cTmp.set(pick(rand, config.props.carColors));
    cars.setColorAt(i, cTmp);
  });
  cars.instanceMatrix.needsUpdate = true;
  if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
  cars.computeBoundingSphere();
  group.add(cars);

  /* ---------- 3. 国旗与旗杆 ---------- */
  const poleMetal = [];
  const poleGold = [];
  const poleStone = [];
  const flagMeshes = [];
  for (const F of config.props.flags) {
    // 基座
    poleStone.push(
      new THREE.CylinderGeometry(F.main ? 0.62 : 0.45, F.main ? 0.75 : 0.55, 0.42, 16).translate(F.x, F.baseY + 0.21, F.z)
    );
    // 旗杆
    poleMetal.push(
      new THREE.CylinderGeometry(0.065, 0.115, F.poleH, 12).translate(F.x, F.baseY + F.poleH / 2, F.z)
    );
    // 杆顶金球
    poleGold.push(new THREE.SphereGeometry(F.main ? 0.18 : 0.14, 12, 10).translate(F.x, F.baseY + F.poleH + 0.12, F.z));
    poleMetal.push(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6).translate(F.x, F.baseY + F.poleH + 0.02, F.z));

    // 旗面：左缘锚定在旗杆上，顶点着色器做飘动
    const fg = new THREE.PlaneGeometry(F.w, F.h, 20, 10);
    fg.translate(F.w / 2, 0, 0);
    const fm = new THREE.Mesh(fg, mats.flag);
    fm.position.set(F.x + 0.1, F.baseY + F.poleH - F.h / 2 - 0.38, F.z);
    fm.name = 'flag';
    fm.castShadow = false;
    fm.receiveShadow = false;
    group.add(fm);
    flagMeshes.push(fm);
  }
  addMerged(group, poleMetal, mats.flagPole, { name: 'flag-poles', cast: true, receive: false });
  addMerged(group, poleGold, mats.gold, { name: 'flag-finials', cast: false, receive: false });
  addMerged(group, poleStone, mats.stoneWarm, { name: 'flag-bases', cast: true, receive: true });

  scene.add(group);

  function update(dt, elapsed, state) {
    mats.flag.uniforms.uTime.value = elapsed;
    mats.flag.uniforms.uWind.value = 0.85 + 0.25 * Math.sin(elapsed * 0.37);
  }

  return { group, lamps, cars, update, carCount: carSlots.length };
}

export default buildProps;
