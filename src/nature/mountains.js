import * as THREE from 'three';
import { smoothstep, clamp, lerp } from '../world/utils.js';

/* ------------------------------------------------------------------ */
/* 浮山山体高度函数（北侧 -Z 为背景）                                    */
/* ------------------------------------------------------------------ */
const PEAKS = [
  [-780, 58, 52],
  [-520, 72, 58],
  [-290, 98, 64],
  [-80, 70, 60],
  [140, 106, 68],
  [360, 80, 62],
  [600, 70, 54],
  [830, 58, 46]
];

function mountainHeight(x, z) {
  const zN = -z;
  const t = smoothstep(430, 720, zN);
  if (t <= 0) return 0;
  const back = 1 - 0.3 * smoothstep(860, 1260, zN);
  let peaks = 0;
  for (const [px, ph, pw] of PEAKS) {
    const d = (x - px) / pw;
    peaks += ph * Math.exp(-0.5 * d * d);
  }
  const ridge = 34 + 15 * Math.sin(x * 0.011 + 0.7) + 10 * Math.sin(x * 0.023 - 1.2) + 6 * Math.sin(x * 0.047 + 2.0);
  const cross = 0.76 + 0.24 * Math.sin((zN - 640) * 0.011 + x * 0.004);
  let h = (ridge + peaks) * t * cross * back;
  // 山脊沟壑与岩面起伏
  const ridged = 1.0 - Math.abs(Math.sin(x * 0.032 + zN * 0.019) * Math.cos(x * 0.018 - zN * 0.027));
  h += t * (ridged - 0.55) * 16;
  h += t * 6.5 * Math.sin(x * 0.082 + zN * 0.052) * Math.sin(zN * 0.071 + x * 0.021);
  h += t * 3.4 * Math.sin(x * 0.17 + zN * 0.11);
  return Math.max(0, h);
}

function hashNoise(x, z) {
  return (
    Math.sin(x * 12.9898 + z * 78.233) * 0.5 +
    Math.sin(x * 0.37 + 1.7) * Math.cos(z * 0.41 - 0.6) * 0.5
  );
}

/**
 * 浮山背景：高精度高度场 + 远山剪影。
 */
export function buildMountains({ scene, config, mats }) {
  const group = new THREE.Group();
  group.name = 'fushan-mountains';

  const X0 = -1250;
  const X1 = 1250;
  const Z0 = -1260;
  const Z1 = -430;
  const cols = 132;
  const rows = 40;

  const positions = new Float32Array((cols + 1) * (rows + 1) * 3);
  const colors = new Float32Array((cols + 1) * (rows + 1) * 3);
  const indices = [];

  const cForest = new THREE.Color('#3d553f');
  const cForestDark = new THREE.Color('#2f4637');
  const cMid = new THREE.Color('#485948');
  const cRock = new THREE.Color('#6f6a60');
  const cRockLight = new THREE.Color('#8a8175');
  const tmp = new THREE.Color();

  for (let iz = 0; iz <= rows; iz++) {
    const z = lerp(Z0, Z1, iz / rows);
    for (let ix = 0; ix <= cols; ix++) {
      const x = lerp(X0, X1, ix / cols);
      const h = mountainHeight(x, z);
      const idx = iz * (cols + 1) + ix;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = z;

      // 颜色：低处林木绿，高处花岗岩；带噪声斑块
      const n = hashNoise(x * 0.05, z * 0.05) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.021 + z * 0.017) * 0.5 + 0.5;
      const hn = clamp(h / 136, 0, 1);
      const rockMix = smoothstep(0.42, 0.82, hn + (n - 0.5) * 0.24 + (n2 - 0.5) * 0.12);
      tmp.copy(cForest).lerp(cForestDark, n * 0.55);
      tmp.lerp(cMid, smoothstep(0.18, 0.5, hn) * 0.7);
      tmp.lerp(n > 0.52 ? cRockLight : cRock, rockMix);
      // 高处岩面亮暗变化
      const shade = 0.9 + n * 0.18;
      colors[idx * 3] = tmp.r * shade;
      colors[idx * 3 + 1] = tmp.g * shade;
      colors[idx * 3 + 2] = tmp.b * shade;
    }
  }
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iz * (cols + 1) + ix;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      // 正面朝上（从南侧观察）
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, mats.mountain);
  mesh.name = 'fushan-heightfield';
  mesh.position.y = -0.4;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  group.add(mesh);

  // 远山剪影 1（z = -1500）
  const makeRidge = (zPos, heightBase, heightAmp, seed, material, name) => {
    const n = 90;
    const xMin = -2200;
    const xMax = 2200;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = lerp(xMin, xMax, t);
      const h =
        heightBase +
        heightAmp *
          (0.45 +
            0.28 * Math.sin(x * 0.0034 + seed) +
            0.18 * Math.sin(x * 0.0081 - seed * 1.7) +
            0.1 * Math.sin(x * 0.019 + seed * 0.6));
      pos.push(x, -4, zPos, x, h, zPos);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    const m = new THREE.Mesh(rg, material);
    m.name = name;
    m.frustumCulled = false;
    return m;
  };

  const far1 = makeRidge(-1600, 105, 135, 1.3, mats.mountainFar, 'fushan-far-1');
  group.add(far1);
  const farMat2 = mats.mountainFar.clone();
  farMat2.color = new THREE.Color('#8b96ad');
  const far2 = makeRidge(-2250, 140, 165, 3.7, farMat2, 'fushan-far-2');
  group.add(far2);

  scene.add(group);
  return { group, mesh, far1, far2 };
}

export default buildMountains;
