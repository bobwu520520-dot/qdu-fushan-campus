import { clamp } from '../world/utils.js';

/**
 * 画质探测：?low=1 强制降级，?high=1 强制高画质；移动端默认自动降级。
 */
export function detectQuality(config) {
  const Q = config.render.quality;
  const params = new URLSearchParams(window.location.search);
  const lowParam = params.get('low');
  const highParam = params.get('high');
  const ua = navigator.userAgent || '';
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua);
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) <= Q.mobileMaxWidth;
  const autoMobile = mobileUA || (coarse && small);
  let low = autoMobile;
  if (lowParam === '1' || lowParam === 'true') low = true;
  if (highParam === '1' || highParam === 'true') low = false;

  return {
    low,
    autoMobile,
    forced: lowParam !== null || highParam !== null,
    targetFps: low ? Q.lowTargetFps : Q.desktopTargetFps,
    treeFactor: low ? Q.lowTreeFactor : 1,
    cityFactor: low ? Q.lowCityFactor : 1,
    particleFactor: low ? Q.lowParticleFactor : 1,
    textureSize: low ? Q.lowTextureSize : Q.highTextureSize,
    pixelRatioCap: low ? config.render.lowPixelRatio : config.render.maxPixelRatio,
    antialias: !low,
    shadowType: low ? 'PCF' : 'PCFSoft'
  };
}

/**
 * 性能与分辨率管理：pixelRatio ≤ 2、自适应降分辨率、低画质 30fps 节流、FPS 统计。
 */
export class PerformanceSystem {
  constructor({ renderer, camera, config, quality, onStats }) {
    this.renderer = renderer;
    this.camera = camera;
    this.config = config;
    this.quality = quality;
    this.onStats = onStats || (() => {});
    this.maxPR = config.render.maxPixelRatio;
    this.currentPR = Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap);
    this.currentPR = clamp(this.currentPR, 1, this.maxPR);
    this.lastFrame = 0;
    this.frames = 0;
    this.fpsTimer = 0;
    this.fps = 60;
    this.emaFps = 60;
    this.emaInit = false;
    this.lowFpsTime = 0;
    this.highFpsTime = 0;
    this.statsTimer = 0;
    this.minPR = 1;

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250), { passive: true });
    this.resize();
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(this.currentPR);
    this.renderer.setSize(w, h, false);
    if (this.camera) {
      this.camera.aspect = w / h;
      if (this.camera.userData && typeof this.camera.userData.applyAspectFov === 'function') {
        this.camera.userData.applyAspectFov();
      } else {
        this.camera.updateProjectionMatrix();
      }
    }
  }

  /** 低画质模式限制到 30fps；高画质不限帧 */
  shouldRender(now) {
    if (!this.quality.low) return true;
    const minDelta = 1000 / Math.max(24, this.config.render.quality.lowTargetFps) - 2.0;
    if (now - this.lastFrame < minDelta) return false;
    this.lastFrame = now;
    return true;
  }

  update(dt, now) {
    // FPS 统计（按真实帧间隔）
    this.frames++;
    this.fpsTimer += dt;
    this.statsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = this.frames / this.fpsTimer;
      // 首次统计直接取真实值，之后做指数平滑
      this.emaFps = this.emaInit ? this.emaFps * 0.55 + this.fps * 0.45 : this.fps;
      this.emaInit = true;
      this.frames = 0;
      this.fpsTimer = 0;

      // 自适应降低像素比（仅高画质、且性能持续不足时）
      const floor = this.config.render.quality.adaptiveFpsFloor;
      if (!this.quality.low && this.emaFps < floor && this.currentPR > this.minPR + 0.01) {
        this.lowFpsTime += 0.5;
        if (this.lowFpsTime >= 2.0) {
          this.currentPR = Math.max(this.minPR, Math.round((this.currentPR - this.config.render.quality.adaptiveStep) * 100) / 100);
          this.lowFpsTime = 0;
          this.resize();
        }
      } else {
        this.lowFpsTime = 0;
      }
    }
    if (this.statsTimer >= 0.5) {
      this.statsTimer = 0;
      this.onStats({
        fps: this.emaFps,
        pixelRatio: this.currentPR,
        low: this.quality.low,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles
      });
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
  }
}

export default PerformanceSystem;
