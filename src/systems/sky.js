import * as THREE from 'three';

/**
 * 程序化天穹：渐变天空 + 太阳/月亮 + FBM 云层 + 星空。
 * 球体跟随相机，仅作为背景（不参与雾效与阴影）。
 * 着色器直接在显示色彩空间（sRGB）内混合，toneMapped=false，避免线性混色发灰。
 */
export class Sky {
  constructor(config) {
    this.config = config;
    const geo = new THREE.SphereGeometry(2600, 48, 28);
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#2f63b4') },
        uHorizonColor: { value: new THREE.Color('#f6c48c') },
        uSunColor: { value: new THREE.Color('#ffd09a') },
        uSunDir: { value: new THREE.Vector3(-0.62, 0.34, 0.52).normalize() },
        uCloudColor: { value: new THREE.Color('#ffe0b8') },
        uCloudShadow: { value: new THREE.Color('#7b7f9e') },
        uCloudCover: { value: 0.44 },
        uStars: { value: 0.0 },
        uSunGlow: { value: 1.0 },
        uTime: { value: 0.0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uCloudColor;
        uniform vec3 uCloudShadow;
        uniform float uCloudCover;
        uniform float uStars;
        uniform float uSunGlow;
        uniform float uTime;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float f = 0.0;
          float a = 0.5;
          for (int i = 0; i < 5; i++) {
            f += a * noise(p);
            p = p * 2.03 + vec2(17.1, 9.2);
            a *= 0.5;
          }
          return f;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float y = max(dir.y, 0.0);
          vec3 sunDir = normalize(uSunDir);

          // 天穹渐变（sRGB 空间混色：地平线暖色 → 高空蓝色）
          vec3 col = mix(uHorizonColor, uTopColor, smoothstep(0.0, 0.3, y));

          // 地平线太阳方位暖辉
          vec3 sunFlat = normalize(vec3(sunDir.x, 0.0001, sunDir.z));
          vec3 dirFlat = normalize(vec3(dir.x, 0.0001, dir.z));
          float az = max(dot(dirFlat, sunFlat), 0.0);
          float lowSun = 1.0 - smoothstep(0.02, 0.55, sunDir.y);
          float horizonGlow = pow(az, 3.0) * exp(-y * 6.0) * (0.25 + lowSun * 0.75) * uSunGlow;
          col += uSunColor * horizonGlow * 0.42;

          // 太阳 / 月亮
          float s = max(dot(dir, sunDir), 0.0);
          float disc = smoothstep(0.99925, 0.99972, s);
          float halo = pow(s, 260.0) * 0.5 + pow(s, 26.0) * 0.2 + pow(s, 6.0) * 0.06;
          float horizonMask = smoothstep(-0.02, 0.03, dir.y);
          col += uSunColor * (disc * 1.1 + halo * uSunGlow) * horizonMask;

          // 云层
          if (dir.y > 0.005) {
            vec2 uv = dir.xz / (dir.y + 0.28) * 0.5;
            uv += vec2(uTime * 0.004, uTime * 0.0015);
            float base = fbm(uv * 1.1 + vec2(3.1, 7.4));
            float detail = fbm(uv * 3.2 - vec2(1.7, 4.2));
            float n = base * 0.7 + detail * 0.3;
            float th = 0.75 - uCloudCover * 0.44;
            float c = smoothstep(th, th + 0.18, n);
            float lit = smoothstep(0.38, 0.72, base * 0.62 + detail * 0.5);
            vec3 cloudCol = mix(uCloudShadow, uCloudColor, lit);
            cloudCol += uSunColor * pow(max(dot(dir, sunDir), 0.0), 5.0) * 0.18 * (1.0 - uStars * 0.8);
            float fade = smoothstep(0.012, 0.16, dir.y);
            col = mix(col, cloudCol, clamp(c * fade * 0.9, 0.0, 1.0));
          }

          // 星空
          if (uStars > 0.01 && dir.y > 0.015) {
            vec2 sp = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 135.0;
            vec2 cell = floor(sp);
            vec2 f = fract(sp) - 0.5;
            float h = hash21(cell);
            float star = smoothstep(0.24, 0.0, length(f)) * step(0.991, h);
            float tw = 0.65 + 0.35 * sin(uTime * 1.8 + h * 80.0);
            col += vec3(0.82, 0.9, 1.0) * star * tw * uStars * 1.1 * smoothstep(0.015, 0.18, dir.y);
          }

          // 地平线以下（被地面遮挡，仅作保底）
          if (dir.y < 0.0) {
            col = mix(uHorizonColor * 0.72, uHorizonColor, clamp(1.0 + dir.y * 3.5, 0.0, 1.0));
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'sky-dome';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    this.mesh.matrixAutoUpdate = true;
  }

  update(state, camera, elapsed) {
    const u = this.material.uniforms;
    u.uTopColor.value.copy(state.skyTop).convertLinearToSRGB();
    u.uHorizonColor.value.copy(state.skyHorizon).convertLinearToSRGB();
    u.uSunColor.value.copy(state.sunColor).convertLinearToSRGB();
    u.uSunDir.value.copy(state.sunDir);
    u.uCloudColor.value.copy(state.cloudLit).convertLinearToSRGB();
    u.uCloudShadow.value.copy(state.cloudShadow).convertLinearToSRGB();
    u.uCloudCover.value = state.cloudCover;
    u.uStars.value = state.stars;
    u.uSunGlow.value = state.sunGlow;
    u.uTime.value = elapsed;
    this.mesh.position.copy(camera.position);
  }
}

export default Sky;
