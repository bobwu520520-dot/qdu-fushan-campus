import './style.css';
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createTextures } from './world/textures.js';
import { createMaterials } from './world/materials.js';
import { buildWorld } from './world/index.js';
import { buildNature } from './nature/index.js';
import { EnvironmentSystem } from './systems/environment.js';
import { detectQuality, PerformanceSystem } from './systems/performance.js';
import { CameraRig } from './controls/camera.js';
import { UIManager } from './ui/index.js';

function showFatal(message) {
  const loader = document.getElementById('loader');
  if (!loader) return;
  const tip = loader.querySelector('.loader-tip');
  const bar = loader.querySelector('.loader-bar');
  if (bar) bar.style.display = 'none';
  if (tip) tip.style.display = 'none';
  const box = document.createElement('div');
  box.className = 'loader-error';
  box.textContent = message;
  loader.querySelector('.loader-inner').appendChild(box);
}

function init() {
  const canvas = document.getElementById('scene');
  const quality = detectQuality(CONFIG);

  /* ---------- 渲染器（WebGLRenderer，非 WebGPU） ---------- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    showFatal('无法创建 WebGL 渲染上下文。请确认浏览器已开启硬件加速，或更换支持 WebGL 2 的浏览器后重试。');
    throw err;
  }

  renderer.setClearColor(0x0b1220, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.render.toneMappingExposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // 场景静态：仅在太阳方向或阴影视锥焦点变化时重绘阴影贴图
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFatal('WebGL 上下文已丢失，请刷新页面重新加载场景。');
  });

  /* ---------- 场景与相机 ---------- */
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    CONFIG.camera.near,
    CONFIG.camera.far
  );

  /* ---------- 贴图 / 材质 / 世界 / 自然 ---------- */
  const textures = createTextures(renderer, CONFIG, quality);
  const mats = createMaterials(CONFIG, textures);
  const world = buildWorld({ scene, config: CONFIG, mats, textures, quality });
  const nature = buildNature({ scene, config: CONFIG, mats, quality });

  /* ---------- 环境系统 ---------- */
  const env = new EnvironmentSystem({ scene, renderer, config: CONFIG, mats });

  /* ---------- 运行状态 ---------- */
  let time = CONFIG.environment.defaultTime;
  let season = CONFIG.environment.defaultSeason;
  let autoCycle = false;
  let jetsOn = true;
  let particlesOn = true;
  let shadowsOn = true;
  let labelsOn = false;
  let forceShadowUpdate = true;

  env.applySeason(season, world, nature);
  world.setLabelsVisible(labelsOn);

  /* ---------- 镜头 ---------- */
  let ui = null;
  const rig = new CameraRig({
    camera,
    domElement: canvas,
    config: CONFIG,
    onInteract: () => {
      if (ui) ui.setActivePreset(null);
    },
    onAutoRotateChange: (v) => {
      if (ui) ui.syncAutoRotate(v);
    },
    onToggleUI: () => {
      if (ui) ui.toggleHud();
    },
    onPresetChange: (name) => {
      if (ui) ui.setActivePreset(name);
    }
  });

  /* ---------- 性能管理 ---------- */
  let perf = null;
  const perfSystem = new PerformanceSystem({
    renderer,
    camera,
    config: CONFIG,
    quality,
    onStats: (stats) => {
      if (ui) ui.setStats(stats);
    }
  });
  perf = perfSystem;

  /* ---------- 界面 ---------- */
  ui = new UIManager({
    config: CONFIG,
    quality,
    callbacks: {
      onTimeChange: (v) => {
        time = Math.max(0, Math.min(24, Number(v)));
        ui.syncTime(time);
      },
      onSeasonChange: (key) => {
        if (!CONFIG.environment.seasons[key]) return;
        season = key;
        env.applySeason(season, world, nature);
        forceShadowUpdate = true;
        ui.syncSeason(season, time);
      },
      onPreset: (key) => {
        rig.setPreset(key);
        ui.setActivePreset(key);
      },
      onAutoRotate: (v) => {
        rig.setAutoRotate(v);
      },
      onAutoCycle: (v) => {
        autoCycle = !!v;
      },
      onJets: (v) => {
        jetsOn = !!v;
      },
      onParticles: (v) => {
        particlesOn = !!v;
        nature.particles.setEnabled(particlesOn);
      },
      onShadows: (v) => {
        shadowsOn = !!v;
        env.sun.castShadow = shadowsOn;
        forceShadowUpdate = true;
      },
      onLabels: (v) => {
        labelsOn = !!v;
        world.setLabelsVisible(labelsOn);
      },
      onReset: () => {
        rig.setPreset(CONFIG.camera.startPreset);
        ui.setActivePreset(CONFIG.camera.startPreset);
      }
    }
  });
  ui.setActivePreset(CONFIG.camera.startPreset);
  ui.syncTime(time);
  ui.syncSeason(season, time);

  // 同步初始化状态（避免 GUI 初始值与内部状态不一致）
  if (ui.guiState) {
    ui.guiState.particles = particlesOn;
    ui.guiState.shadows = shadowsOn;
    ui.guiState.labels = labelsOn;
    ui.guiState.jets = jetsOn;
  }

  /* ---------- 主循环 ---------- */
  const focus = new THREE.Vector3();
  const lastShadowFocus = new THREE.Vector3(1e9, 0, 1e9);
  const lastShadowSun = new THREE.Vector3(0, 0, 0);
  let lastShadowCast = true;
  let lastRenderTime = performance.now();
  const camDir = new THREE.Vector3();
  let elapsed = 0;
  let started = false;
  const loader = document.getElementById('loader');
  if (loader) {
    const tip = loader.querySelector('.loader-tip');
    if (tip) tip.textContent = CONFIG.meta.loaderTip;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!perfSystem.shouldRender(now)) return;

    const rawDt = (now - lastRenderTime) / 1000;
    lastRenderTime = now;
    const realDt = Math.max(rawDt, 0.0005);
    const dt = Math.min(Math.max(rawDt, 0.001), 0.08);
    elapsed += dt;

    // 自动昼夜流转
    if (autoCycle) {
      time = (time + dt * CONFIG.environment.autoCycleSpeed) % 24;
      ui.syncTime(time);
    }

    // 镜头
    rig.update(dt);
    rig.getFocus(focus);

    // 环境（天空 / 光照 / 雾 / 发光）
    const state = env.update(time, focus, elapsed, camera, dt);
    state.jetsOn = jetsOn;
    state.season = season;
    state.shadowsOn = shadowsOn;

    // 动态世界与自然
    world.update(dt, elapsed, state);
    nature.update(dt, elapsed, state);

    // 阴影贴图按需更新：太阳方向 / 阴影焦点 / 阴影开关变化时
    const shadowDirty =
      forceShadowUpdate ||
      lastShadowCast !== shadowsOn ||
      state.sunDir.angleTo(lastShadowSun) > 0.0006 ||
      focus.distanceToSquared(lastShadowFocus) > 0.0009;
    if (shadowDirty) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowSun.copy(state.sunDir);
      lastShadowFocus.copy(focus);
      lastShadowCast = shadowsOn;
      forceShadowUpdate = false;
    }

    // 指南针
    camera.getWorldDirection(camDir);
    ui.setCompass(Math.atan2(camDir.x, -camDir.z));

    // 渲染
    renderer.render(scene, camera);

    // 性能统计（按真实帧间隔，不受模拟 dt 上限影响）
    perfSystem.update(realDt, now);

    if (!started) {
      started = true;
      if (loader) {
        requestAnimationFrame(() => loader.classList.add('is-done'));
      }
    }
  }

  // 调试与自动化验证句柄（不影响正常使用）
  window.__QDU__ = {
    renderer,
    scene,
    camera,
    rig,
    env,
    world,
    nature,
    textures,
    mats,
    ui,
    perf: perfSystem,
    config: CONFIG,
    quality,
    getState: () => ({ time, season, autoCycle, jetsOn, particlesOn, shadowsOn, labelsOn }),
    setTime: (t) => {
      time = Math.max(0, Math.min(24, Number(t)));
      ui.syncTime(time);
    },
    setSeason: (key) => {
      if (!CONFIG.environment.seasons[key]) return;
      season = key;
      env.applySeason(season, world, nature);
      ui.syncSeason(season, time);
    },
    setPreset: (key, opts) => {
      rig.setPreset(key, opts);
      ui.setActivePreset(key);
    }
  };

  requestAnimationFrame(frame);
}

try {
  init();
} catch (err) {
  console.error('[QDU Campus] 初始化失败：', err);
  showFatal(`场景初始化失败：${err && err.message ? err.message : String(err)}`);
}
