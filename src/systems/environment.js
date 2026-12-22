import * as THREE from 'three';
import { Sky } from './sky.js';
import { clamp, lerp } from '../world/utils.js';

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'sunColor', 'hemiSky', 'hemiGround', 'fog', 'cloudLit', 'cloudShadow', 'mountainTint'];
const SCALAR_KEYS = ['sunIntensity', 'hemiIntensity', 'ambient', 'exposure', 'lamps', 'windows', 'cloudCover', 'stars', 'sunGlow'];

/**
 * 环境系统：时段关键帧插值（天空 / 太阳 / 雾 / 曝光 / 夜景灯光）、
 * 唯一投影 DirectionalLight（2048，正交 ±60m，normalBias 0.05）及阴影跟随。
 */
export class EnvironmentSystem {
  constructor({ scene, renderer, config, mats }) {
    this.scene = scene;
    this.renderer = renderer;
    this.config = config;
    this.mats = mats;
    this.frames = this.prepareFrames(config.environment.keyframes);

    this.state = {
      time: config.environment.defaultTime,
      sunDir: new THREE.Vector3(),
      skyTop: new THREE.Color(),
      skyHorizon: new THREE.Color(),
      sunColor: new THREE.Color(),
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      fog: new THREE.Color(),
      cloudLit: new THREE.Color(),
      cloudShadow: new THREE.Color(),
      mountainTint: new THREE.Color(),
      sunIntensity: 1,
      hemiIntensity: 1,
      ambient: 0.05,
      exposure: 1,
      lamps: 0,
      windows: 0,
      cloudCover: 0.4,
      stars: 0,
      sunGlow: 1,
      night: 0,
      jetsOn: true,
      season: config.environment.defaultSeason
    };

    /* ---- 天空 ---- */
    this.sky = new Sky(config);
    scene.add(this.sky.mesh);

    /* ---- 雾 ---- */
    scene.fog = new THREE.Fog(0xcfe0f0, 230, 2700);

    /* ---- 环境反射（PMREM 天空渐变贴图，供玻璃 / 金属反射） ---- */
    this._buildEnvironment();

    /* ---- 灯光：仅一盏 DirectionalLight 投影 ---- */
    const R = config.render;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(R.shadowMapSize, R.shadowMapSize);
    const cam = this.sun.shadow.camera;
    cam.left = -R.shadowExtent;
    cam.right = R.shadowExtent;
    cam.top = R.shadowExtent;
    cam.bottom = -R.shadowExtent;
    cam.near = R.shadowNear;
    cam.far = R.shadowFar;
    cam.updateProjectionMatrix();
    this.sun.shadow.normalBias = R.shadowNormalBias;
    this.sun.shadow.bias = R.shadowBias;
    this.sun.shadow.radius = 1.4;
    this.sunTarget = new THREE.Object3D();
    this.sunTarget.position.set(0, 0, 30);
    scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;
    scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight(0xbcd8f8, 0x7a725c, 1.0);
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.05);
    scene.add(this.ambient);

    this._tmpFocus = new THREE.Vector3();
  }

  /** 生成静态天空渐变环境贴图（PMREM），给玻璃幕墙、金属与石材提供可信的环境反射 */
  _buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(60, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#2a66c4') },
        uHorizon: { value: new THREE.Color('#d2e4f5') },
        uGround: { value: new THREE.Color('#8b8578') },
        uSunDir: { value: new THREE.Vector3(0.46, 0.72, 0.52).normalize() },
        uSunColor: { value: new THREE.Color('#fff4dc') }
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = mix(uHorizon, uTop, pow(clamp(d.y, 0.0, 1.0), 0.55));
          col = mix(col, uGround, smoothstep(0.0, -0.2, d.y));
          float s = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(s, 160.0) * 5.0 + pow(s, 10.0) * 0.3);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const dome = new THREE.Mesh(geo, mat);
    envScene.add(dome);
    const rt = pmrem.fromScene(envScene, 0.02, 0.1, 200);
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.55;
    this.envRT = rt;
    geo.dispose();
    mat.dispose();
    pmrem.dispose();
  }

  prepareFrames(keyframes) {
    return keyframes
      .slice()
      .sort((a, b) => a.t - b.t)
      .map((kf) => {
        const colors = {};
        for (const k of COLOR_KEYS) colors[k] = new THREE.Color(kf[k]);
        const scalars = {};
        for (const k of SCALAR_KEYS) scalars[k] = kf[k];
        return {
          t: kf.t,
          colors,
          scalars,
          sunDir: new THREE.Vector3(kf.sunDir[0], kf.sunDir[1], kf.sunDir[2]).normalize()
        };
      });
  }

  sample(time) {
    const frames = this.frames;
    let t = ((time % 24) + 24) % 24;
    if (t < frames[0].t) t = frames[0].t;
    let a = frames[0];
    let b = frames[frames.length - 1];
    for (let i = 0; i < frames.length - 1; i++) {
      if (t >= frames[i].t && t <= frames[i + 1].t) {
        a = frames[i];
        b = frames[i + 1];
        break;
      }
    }
    const span = b.t - a.t || 1;
    const alpha = clamp((t - a.t) / span, 0, 1);
    const s = this.state;
    s.time = time;
    for (const k of COLOR_KEYS) s[k].lerpColors(a.colors[k], b.colors[k], alpha);
    for (const k of SCALAR_KEYS) s[k] = lerp(a.scalars[k], b.scalars[k], alpha);
    s.sunDir.lerpVectors(a.sunDir, b.sunDir, alpha).normalize();
    s.night = 1 - clamp(s.sunIntensity / 2.4, 0, 1);
    return s;
  }

  followShadow(focus) {
    const R = this.config.render;
    const texel = (2 * R.shadowExtent) / R.shadowMapSize;
    const fx = Math.round(focus.x / texel) * texel;
    const fz = Math.round(focus.z / texel) * texel;
    const dir = this.state.sunDir;
    this._tmpFocus.set(fx, 0, fz);
    this.sunTarget.position.copy(this._tmpFocus);
    this.sun.position.set(fx + dir.x * R.sunDistance, Math.max(4, dir.y * R.sunDistance), fz + dir.z * R.sunDistance);
    this.sunTarget.updateMatrixWorld();
  }

  applyEmissive(state) {
    const m = this.mats;
    const w = state.windows;
    const l = state.lamps;
    m.towerGlass.emissiveIntensity = w * 1.45;
    m.libraryGlass.emissiveIntensity = w * 1.25;
    m.glassDark.emissiveIntensity = w * 0.55;
    m.skylight.emissiveIntensity = w * 0.14;
    m.facades.ochre.emissiveIntensity = w * 1.05;
    m.facades.cream.emissiveIntensity = w * 0.95;
    m.facades.gray.emissiveIntensity = w * 1.0;
    m.gateFace.emissiveIntensity = 0.05 + l * 0.95;
    m.librarySign.emissiveIntensity = 0.04 + l * 0.62;
    m.libraryMotto.emissiveIntensity = 0.04 + l * 0.62;
    m.emblem.emissiveIntensity = 0.05 + l * 0.55;
    m.gold.emissiveIntensity = 0.04 + l * 0.62;
    m.clockFace.emissiveIntensity = 0.12 + w * 0.8;
    m.lampBulb.emissiveIntensity = 0.06 + l * 2.8;
    m.lampPool.opacity = l * 0.5;
    m.lampHalo.opacity = l * 0.82;
    m.lotusFlower.emissiveIntensity = w * 0.15;
  }

  update(time, focus, elapsed, camera, dt = 0) {
    const s = this.sample(time);
    const R = this.config.render;
    const scene = this.scene;

    // 太阳 / 月光
    this.sun.color.copy(s.sunColor);
    this.sun.intensity = s.sunIntensity;
    this.followShadow(focus);

    // 半球光与环境光
    this.hemi.color.copy(s.hemiSky);
    this.hemi.groundColor.copy(s.hemiGround);
    this.hemi.intensity = s.hemiIntensity;
    this.ambient.intensity = s.ambient;
    this.ambient.color.copy(s.sunColor).lerp(s.hemiSky, 0.5);

    // 雾与曝光
    scene.fog.color.copy(s.fog);
    this.renderer.toneMappingExposure = s.exposure * R.toneMappingExposure;

    // 天穹
    this.sky.update(s, camera, elapsed);

    // 发光材质
    this.applyEmissive(s);

    // 远山随季节微调（由 applySeason 设置材质色，这里保持）
    return s;
  }

  applySeason(seasonKey, world, nature) {
    const season = this.config.environment.seasons[seasonKey];
    if (!season) return;
    this.state.season = seasonKey;
    const m = this.mats;
    m.groundSite.color.set(season.grassTint);
    m.groundOuter.color.set(season.grassTint);
    m.grass.color.set(season.grassTint);
    m.lawn.color.set(season.grassTint);
    m.mountain.color.set(season.mountainTint);
    if (world && world.setSeason) world.setSeason(seasonKey);
    if (nature && nature.setSeason) nature.setSeason(seasonKey);
  }
}

export default EnvironmentSystem;
