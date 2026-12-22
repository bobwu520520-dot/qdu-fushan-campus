import * as THREE from 'three';
import { mulberry32, range } from '../world/utils.js';

/**
 * 季节粒子：春樱瓣 / 夏飞絮 / 秋银杏叶 / 冬雪。
 * 每个季节一套 Points，仅激活当前季节，CPU 更新位置。
 */
export function buildParticles({ scene, config, mats, quality }) {
  const group = new THREE.Group();
  group.name = 'season-particles';
  const lowK = quality.low ? config.render.quality.lowParticleFactor : 1;

  const AREA = { x0: -130, x1: 130, z0: -95, z1: 150, y0: 0.2, y1: 58 };
  const systems = {};

  for (const key of Object.keys(config.environment.seasons)) {
    const season = config.environment.seasons[key];
    const type = season.particles;
    const count = Math.max(24, Math.round(season.particleCount * lowK));
    const rand = mulberry32(1000 + key.length * 37 + count);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const meta = [];
    const c = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const x = range(rand, AREA.x0, AREA.x1);
      const y = range(rand, AREA.y0, AREA.y1);
      const z = range(rand, AREA.z0, AREA.z1);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      c.set(season.particleColors[i % season.particleColors.length]).multiplyScalar(range(rand, 0.85, 1.08));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      meta.push({
        fall: season.particleFall * range(rand, 0.65, 1.35),
        phase: range(rand, 0, Math.PI * 2),
        freq: range(rand, 0.55, 1.4),
        driftX: range(rand, 0.3, 1.0),
        driftZ: range(rand, -0.6, 0.6),
        swirl: range(rand, 0.4, 1.3)
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const mat = mats.particles[type].clone();
    mat.map = mats.particles[type].map;
    mat.size = season.particleSize * (type === 'pollen' ? 1.0 : quality.low ? 1.15 : 1.0);
    mat.opacity = type === 'pollen' ? 0.55 : 0.92;
    mat.needsUpdate = true;

    const points = new THREE.Points(geo, mat);
    points.name = `particles-${key}`;
    points.frustumCulled = false;
    points.visible = false;
    points.renderOrder = 8;
    group.add(points);
    systems[key] = { points, geo, mat, pos, meta, count, season, type };
  }

  scene.add(group);

  let activeKey = config.environment.defaultSeason;
  let enabled = true;

  function refreshVisibility() {
    for (const key of Object.keys(systems)) {
      systems[key].points.visible = enabled && key === activeKey;
    }
  }

  function setSeason(key) {
    if (!systems[key]) return;
    activeKey = key;
    refreshVisibility();
  }

  function setEnabled(v) {
    enabled = !!v;
    refreshVisibility();
  }

  function update(dt, elapsed) {
    if (!enabled) return;
    const sys = systems[activeKey];
    if (!sys) return;
    const { pos, meta, count, type, geo, season } = sys;
    const wind = type === 'snow' ? 0.5 : type === 'pollen' ? 0.35 : 1.15;
    for (let i = 0; i < count; i++) {
      const m = meta[i];
      const idx = i * 3;
      let x = pos[idx];
      let y = pos[idx + 1];
      let z = pos[idx + 2];

      y -= m.fall * dt;
      if (type === 'pollen') {
        x += Math.sin(elapsed * 0.5 * m.freq + m.phase) * m.driftX * wind * dt;
        y += Math.cos(elapsed * 0.7 * m.freq + m.phase) * 0.12 * dt;
        z += Math.cos(elapsed * 0.4 * m.freq + m.phase * 1.3) * m.driftZ * wind * dt;
      } else if (type === 'snow') {
        x += (Math.sin(elapsed * 0.6 * m.freq + m.phase) * m.swirl * 0.8 + 0.25) * wind * dt;
        z += Math.cos(elapsed * 0.5 * m.freq + m.phase * 1.1) * m.driftZ * wind * dt;
      } else {
        // 花瓣 / 落叶：左右飘摆并带有下落翻转感
        const sway = Math.sin(elapsed * m.freq * 1.6 + m.phase);
        x += (sway * m.swirl * 1.25 + 0.35) * wind * dt;
        z += Math.cos(elapsed * m.freq * 1.1 + m.phase * 0.7) * m.driftZ * wind * dt;
        y += Math.sin(elapsed * 3.0 * m.freq + m.phase) * 0.12 * dt;
      }

      if (y < AREA.y0) {
        y = AREA.y1 - (0.2 + Math.random() * 6);
        x = AREA.x0 + Math.random() * (AREA.x1 - AREA.x0);
        z = AREA.z0 + Math.random() * (AREA.z1 - AREA.z0);
      }
      if (x > AREA.x1) x = AREA.x0;
      if (x < AREA.x0) x = AREA.x1;
      if (z > AREA.z1) z = AREA.z0;
      if (z < AREA.z0) z = AREA.z1;

      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;
    sys.mat.size = season.particleSize * (type === 'pollen' ? 1.0 : quality.low ? 1.15 : 1.0);
  }

  setSeason(activeKey);

  return { group, setSeason, setEnabled, update, systems };
}

export default buildParticles;
