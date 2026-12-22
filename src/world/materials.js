import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* 水面 / 喷泉 Shader                                                  */
/* ------------------------------------------------------------------ */

export function createWaterMaterial(mode = 'fountain') {
  const fountain = mode === 'fountain';
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color('#3e6fa8') },
      uHorizon: { value: new THREE.Color('#e4c9a6') },
      uDeep: { value: new THREE.Color(fountain ? '#143b4a' : '#15352f') },
      uSunDir: { value: new THREE.Vector3(-0.5, 0.45, 0.5).normalize() },
      uSunColor: { value: new THREE.Color('#ffd7a0') },
      uLamp: { value: 0 },
      uFountain: { value: fountain ? 1 : 0 },
      uJet: { value: 1 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uDeep;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uLamp;
      uniform float uFountain;
      uniform float uJet;
      varying vec2 vUv;
      varying vec3 vWorld;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float t = uTime;
        vec3 N = vec3(0.0, 1.0, 0.0);
        if (uFountain > 0.5) {
          float w1 = sin(r * 46.0 - t * 3.4);
          float w2 = sin(r * 23.0 - t * 1.9 + 1.4);
          float w3 = sin((p.x * 1.7 + p.y * 1.1) * 26.0 + t * 1.6);
          vec2 rad = r > 0.001 ? p / r : vec2(0.0);
          float amp = 0.052 + 0.028 * uJet;
          N = normalize(vec3(rad.x * (w1 * amp + w2 * amp * 0.6) + w3 * 0.022,
                             1.0,
                             rad.y * (w1 * amp + w2 * amp * 0.6) + w3 * 0.022));
        } else {
          float n2 = noise(p * 4.0 + vec2(t * 0.08, -t * 0.06));
          float n3 = noise(p * 9.0 - vec2(t * 0.07, t * 0.09));
          float n4 = noise(p * 19.0 + vec2(t * 0.13, t * 0.1));
          N = normalize(vec3((n2 - 0.5) * 0.2 + (n4 - 0.5) * 0.07,
                             1.0,
                             (n3 - 0.5) * 0.2 + (n4 - 0.5) * 0.07));
        }
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uHorizon, uTop, clamp(R.y * 1.2, 0.0, 1.0));
        vec3 col;
        if (uFountain > 0.5) {
          col = mix(uDeep, sky, clamp(0.2 + fres * 0.52, 0.0, 0.8));
          float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 180.0);
          col += uSunColor * spec * 1.5;
          float sparkle = pow(noise(p * 36.0 + vec2(t * 0.55, -t * 0.4)), 16.0) * 1.2;
          col += uSunColor * sparkle * (0.16 + fres * 0.8);
          float foamEdge = smoothstep(0.9, 0.992, r) * (0.55 + 0.45 * sin(r * 90.0 - t * 5.0 + noise(p * 9.0 + t) * 3.0));
          float foamCenter = smoothstep(0.22, 0.045, r) * (0.6 + 0.4 * sin(r * 80.0 - t * 7.0));
          col = mix(col, vec3(0.9, 0.96, 1.0), clamp(foamEdge * 0.42 + foamCenter * 0.36 * uJet, 0.0, 0.72));
          col += vec3(0.3, 0.68, 1.0) * uLamp * 0.5 * smoothstep(0.76, 0.16, r) * uJet;
        } else {
          // 百卉园池水：深青绿为底，仅保留较弱的天光反射
          vec3 deepPond = mix(uDeep, vec3(0.026, 0.07, 0.06), 0.3);
          col = mix(deepPond, sky * 0.5, clamp(0.02 + fres * 0.25, 0.0, 0.48));
          float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 240.0);
          col += uSunColor * spec * 0.8;
          float sparkle = pow(noise(p * 30.0 + vec2(t * 0.4, -t * 0.3)), 20.0) * 0.5;
          col += uSunColor * sparkle * (0.04 + fres * 0.22);
          float bloom = smoothstep(0.76, 0.98, noise(p * 4.0 + 3.7)) * 0.05;
          col = mix(col, uTop * 0.32, bloom);
          col += vec3(0.16, 0.4, 0.5) * uLamp * 0.08;
        }
        gl_FragColor = vec4(col, uFountain > 0.5 ? 0.94 : 0.96);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

/* ------------------------------------------------------------------ */
/* 喷泉水柱 Shader                                                     */
/* ------------------------------------------------------------------ */

export function createJetMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.85 },
      uColor: { value: new THREE.Color('#dff4ff') }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float flow = 0.5 + 0.5 * sin(vUv.x * 46.0 - uTime * 15.0 + vUv.y * 6.2831);
        float streak = pow(flow, 1.6);
        float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
        float edge = 0.55 + 0.45 * sin(vUv.y * 3.14159);
        float alpha = (0.22 + 0.62 * streak) * ends * edge * uOpacity;
        gl_FragColor = vec4(uColor * (0.9 + 0.3 * streak), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

/* ------------------------------------------------------------------ */
/* 喷泉中央主水柱 Shader（动态水柱：上升流纹 + 顶部消散）                  */
/* ------------------------------------------------------------------ */

export function createPlumeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.9 },
      uColor: { value: new THREE.Color('#dff2ff') }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        // vUv.y：0 = 水柱根部，1 = 顶部
        float v = vUv.y;
        float ang = vUv.x * 6.2831853;
        // 上升水丝：多条快速向上流动的条纹 + 噪声扰动
        float flow1 = sin(v * 46.0 - uTime * 22.0 + ang * 3.0 + noise(vec2(ang * 2.0, v * 6.0 - uTime * 1.5)) * 5.0);
        float flow2 = sin(v * 24.0 - uTime * 14.0 - ang * 5.0 + 1.7);
        float streak = pow(clamp(0.5 + 0.5 * flow1, 0.0, 1.0), 1.8) * 0.72 + pow(clamp(0.5 + 0.5 * flow2, 0.0, 1.0), 2.2) * 0.45;
        // 根部密实、顶部逐渐破碎消散
        float base = smoothstep(0.0, 0.08, v);
        float topFade = 1.0 - smoothstep(0.42, 0.96, v + (noise(vec2(ang * 3.0, uTime * 1.8)) - 0.5) * 0.42);
        float body = (0.2 + 0.58 * streak) * base * topFade;
        vec3 col = uColor * (0.8 + 0.38 * streak) + vec3(0.08, 0.14, 0.18) * v;
        gl_FragColor = vec4(col, body * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

/* ------------------------------------------------------------------ */
/* 国旗飘动 Shader                                                     */
/* ------------------------------------------------------------------ */

export function createFlagMaterial(map) {
  return new THREE.ShaderMaterial({
    transparent: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uWind: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      varying vec2 vUv;
      varying float vShade;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w = smoothstep(0.0, 0.28, uv.x);
        float phase = uv.x * 10.5 - uTime * 4.8 + uv.y * 2.4;
        float wave = sin(phase) * 0.3 + sin(phase * 2.1 + 0.6) * 0.08;
        p.z += wave * w * uWind;
        p.y += sin(uv.x * 7.0 - uTime * 3.9 + uv.y * 1.3) * 0.08 * w * uWind;
        vShade = 0.82 + 0.18 * cos(phase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vShade;
      void main() {
        vec4 c = texture2D(uMap, vUv);
        gl_FragColor = vec4(c.rgb * vShade, c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

/* ------------------------------------------------------------------ */
/* 材质工厂                                                            */
/* ------------------------------------------------------------------ */

export function createMaterials(config, T) {
  const std = (opts) => new THREE.MeshStandardMaterial(opts);

  const mats = {};

  /* ---- 地面与场地 ---- */
  mats.groundSite = std({ map: T.site, roughness: 1.0, metalness: 0.0 });
  mats.groundOuter = std({ map: T.outer, roughness: 1.0, metalness: 0.0 });
  mats.paving = std({ map: T.paving, roughness: 0.92, metalness: 0.0 });
  mats.pavingLight = std({ map: T.pavingLight, roughness: 0.92, metalness: 0.0 });
  mats.pavingDark = std({ map: T.pavingDark, roughness: 0.88, metalness: 0.0 });
  mats.asphalt = std({ map: T.asphalt, roughness: 0.96, metalness: 0.0 });
  mats.grass = std({ map: T.grass, roughness: 1.0, metalness: 0.0 });
  mats.lawn = std({ map: T.lawn, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.06 });
  // 道路标线（白 / 黄，略微抬升并用 polygonOffset 防止与沥青面闪烁）
  mats.roadWhite = std({
    color: '#e9e5d8',
    roughness: 0.7,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  mats.roadYellow = std({
    color: '#d7ae45',
    roughness: 0.7,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  // 空调外机（浅灰白烤漆）
  mats.acUnit = std({ color: '#d9d9d1', roughness: 0.58, metalness: 0.22 });
  // 楼名牌图集
  mats.plaque = std({ map: T.plaques.map, roughness: 0.42, metalness: 0.15, envMapIntensity: 0.7 });

  /* ---- 石材 ---- */
  mats.stoneBeige = std({ map: T.stoneBeige, roughness: 0.8, metalness: 0.0, envMapIntensity: 0.3 });
  mats.stoneLight = std({ map: T.stoneLight, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.3 });
  mats.stoneWarm = std({ map: T.stoneWarm, roughness: 0.84, metalness: 0.0, envMapIntensity: 0.25 });
  mats.stoneDark = std({ map: T.stoneDark, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.25 });
  mats.graniteBrown = std({ map: T.graniteBrown, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.6 });
  mats.undercroft = std({ color: '#484c52', roughness: 0.96, metalness: 0.0 });
  mats.granite = std({ color: '#a7a29a', roughness: 0.82, metalness: 0.02 });
  mats.graniteDark = std({ color: '#26292e', roughness: 0.42, metalness: 0.18 });
  mats.retaining = std({ map: T.stoneWarm, roughness: 0.9, metalness: 0.0 });

  /* ---- 屋面 / 金属 ---- */
  mats.roofRed = std({ color: '#9a4433', roughness: 0.84, metalness: 0.02 });
  mats.roofDark = std({ color: '#30373f', roughness: 0.55, metalness: 0.35 });
  mats.roofMetal = std({ color: '#69727b', roughness: 0.42, metalness: 0.6 });
  // 体育馆大跨度筒壳金属屋面（浅银蓝，反射天空）
  mats.gymRoof = std({ color: '#9caebd', roughness: 0.38, metalness: 0.4, envMapIntensity: 1.15 });
  mats.roofConcrete = std({ color: '#8f887d', roughness: 0.92, metalness: 0.0 });
  mats.crownDark = std({ color: '#262524', roughness: 0.86, metalness: 0.05 });
  mats.metalDark = std({ color: '#23272d', roughness: 0.48, metalness: 0.65 });
  mats.metalLight = std({ color: '#cdd1d4', roughness: 0.36, metalness: 0.72 });
  mats.metalWarm = std({ color: '#6d6559', roughness: 0.5, metalness: 0.5 });

  /* ---- 玻璃 ---- */
  mats.towerGlass = std({
    map: T.towerGlass.map,
    emissiveMap: T.towerGlass.emissive,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.1,
    metalness: 0.62,
    envMapIntensity: 2.0
  });
  mats.libraryGlass = std({
    map: T.glassWall.map,
    emissiveMap: T.glassWall.emissive,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.08,
    metalness: 0.62,
    envMapIntensity: 2.2
  });
  mats.glassDark = std({
    color: '#1c2c3d',
    roughness: 0.12,
    metalness: 0.55,
    envMapIntensity: 1.8,
    emissive: new THREE.Color('#ffd39a'),
    emissiveIntensity: 0
  });
  mats.glassSky = std({ color: '#5d7d9c', roughness: 0.12, metalness: 0.55 });
  mats.skylight = std({
    color: '#2a4566',
    roughness: 0.1,
    metalness: 0.62,
    envMapIntensity: 2.2,
    emissive: new THREE.Color('#ffd39a'),
    emissiveIntensity: 0
  });

  /* ---- 立面材质（校园建筑 / 城市背景） ---- */
  mats.facades = {
    ochre: std({
      map: T.facades.ochre.map,
      emissiveMap: T.facades.ochre.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.9,
      metalness: 0.0
    }),
    cream: std({
      map: T.facades.cream.map,
      emissiveMap: T.facades.cream.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.9,
      metalness: 0.0
    }),
    gray: std({
      map: T.facades.gray.map,
      emissiveMap: T.facades.gray.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.88,
      metalness: 0.0
    })
  };

  /* ---- 校门 / 标识 ---- */
  mats.gateFace = std({
    map: T.gateAtlas,
    emissiveMap: T.gateAtlas,
    emissive: new THREE.Color('#ffc266'),
    emissiveIntensity: 0.05,
    roughness: 0.3,
    metalness: 0.25
  });
  mats.emblem = std({
    map: T.emblem,
    transparent: true,
    roughness: 0.35,
    metalness: 0.5,
    emissive: new THREE.Color('#d9b66b'),
    emissiveIntensity: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  mats.librarySign = std({
    map: T.librarySign,
    transparent: true,
    roughness: 0.4,
    metalness: 0.45,
    emissive: new THREE.Color('#ffcf80'),
    emissiveMap: T.librarySign,
    emissiveIntensity: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  mats.libraryMotto = std({
    map: T.libraryMotto,
    transparent: true,
    roughness: 0.4,
    metalness: 0.45,
    emissive: new THREE.Color('#ffcf80'),
    emissiveMap: T.libraryMotto,
    emissiveIntensity: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  mats.gold = std({
    color: '#cfa44f',
    roughness: 0.34,
    metalness: 0.72,
    emissive: new THREE.Color('#ffb347'),
    emissiveIntensity: 0.04
  });
  mats.goldStone = std({
    color: '#b08d55',
    roughness: 0.45,
    metalness: 0.35,
    emissive: new THREE.Color('#ffb347'),
    emissiveIntensity: 0.03
  });

  /* ---- 植物与花坛（随季节更新颜色 / 实例色） ---- */
  mats.hedge = std({ color: '#3c5f3a', roughness: 0.94, metalness: 0.0 });
  mats.topiary = std({ color: '#35573a', roughness: 0.95, metalness: 0.0 });
  mats.parterreBase = std({ color: '#4c5b3a', roughness: 1.0, metalness: 0.0 });
  mats.bedA = std({ color: '#c98232', roughness: 0.96, metalness: 0.0 });
  mats.bedB = std({ color: '#8f9748', roughness: 0.96, metalness: 0.0 });
  mats.flowerBand = std({ color: '#cf7a2e', roughness: 0.95, metalness: 0.0 });
  mats.flowerDots = std({ color: '#ffffff', roughness: 0.85, metalness: 0.0 });
  mats.soil = std({ color: '#5a4a3b', roughness: 1.0, metalness: 0.0 });

  mats.trunk = std({ color: config.vegetation.treeTrunkColor, roughness: 1.0, metalness: 0.0 });
  mats.canopy = std({ color: '#ffffff', roughness: 0.95, metalness: 0.0, flatShading: true });
  mats.conifer = std({ color: '#ffffff', roughness: 0.95, metalness: 0.0, flatShading: true });
  mats.bush = std({ color: '#ffffff', roughness: 0.95, metalness: 0.0, flatShading: true });

  /* ---- 钟楼 ---- */
  mats.clockFace = std({
    map: T.clock,
    emissiveMap: T.clock,
    emissive: new THREE.Color('#fff0cf'),
    emissiveIntensity: 0.12,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    alphaTest: 0.12
  });
  mats.clockWhite = std({ map: T.stoneLight, color: '#f2efe6', roughness: 0.82, metalness: 0.0 });
  mats.clockTrim = std({ color: '#d8d4c8', roughness: 0.78, metalness: 0.0 });

  /* ---- 路灯（白色五球玉兰灯，实景特征） ---- */
  mats.lampPole = std({ color: '#e9e9e3', roughness: 0.42, metalness: 0.28, envMapIntensity: 0.7 });
  mats.lampBulb = std({
    color: '#f7f4ea',
    roughness: 0.32,
    metalness: 0.0,
    emissive: new THREE.Color('#ffdca6'),
    emissiveIntensity: 0.06
  });
  mats.lampPool = new THREE.MeshBasicMaterial({
    map: T.glow,
    color: '#ffbf72',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  mats.lampHalo = new THREE.PointsMaterial({
    map: T.glow,
    color: '#ffd08a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    size: 3.0,
    sizeAttenuation: true,
    toneMapped: false
  });

  /* ---- 车辆 / 长椅 / 旗杆 ---- */
  mats.carPaint = std({ vertexColors: true, roughness: 0.4, metalness: 0.35 });
  mats.wood = std({ color: '#7a5537', roughness: 0.8, metalness: 0.0 });
  mats.flagPole = std({ color: '#d7d9db', roughness: 0.3, metalness: 0.8 });

  /* ---- 百卉园亭子 ---- */
  mats.pavilionRoof = std({ color: '#3e4a45', roughness: 0.82, metalness: 0.08 });
  mats.pavilionRed = std({ color: '#8e3c2e', roughness: 0.72, metalness: 0.0 });
  mats.pavilionStone = std({ color: '#c9bfab', roughness: 0.9, metalness: 0.0 });
  mats.lotus = std({ color: '#4e8a4c', roughness: 0.85, metalness: 0.0 });
  mats.lotusFlower = std({ color: '#f6b6c9', roughness: 0.8, metalness: 0.0, emissive: new THREE.Color('#f6b6c9'), emissiveIntensity: 0.0 });

  /* ---- 山水 ---- */
  mats.mountain = std({ vertexColors: true, roughness: 1.0, metalness: 0.0, flatShading: true });
  mats.mountainFar = std({ color: '#73809a', roughness: 1.0, metalness: 0.0 });
  mats.waterFountain = createWaterMaterial('fountain');
  mats.waterPond = createWaterMaterial('pond');
  mats.jet = createJetMaterial();
  mats.fountainPlume = createPlumeMaterial();
  mats.flag = createFlagMaterial(T.flag);

  /* ---- 粒子 ---- */
  mats.particles = {};
  for (const key of ['petal', 'leaf', 'snow', 'pollen']) {
    mats.particles[key] = new THREE.PointsMaterial({
      map: T.particles[key],
      size: 0.35,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      vertexColors: true,
      sizeAttenuation: true,
      alphaTest: 0.02,
      toneMapped: false
    });
  }

  return mats;
}

export default createMaterials;
