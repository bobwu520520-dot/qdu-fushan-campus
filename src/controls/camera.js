import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, lerp } from '../world/utils.js';

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * 镜头控制：OrbitControls（阻尼 / 触摸 / 缩放至光标）+ 预设视角平滑过渡 + 键盘快捷键。
 */
export class CameraRig {
  constructor({ camera, domElement, config, onInteract, onAutoRotateChange, onToggleUI, onPresetChange }) {
    this.camera = camera;
    this.dom = domElement;
    this.config = config;
    this.onInteract = onInteract || (() => {});
    this.onAutoRotateChange = onAutoRotateChange || (() => {});
    this.onToggleUI = onToggleUI || (() => {});
    this.onPresetChange = onPresetChange || (() => {});
    this.presetOrder = Object.keys(config.camera.presets);
    this.transition = null;
    this.currentPreset = null;
    this.autoRotate = false;

    const C = config.camera;
    const controls = new OrbitControls(camera, domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.85;
    controls.screenSpacePanning = false;
    controls.zoomToCursor = true;
    controls.minDistance = C.minDistance;
    controls.maxDistance = C.maxDistance;
    controls.minPolarAngle = 0.07;
    controls.maxPolarAngle = C.maxPolarAngle;
    controls.autoRotateSpeed = 0.4;
    controls.target.set(0, 20, -50);
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls = controls;

    this.baseFov = C.fov;
    this.targetBaseFov = C.fov;
    camera.userData.applyAspectFov = () => this.applyAspectFov();

    // 用户开始操作时取消镜头过渡
    const cancel = () => {
      if (this.transition) {
        this.transition = null;
        this.currentPreset = null;
        if (this.onInteract) this.onInteract();
      }
    };
    domElement.addEventListener('pointerdown', cancel, { capture: true, passive: true });
    domElement.addEventListener('wheel', cancel, { capture: true, passive: true });
    domElement.addEventListener('touchstart', cancel, { capture: true, passive: true });

    controls.addEventListener('start', () => {
      if (this.currentPreset) {
        this.currentPreset = null;
        if (this.onInteract) this.onInteract();
      }
    });

    window.addEventListener('keydown', (e) => this.handleKey(e));

    this.setPreset(C.startPreset, { immediate: true });
  }

  aspectFactor() {
    const aspect = this.camera.aspect || 1.6;
    return aspect < 1 ? clamp(1 + (1 - aspect) * 0.62, 1, 1.62) : 1;
  }

  applyAspectFov() {
    this.camera.fov = this.targetBaseFov * this.aspectFactor();
    this.camera.updateProjectionMatrix();
  }

  handleKey(e) {
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < this.presetOrder.length) {
        this.setPreset(this.presetOrder[idx]);
      }
    } else if (e.key === 'r' || e.key === 'R') {
      this.setPreset(this.config.camera.startPreset);
    } else if (e.key === ' ') {
      e.preventDefault();
      this.setAutoRotate(!this.autoRotate);
    } else if (e.key === 'h' || e.key === 'H') {
      this.onToggleUI();
    }
  }

  setPreset(name, { immediate = false, duration } = {}) {
    const C = this.config.camera;
    const p = C.presets[name];
    if (!p) return;
    this.currentPreset = name;
    this.onPresetChange(name);
    this.targetBaseFov = p.fov || C.fov;
    const factor = this.aspectFactor();

    if (immediate || duration === 0) {
      const portrait = (this.camera.aspect || 1) < 0.9;
      if (portrait && name === 'axis') {
        this.camera.position.set(p.pos[0] * 0.16, p.pos[1] + 2.2, p.pos[2]);
      } else {
        this.camera.position.fromArray(p.pos);
      }
      this.controls.target.fromArray(p.target);
      this.targetBaseFov = p.fov || C.fov;
      this.applyAspectFov();
      this.controls.update();
      this.transition = null;
      return;
    }

    const dur = (duration !== undefined ? duration : C.transitionMs) / 1000;
    const fromPos = this.camera.position.clone();
    const fromTarget = this.controls.target.clone();
    // 竖屏窄画幅下中轴线视角改为正对轴线，避免校门被裁出画面
    const portrait = (this.camera.aspect || 1) < 0.9;
    const posArr = p.pos.slice();
    if (portrait && name === 'axis') {
      posArr[0] *= 0.16;
      posArr[1] += 2.2;
    }
    const toPos = new THREE.Vector3().fromArray(posArr);
    const toTarget = new THREE.Vector3().fromArray(p.target);

    // 保持相机不穿入地面
    const minY = 1.2;
    if (toPos.y < minY) toPos.y = minY;

    this.transition = {
      t: 0,
      dur,
      fromPos,
      fromTarget,
      toPos,
      toTarget,
      fromFov: this.camera.fov,
      toFov: this.targetBaseFov * factor,
      lift: Math.min(18, fromPos.distanceTo(toPos) * 0.08)
    };
  }

  setAutoRotate(v) {
    this.autoRotate = !!v;
    this.controls.autoRotate = this.autoRotate;
    if (this.onAutoRotateChange) this.onAutoRotateChange(this.autoRotate);
  }

  getFocus(out) {
    // 阴影覆盖约 120m：焦点在观察目标与相机地面投影之间偏移，保证主要视野内有阴影
    const t = this.controls.target;
    const cam = this.camera.position;
    const bias = t.y > 40 ? 0.16 : 0.26;
    out.set(lerp(t.x, cam.x, bias), 0, lerp(t.z, cam.z, bias));
    return out;
  }

  update(dt) {
    if (this.transition) {
      const tr = this.transition;
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const k = easeInOutCubic(tr.t);
      this.camera.position.lerpVectors(tr.fromPos, tr.toPos, k);
      // 轻微的弧线抬升，避免直线穿过建筑
      this.camera.position.y += Math.sin(k * Math.PI) * tr.lift;
      this.controls.target.lerpVectors(tr.fromTarget, tr.toTarget, k);
      this.camera.fov = lerp(tr.fromFov, tr.toFov, k);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.controls.target);
      if (tr.t >= 1) {
        this.transition = null;
        this.controls.update();
      }
      return;
    }
    this.controls.autoRotate = this.autoRotate;
    this.controls.update();
  }
}

export default CameraRig;
