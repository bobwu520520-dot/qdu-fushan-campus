import GUI from 'lil-gui';
import { CONFIG } from '../config.js';

function formatTime(t) {
  let hours = Math.floor(t) % 24;
  let minutes = Math.round((t - Math.floor(t)) * 60);
  if (minutes >= 60) {
    minutes -= 60;
    hours = (hours + 1) % 24;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function seasonLabel(key) {
  return CONFIG.environment.seasons[key] ? CONFIG.environment.seasons[key].label : key;
}

function timeMood(t) {
  if (t < 5.2) return '深夜';
  if (t < 7.6) return '清晨';
  if (t < 11.2) return '上午';
  if (t < 13.8) return '正午';
  if (t < 17.4) return '午后';
  if (t < 19.1) return '黄昏';
  if (t < 20.4) return '蓝调';
  return '夜景';
}

/**
 * 界面层：HUD 品牌、状态胶囊、视角按钮、指南针、lil-gui 控制面板、FPS 展示。
 */
export class UIManager {
  constructor({ config, quality, callbacks }) {
    this.config = config;
    this.quality = quality;
    this.cb = callbacks || {};
    this.hudHidden = false;
    this.root = document.getElementById('ui-root');
    this.buildHud();
    this.buildGui();
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                                 */
  /* ------------------------------------------------------------------ */
  buildHud() {
    const cfg = this.config;
    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = `
      <header class="brand">
        <div class="brand-seal" aria-hidden="true"><span>青大</span></div>
        <div class="brand-text">
          <h1>${cfg.meta.title}</h1>
          <p class="brand-sub">${cfg.meta.subtitle}</p>
          <p class="brand-cap">${cfg.meta.caption}</p>
        </div>
      </header>
      <div class="status-row" aria-live="polite">
        <span class="chip chip-time" id="chip-time">--:-- · ${seasonLabel(cfg.environment.defaultSeason)}</span>
        <span class="chip chip-fps" id="chip-fps">-- FPS</span>
        <span class="chip chip-quality" id="chip-quality">${this.quality.low ? '低画质 · 30fps' : '高画质'}</span>
      </div>
      <nav class="preset-bar" id="preset-bar" aria-label="视角预设"></nav>
      <div class="compass" id="compass" aria-hidden="true">
        <div class="compass-dial" id="compass-dial">
          <span class="compass-n">北</span>
          <span class="compass-e">东</span>
          <span class="compass-s">南</span>
          <span class="compass-w">西</span>
          <i class="tick t0"></i><i class="tick t1"></i><i class="tick t2"></i><i class="tick t3"></i>
          <i class="tick t4"></i><i class="tick t5"></i><i class="tick t6"></i><i class="tick t7"></i>
        </div>
        <div class="compass-needle"></div>
      </div>
      <div class="hint" id="hint">左键旋转 · 右键平移 · 滚轮缩放 · 数字键 1-${Object.keys(cfg.camera.presets).length} 切换视角</div>
      <div class="gui-host" id="gui-host"></div>
      <button class="hud-restore" id="hud-restore" type="button" title="显示界面 (H)">显示界面</button>
    `;
    this.root.appendChild(hud);
    this.hud = hud;
    this.chipTime = hud.querySelector('#chip-time');
    this.chipFps = hud.querySelector('#chip-fps');
    this.chipQuality = hud.querySelector('#chip-quality');
    this.presetBar = hud.querySelector('#preset-bar');
    this.compassDial = hud.querySelector('#compass-dial');
    this.hint = hud.querySelector('#hint');
    this.guiHost = hud.querySelector('#gui-host');
    this.restoreBtn = hud.querySelector('#hud-restore');

    // 视角按钮
    this.presetButtons = new Map();
    Object.entries(cfg.camera.presets).forEach(([key, p], idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.preset = key;
      btn.innerHTML = `<span class="preset-idx">${idx + 1}</span><span class="preset-label">${p.label}</span>`;
      btn.addEventListener('click', () => {
        if (this.cb.onPreset) this.cb.onPreset(key);
      });
      this.presetBar.appendChild(btn);
      this.presetButtons.set(key, btn);
    });

    const isTouch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (isTouch) {
      this.hint.textContent = '单指旋转 · 双指缩放/平移 · 点按下方按钮切换视角';
    }

    this.restoreBtn.addEventListener('click', () => this.toggleHud(false));
    this.setTime(cfg.environment.defaultTime, cfg.environment.defaultSeason);
  }

  setTime(time, seasonKey) {
    const mood = timeMood(time);
    this.chipTime.textContent = `${formatTime(time)} · ${seasonLabel(seasonKey)} · ${mood}`;
  }

  setSeason(seasonKey, time) {
    this.setTime(time !== undefined ? time : this.currentTime, seasonKey);
  }

  setStats(stats) {
    if (!stats) return;
    const fps = Math.round(stats.fps);
    this.chipFps.textContent = `${fps} FPS`;
    if (stats.drawCalls !== undefined) {
      this.chipFps.title = `draw calls: ${stats.drawCalls} · triangles: ${stats.triangles}`;
    }
    if (this.guiStats) {
      this.guiStats.fps = fps;
      this.guiStats.pixelRatio = Number(stats.pixelRatio).toFixed(2);
      if (this.fpsCtrl) this.fpsCtrl.updateDisplay();
      if (this.prCtrl) this.prCtrl.updateDisplay();
    }
  }

  setCompass(angle) {
    this.compassDial.style.transform = `rotate(${-angle}rad)`;
  }

  setActivePreset(name) {
    this.presetButtons.forEach((btn, key) => {
      btn.classList.toggle('is-active', key === name);
    });
    if (this.guiState && this.guiState.preset !== name) {
      this.guiState.preset = name;
      if (this.presetCtrl) this.presetCtrl.updateDisplay();
    }
  }

  toggleHud(force) {
    this.hudHidden = force !== undefined ? force : !this.hudHidden;
    this.hud.classList.toggle('is-hidden', this.hudHidden);
  }

  /* ------------------------------------------------------------------ */
  /* lil-gui                                                             */
  /* ------------------------------------------------------------------ */
  buildGui() {
    const cfg = this.config;
    const cb = this.cb;
    const state = {
      time: cfg.environment.defaultTime,
      quickTime: (() => {
        const m = cfg.environment.timeButtons.find((tb) => Math.abs(tb.value - cfg.environment.defaultTime) < 0.06);
        return m ? m.label : '自定义';
      })(),
      season: cfg.environment.defaultSeason,
      autoCycle: false,
      preset: cfg.camera.startPreset,
      autoRotate: false,
      jets: true,
      particles: true,
      shadows: true,
      labels: false
    };
    this.guiState = state;
    this.guiStats = {
      fps: 60,
      pixelRatio: Math.min(window.devicePixelRatio || 1, this.quality.pixelRatioCap),
      low: this.quality.low
    };

    const gui = new GUI({ container: this.guiHost, title: '场景控制', width: 286 });
    this.gui = gui;

    /* ---- 时段与季节 ---- */
    const fEnv = gui.addFolder('时段与季节');
    const quickMap = {};
    cfg.environment.timeButtons.forEach((tb) => {
      quickMap[tb.label] = tb.value;
    });
    quickMap['自定义'] = -1;
    this.quickTimeCtrl = fEnv
      .add(state, 'quickTime', quickMap)
      .name('快捷时段')
      .onChange((v) => {
        const t = Number(v);
        if (t < 0) return;
        state.time = t;
        this.timeCtrl.updateDisplay();
        if (cb.onTimeChange) cb.onTimeChange(t, true);
      });
    this.timeCtrl = fEnv
      .add(state, 'time', 0, 24, 0.1)
      .name('时刻')
      .onChange((v) => {
        if (cb.onTimeChange) cb.onTimeChange(v, false);
      });
    const seasonMap = { 春: 'spring', 夏: 'summer', 秋: 'autumn', 冬: 'winter' };
    this.seasonCtrl = fEnv
      .add(state, 'season', seasonMap)
      .name('季节')
      .onChange((v) => {
        if (cb.onSeasonChange) cb.onSeasonChange(v);
      });
    this.autoCycleCtrl = fEnv
      .add(state, 'autoCycle')
      .name('自动昼夜流转')
      .onChange((v) => {
        if (cb.onAutoCycle) cb.onAutoCycle(v);
      });
    fEnv.open();

    /* ---- 镜头与视角 ---- */
    const fCam = gui.addFolder('镜头与视角');
    const presetMap = {};
    Object.entries(cfg.camera.presets).forEach(([k, p]) => {
      presetMap[p.label] = k;
    });
    this.presetCtrl = fCam
      .add(state, 'preset', presetMap)
      .name('视角预设')
      .onChange((v) => {
        if (cb.onPreset) cb.onPreset(v);
      });
    this.autoRotateCtrl = fCam
      .add(state, 'autoRotate')
      .name('自动环绕')
      .onChange((v) => {
        if (cb.onAutoRotate) cb.onAutoRotate(v);
      });
    const camActions = {
      重置视角: () => {
        if (cb.onReset) cb.onReset();
      }
    };
    fCam.add(camActions, '重置视角');
    fCam.close();

    /* ---- 场景与效果 ---- */
    const fScene = gui.addFolder('场景与效果');
    this.jetsCtrl = fScene
      .add(state, 'jets')
      .name('思涌泉喷水')
      .onChange((v) => {
        if (cb.onJets) cb.onJets(v);
      });
    this.particlesCtrl = fScene
      .add(state, 'particles')
      .name('季节粒子')
      .onChange((v) => {
        if (cb.onParticles) cb.onParticles(v);
      });
    this.shadowsCtrl = fScene
      .add(state, 'shadows')
      .name('实时阴影')
      .onChange((v) => {
        if (cb.onShadows) cb.onShadows(v);
      });
    this.labelsCtrl = fScene
      .add(state, 'labels')
      .name('地标标签')
      .onChange((v) => {
        if (cb.onLabels) cb.onLabels(v);
      });
    fScene.close();

    /* ---- 性能与画质 ---- */
    const fPerf = gui.addFolder('性能与画质');
    this.fpsCtrl = fPerf.add(this.guiStats, 'fps').name('帧率 FPS').listen().disable();
    this.prCtrl = fPerf.add(this.guiStats, 'pixelRatio').name('像素比').listen().disable();
    fPerf.add(this.guiStats, 'low').name('低画质模式').disable();
    const perfActions = {
      '切换画质（重载）': () => {
        const url = new URL(window.location.href);
        if (this.quality.low) {
          url.searchParams.delete('low');
          url.searchParams.set('high', '1');
        } else {
          url.searchParams.set('low', '1');
          url.searchParams.delete('high');
        }
        window.location.href = url.toString();
      }
    };
    fPerf.add(perfActions, '切换画质（重载）');
    fPerf.close();

    if (this.quality.low || window.innerWidth < 1100) {
      gui.close();
    }

    // 将 lil-gui 的折叠状态同步到根容器样式
    this.guiHost.classList.toggle('is-mobile', window.innerWidth < 720);
  }

  /* ------------------------------------------------------------------ */
  /* 外部同步                                                            */
  /* ------------------------------------------------------------------ */
  syncTime(time) {
    this.currentTime = time;
    if (this.guiState) {
      this.guiState.time = time;
      if (this.timeCtrl) this.timeCtrl.updateDisplay();
      // 与快捷时段精确吻合则同步下拉，否则显示“自定义”
      const match = this.config.environment.timeButtons.find((tb) => Math.abs(tb.value - time) < 0.06);
      this.guiState.quickTime = match ? match.label : '自定义';
      if (this.quickTimeCtrl) this.quickTimeCtrl.updateDisplay();
    }
    this.chipTime.textContent = `${formatTime(time)} · ${seasonLabel(this.guiState ? this.guiState.season : this.config.environment.defaultSeason)} · ${timeMood(time)}`;
  }

  syncSeason(seasonKey, time) {
    if (this.guiState) {
      this.guiState.season = seasonKey;
      if (this.seasonCtrl) this.seasonCtrl.updateDisplay();
    }
    this.setTime(time !== undefined ? time : this.guiState.time, seasonKey);
  }

  syncAutoRotate(v) {
    if (this.guiState) {
      this.guiState.autoRotate = v;
      if (this.autoRotateCtrl) this.autoRotateCtrl.updateDisplay();
    }
  }
}

export default UIManager;
