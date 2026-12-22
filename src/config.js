/**
 * 青岛大学浮山校区中轴线 · 全局配置中心
 * ------------------------------------------------------------
 * 约定：
 *  - 世界坐标：1 unit = 1 m；X 轴向东为正，Z 轴向南为正（北 = -Z，南 = +Z）。
 *  - 校门在南（+Z），图书馆、双子楼在北（-Z），浮山在更北侧。
 *  - 所有尺寸、坐标、配色、时段、季节、镜头、画质参数均集中在此文件。
 */

const DEG = Math.PI / 180;

export const CONFIG = {
  meta: {
    title: '青岛大学 · 浮山校区',
    subtitle: '校门 — 百卉广场 — 图书馆双子楼',
    caption: 'PROCEDURAL CAMPUS · THREE.JS',
    loaderTip: '正在程序化生成中轴线场景…'
  },

  /* ------------------------------------------------------------------ */
  /* 世界与场地                                                          */
  /* ------------------------------------------------------------------ */
  world: {
    axisX: 0,
    groundY: 0,
    // 校园高精度地面贴图覆盖范围（米）
    site: { xMin: -240, xMax: 240, zMin: -300, zMax: 240 },
    // 远景大地平面
    outer: { size: 3200, y: -0.18 }
  },

  /* ------------------------------------------------------------------ */
  /* 渲染与画质                                                          */
  /* ------------------------------------------------------------------ */
  render: {
    maxPixelRatio: 2,
    lowPixelRatio: 1,
    shadowMapSize: 2048,
    shadowExtent: 60, // 正交阴影相机半宽：覆盖约 120m × 120m
    shadowNear: 1,
    shadowFar: 420,
    shadowNormalBias: 0.05,
    shadowBias: -0.00035,
    sunDistance: 220,
    toneMappingExposure: 1.0,
    maxAnisotropy: 8,
    quality: {
      mobileMaxWidth: 920,
      lowPixelRatio: 1,
      lowTreeFactor: 0.62,
      lowCityFactor: 0.55,
      lowParticleFactor: 0.45,
      lowTextureSize: 1024,
      highTextureSize: 2048,
      lowTargetFps: 30,
      desktopTargetFps: 60,
      adaptiveFpsFloor: 42,
      adaptiveStep: 0.25
    }
  },

  /* ------------------------------------------------------------------ */
  /* 镜头                                                                */
  /* ------------------------------------------------------------------ */
  camera: {
    fov: 40,
    near: 0.25,
    far: 3600,
    startPreset: 'axis',
    transitionMs: 1500,
    minDistance: 7,
    maxDistance: 460,
    maxPolarAngle: 93.2 * DEG,
    presets: {
      axis: { label: '中轴线', pos: [10, 16.5, 198], target: [0, 4, -45], fov: 42 },
      front: { label: '馆前广场', pos: [0, 9.2, 88], target: [0, 17.5, -62], fov: 42 },
      library: { label: '图书馆', pos: [-34, 8.6, 6], target: [2, 14, -64], fov: 46 },
      towers: { label: '双子楼', pos: [58, 30, 8], target: [0, 38, -108], fov: 44 },
      aerial: { label: '鸟瞰', pos: [86, 118, 214], target: [0, 6, -34], fov: 44 },
      plaza: { label: '百卉广场', pos: [45, 17, 134], target: [0, 9, 34], fov: 44 },
      fountain: { label: '思涌泉', pos: [20, 5.4, 80], target: [0, 3.4, 57], fov: 45 },
      gate: { label: '校门', pos: [17, 8.6, 191], target: [0, 8, 122], fov: 44 }
    }
  },

  /* ------------------------------------------------------------------ */
  /* 中轴线与校园布局（单位：米）                                         */
  /* ------------------------------------------------------------------ */
  layout: {
    /* ---- 校门 ---- */
    gate: {
      z: 149,
      sign: {
        chars: ['青', '岛', '大', '学'],
        count: 4,
        blockW: 1.28,
        blockH: 2.05,
        blockD: 0.52,
        gap: 0.22,
        plinthH: 0.56,
        plinthW: 7.9,
        plinthD: 1.4
      },
      pylon: { x: 6.6, z: 149, w: 1.7, d: 1.7, h: 5.9 },
      pedestrianGates: [7.8, 9.3],
      vehicleLanes: { inner: 9.9, outer: 17.7 },
      wall: { inner: 18.6, outer: 31, h: 1.15, d: 0.62, fenceH: 1.35 },
      gatehouse: { x: 35.5, z: 146.6, w: 9.2, d: 5.8, h: 3.5, roofH: 2.3, overhang: 0.9 },
      outerWall: { inner: 40.2, outer: 62, h: 1.15, d: 0.62, fenceH: 1.35 },
      forecourt: { halfW: 28, z0: 114, z1: 155 },
      entryLane: { x0: 8.6, x1: 18.6, z0: 116, z1: 155 },
      promenade: { halfW: 7.4, z0: 114, z1: 149.5 }
    },

    /* ---- 百卉广场 ---- */
    plaza: {
      centerZ: 58,
      apexOffset: 15, // 花坛扇形顶点距圆心距离（北 43 / 南 73）
      parterre: {
        halfWidth: 53,
        depth: 41,
        radius: 15,
        hedgeBand: 1.7,
        hedgeHeight: 0.62,
        hedgeBevel: 0.07,
        flowerInset: 1.98,
        flowerBand: 1.0,
        flowerHeight: 0.26,
        gapOuter: 7.0,
        gapInner: 6.4,
        baseHeight: 0.08,
        fan: {
          apexLocalZ: 0.8,
          innerR: 2.1,
          outerR: 36.2,
          halfAngle: 56,
          rayCount: 7,
          rayWidth: 0.86,
          rayHeight: 0.52,
          arcBands: [
            [29.0, 30.4],
            [33.7, 35.1]
          ],
          arcHeight: 0.6,
          wedgeCount: 6
        },
        spiral: {
          cx: 42.4,
          cz: 31.2,
          rOuter: 6.25,
          rInner: 0.95,
          turns: 2.1,
          width: 0.64,
          height: 0.46
        },
        topiary: [
          [-47.8, 13.5, 1.25],
          [-49.0, 21.0, 0.95],
          [47.8, 13.5, 1.25],
          [49.0, 21.0, 0.95],
          [-34.0, 37.2, 0.9],
          [34.0, 37.2, 0.9],
          [-11.5, 3.2, 0.85],
          [11.5, 3.2, 0.85]
        ]
      },
      outerWalk: { w: 119, d: 118, r: 21, band: 5.6, height: 0.05 },
      circle: { radius: 17, rings: [10.35, 14.55], radialCount: 16, radialR: 12.4, radialLen: 4.0 },
      basin: {
        platformR: 11.0,
        platformH: 0.16,
        outerR: 9.75,
        innerR: 8.0,
        rimTop: 0.62,
        waterR: 7.9,
        waterY: 0.46,
        pedestalR: 1.15,
        jetCount: 10,
        jetRadius: 2.2,
        jetHeight: 3.2,
        jetReach: 4.4,
        // 中央主水柱（动态喷泉）与水滴粒子
        plume: { h: 4.3, rTop: 0.4, rBase: 0.12, drops: 28 },
        dropsPerArc: 12,
        dropsPerInner: 8,
        rippleCount: 3
      },
      paths: {
        axisSouth: { z0: 114, z1: 149.4, w: 7.2 },
        axisNorth: { z0: -18.5, z1: 2.0, w: 9.0 },
        sideY: 58,
        sideX0: 17.2,
        sideX1: 66.2,
        sideW: 7.2
      },
      // 图书馆前坡地草坪（两侧对称，自南向北抬升，非平面地形）
      lawn: {
        xInner: 11.0, // 草坪内缘（紧邻中轴步道挡墙）
        xOuter: 40.5, // 草坪外缘（紧邻停车带）
        zLow: -10.0, // 南端（低）
        zHigh: -30.2, // 北端（高，止于大台阶前）
        yLow: 0.12,
        yHigh: 1.68,
        wallT: 0.5, // 挡墙厚
        seatH: 0.28, // 步道侧坐墙高出草坪
        undulation: 0.05, // 草坪微起伏（米）
        cols: 22,
        rows: 18
      },
      loopRoad: {
        centerZ: 58,
        w: 144,
        d: 130,
        r: 36,
        width: 11,
        parkingOffset: 8.2,
        parkingWidth: 5.6,
        bayStep: 3.05,
        bayOffset: 8.2
      },
      flowerStrips: [
        { x: -28, z: 116.8, w: 19, d: 1.6 },
        { x: 28, z: 116.8, w: 19, d: 1.6 }
      ],
      lampRing: { offset: 12.6, step: 13.5 },
      flowerDotCount: 230
    },

    /* ---- 图书馆（依据实景照片：米色石材网格立面 + 中央斜坡玻璃采光顶 + 棕色花岗岩入口凹廊 + 大台阶） ---- */
    library: {
      terrace: {
        x0: -64.5,
        x1: 64.5,
        z0: -100,
        z1: -40,
        topY: 4.0,
        // 台基正面架空廊（实景中台阶两侧台基下为停车架空层）
        undercroft: { h: 3.15, inset: 2.9, pierStep: 7.4, pierW: 0.9 }
      },
      steps: { z0: -40, z1: -30.4, width: 40, count: 20, rise: 0.2, run: 0.48, cheekW: 1.5, cheekH: 0.72 },
      building: {
        halfW: 52,
        frontZ: -58.5,
        backZ: -96,
        baseY: 4.0,
        centerHalfW: 36.5,
        centerH: 15.2,
        plinthH: 0.9,
        // 中央体块顶部的白色通长檐带（采光顶坐落其上）
        fascia: { h: 2.0, out: 0.55, over: 0.3 },
        // 两端高起的题字端楼（略微前凸）
        pavilion: { x0: 36.5, x1: 52, frontZ: -56.4, h: 22.6, cornice: 0.5, parapet: 0.6 },
        // 中央斜坡玻璃采光顶（下宽上窄的梯形斜面）
        skylightRoof: { bottomHalfW: 29.5, topHalfW: 22.8, frontZ: -58.3, backZ: -71.0, y0: 19.7, y1: 23.9, bays: 18 },
        // 采光顶后的屋顶机房层
        roofMonitor: { halfW: 22.8, frontZ: -71.0, backZ: -88, y0: 19.2, y1: 23.9, bandH: 1.5 },
        // 入口凹廊：八字形棕色花岗岩侧墙 + 四根圆柱 + 玻璃门厅
        entrance: { halfW: 11.4, h: 7.6, depth: 5.3, glassHalfW: 8.9, columnsX: [-9.3, -3.1, 3.1, 9.3], columnR: 0.42, columnH: 7.7 },
        // 入口两侧两层高玻璃幕墙
        windows: { centerX: 23.3, width: 19.4, y0: 5.6, h: 6.8, bays: 5, sillH: 0.9 },
        sign: { text: '图书馆', x: -46.6, y: 18.6, z: -56.32, width: 2.7, height: 10.2 },
        motto: { text: '明德博学守正出奇', x: 45.0, y: 17.0, z: -56.32, width: 5.4, height: 9.8 }
      }
    },

    /* ---- 双子楼（科技研发大楼 / 会议中心）：竖向石肋 + 蓝色玻璃幕墙 + 顶部开敞柱廊冠部 ---- */
    towers: {
      centersX: [-26.5, 26.5],
      z: -108,
      width: 36,
      depth: 32,
      baseY: 0,
      height: 72.9,
      floors: 17,
      bays: 18,
      baysSide: 16,
      glassInset: 0.5,
      pierWidth: 1.08,
      pierDepth: 0.62,
      spandrelH: 0.2,
      crownFloors: 2,
      capH: 1.0,
      capOverhang: 0.4,
      plinthH: 4.0,
      // 图书馆两侧对称的低层长翼（竖向窗肋母题）
      wings: { x0: 52, x1: 104, z0: -96, z1: -62, h: 20.2, floors: 4, bays: 20, sideBays: 10, finW: 0.95, finD: 0.55 }
    },

    /* ---- 百卉园（西侧水池与亭） ---- */
    pond: {
      x: -112,
      z: 86,
      rx: 26,
      rz: 16,
      waterY: 0.12,
      pavilion: { x: -101, z: 90, r: 4.1, platformH: 0.5, columnH: 3.3, roofH: 2.25 },
      bridge: { x0: -90.5, x1: -97.2, z: 90, w: 2.6 },
      pads: 26
    },

    /* ---- 香港回归纪念钟 ---- */
    clockTower: {
      x: 85.5,
      z: 24,
      base: 4.2,
      shaftH: 17.5,
      clockY: 19.9,
      clockSize: 3.4,
      belfryH: 4.2,
      spireH: 3.4,
      totalH: 27.0
    },

    /* ---- 姜黄色教学楼与周边建筑 ---- */
    /* 依据《青岛大学道路、楼宇及园林命名方案》与校园地图/基建处实景照片重建的西院建筑群 */
    buildings: [
      // 西院教学楼群（原西1~西7教）：姜黄色多层教学楼
      { id: 'boxue', name: '博学楼', tag: '西1教', x: -124, z: 10, w: 46, d: 22, floors: 5, style: 'ochre' },
      { id: 'bowen', name: '博文楼', tag: '西2教', x: -124, z: 44, w: 44, d: 20, floors: 5, style: 'ochre' },
      { id: 'boguan', name: '博观楼', tag: '西3教', x: -124, z: -34, w: 46, d: 22, floors: 5, style: 'ochre' },
      { id: 'bozhi', name: '博知楼', tag: '西4教', x: -124, z: -68, w: 44, d: 22, floors: 5, style: 'ochre' },
      { id: 'boyuan', name: '博远楼', tag: '西5教', x: -170, z: -34, w: 24, d: 44, floors: 4, style: 'ochre' },
      { id: 'boyi', name: '博逸楼', tag: '西6教', x: -170, z: 44, w: 40, d: 20, floors: 4, style: 'ochre' },
      { id: 'lixing', name: '励行楼', tag: '西7教', x: -170, z: 86, w: 36, d: 18, floors: 4, style: 'ochre' },
      // 综合性楼宇
      { id: 'office', name: '办公楼', tag: '行政楼', x: -77, z: -24, w: 24, d: 16, floors: 5, style: 'office', roof: 'red' },
      { id: 'science', name: '科技馆', x: 120, z: -24, w: 40, d: 22, floors: 6, style: 'glass' },
      { id: 'exchange', name: '国际学术交流中心', x: 128, z: 84, w: 46, d: 22, floors: 5, style: 'office', roof: 'red' },
      { id: 'boya', name: '博雅楼', tag: '基础医学楼', x: 128, z: 38, w: 54, d: 20, floors: 6, style: 'ochre' },
      { id: 'boya_n', name: '博雅楼北翼', x: 152, z: 12, w: 18, d: 34, floors: 5, style: 'ochre' },
      { id: 'boya_s', name: '博雅楼南翼', x: 108, z: 10, w: 20, d: 16, floors: 5, style: 'ochre' },
      { id: 'deya', name: '德雅楼', tag: '艺术楼', x: 128, z: -64, w: 42, d: 22, floors: 5, style: 'cream' },
      { id: 'minxing', name: '敏行楼', x: -104, z: 116, w: 28, d: 16, floors: 4, style: 'cream' },
      { id: 'shenxing', name: '慎行楼', tag: '校医院', x: 114, z: 118, w: 26, d: 16, floors: 3, style: 'cream' },
      { id: 'duxing', name: '笃行楼', x: 98, z: -166, w: 38, d: 20, floors: 4, style: 'ochre' },
      { id: 'haoyuan', name: '浩园', x: -96, z: -168, w: 40, d: 20, floors: 5, style: 'cream' },
      { id: 'gym', name: '体育馆', x: -172, z: -90, w: 46, d: 34, floors: 2, style: 'gym', roof: 'barrel' }
    ],

    /* ---- 道路（地面贴图与树木避让共用） ---- */
    roads: [
      { id: 'ningxia', x0: -240, x1: 240, z0: 158, z1: 184, style: 'city' },
      { id: 'road_west_v', x0: -98, x1: -90, z0: -138, z1: 36, style: 'campus' },
      { id: 'road_east_v', x0: 90, x1: 98, z0: -138, z1: 136, style: 'campus' },
      { id: 'road_north_h', x0: -210, x1: 210, z0: -150, z1: -142, style: 'campus' },
      { id: 'service_east_wing', x0: 28, x1: 116, z0: -110, z1: -99, style: 'service' },
      { id: 'service_terrace', x0: -68, x1: 68, z0: -112, z1: -100, style: 'service' },
      { id: 'forecourt', x0: -62, x1: 62, z0: -40, z1: -12.6, style: 'parking' }
    ],

    /* ---- 草坡土丘（北侧绿带 / 东花园 / 西南绿带 / 东南绿带）：真实起伏地形，树木自动避让 ---- */
    berms: [
      { cx: -160, cz: -133, rx: 20, rz: 5.2, h: 1.6 },
      { cx: -48, cz: -133, rx: 26, rz: 5.2, h: 1.9 },
      { cx: 46, cz: -133, rx: 22, rz: 5.0, h: 1.5 },
      { cx: 152, cz: -133, rx: 24, rz: 5.2, h: 1.8 },
      { cx: 168, cz: 112, rx: 17, rz: 9.5, h: 2.0 },
      { cx: -140, cz: 133, rx: 20, rz: 7.5, h: 1.7 },
      { cx: 76, cz: 145, rx: 10, rz: 5.2, h: 1.3 }
    ],

    /* ---- 城市背景 ---- */
    city: {
      xMin: -450,
      xMax: 450,
      zMin: -370,
      zMax: 400,
      cell: 35,
      skipProb: 0.32,
      campusCore: { x0: -205, x1: 205, z0: -250, z1: 198 },
      roadStrip: { z0: 148, z1: 202 },
      southAxisGap: { halfW: 20, z0: 198, z1: 400 },
      styles: ['ochre', 'cream', 'gray'],
      southTowerBoost: { z0: 230, z1: 390, minH: 46, maxH: 96 }
    }
  },

  /* ------------------------------------------------------------------ */
  /* 环境：时段与季节                                                    */
  /* ------------------------------------------------------------------ */
  environment: {
    defaultTime: 10.2,
    defaultSeason: 'autumn',
    autoCycleSpeed: 0.22, // 开启自动流转时，每秒推进的小时数
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    timeButtons: [
      { label: '清晨', value: 6.6 },
      { label: '上午', value: 10.2 },
      { label: '正午', value: 12.5 },
      { label: '黄金时刻', value: 16.5 },
      { label: '蓝调', value: 18.4 },
      { label: '夜景', value: 21.2 }
    ],

    /* 关键帧按时间插值：颜色均为 sRGB hex，运行时转线性 */
    keyframes: [
      {
        t: 0,
        skyTop: '#030711',
        skyHorizon: '#0d1930',
        sunDir: [0.32, 0.62, 0.46],
        sunColor: '#a9c1ff',
        sunIntensity: 0.42,
        hemiSky: '#253a63',
        hemiGround: '#111620',
        hemiIntensity: 0.74,
        ambient: 0.15,
        fog: '#0c1526',
        exposure: 1.0,
        lamps: 1.0,
        windows: 1.0,
        cloudCover: 0.36,
        cloudLit: '#34466a',
        cloudShadow: '#0d1528',
        stars: 1.0,
        sunGlow: 0.35,
        mountainTint: '#ffffff'
      },
      {
        t: 5.1,
        skyTop: '#17233f',
        skyHorizon: '#b0705f',
        sunDir: [0.72, 0.08, 0.46],
        sunColor: '#ffb37a',
        sunIntensity: 0.42,
        hemiSky: '#47557e',
        hemiGround: '#3b2e2a',
        hemiIntensity: 0.66,
        ambient: 0.07,
        fog: '#8b6c72',
        exposure: 0.97,
        lamps: 0.9,
        windows: 0.8,
        cloudCover: 0.46,
        cloudLit: '#ffb58f',
        cloudShadow: '#3c3a5a',
        stars: 0.32,
        sunGlow: 1.0,
        mountainTint: '#ffffff'
      },
      {
        t: 6.8,
        skyTop: '#3b79c4',
        skyHorizon: '#f1c7a0',
        sunDir: [0.76, 0.36, 0.44],
        sunColor: '#ffd8ab',
        sunIntensity: 2.15,
        hemiSky: '#a8c8f0',
        hemiGround: '#6f6146',
        hemiIntensity: 0.92,
        ambient: 0.05,
        fog: '#dac9b8',
        exposure: 1.0,
        lamps: 0.15,
        windows: 0.15,
        cloudCover: 0.42,
        cloudLit: '#ffe6cf',
        cloudShadow: '#8a8fa8',
        stars: 0.0,
        sunGlow: 0.95,
        mountainTint: '#ffffff'
      },
      {
        t: 10.0,
        skyTop: '#1e5fc4',
        skyHorizon: '#a2c9f0',
        sunDir: [0.46, 0.72, 0.52],
        sunColor: '#fff6e6',
        sunIntensity: 3.0,
        hemiSky: '#bcd8f8',
        hemiGround: '#7a725c',
        hemiIntensity: 1.0,
        ambient: 0.04,
        fog: '#c8dcf0',
        exposure: 1.0,
        lamps: 0.0,
        windows: 0.0,
        cloudCover: 0.4,
        cloudLit: '#ffffff',
        cloudShadow: '#b3c1d6',
        stars: 0.0,
        sunGlow: 0.55,
        mountainTint: '#ffffff'
      },
      {
        t: 12.5,
        skyTop: '#1a57bb',
        skyHorizon: '#b0d3f2',
        sunDir: [0.05, 0.9, 0.43],
        sunColor: '#fff8ea',
        sunIntensity: 3.05,
        hemiSky: '#c4defa',
        hemiGround: '#807865',
        hemiIntensity: 1.04,
        ambient: 0.03,
        fog: '#cbdef0',
        exposure: 1.0,
        lamps: 0.0,
        windows: 0.0,
        cloudCover: 0.36,
        cloudLit: '#ffffff',
        cloudShadow: '#aab8ca',
        stars: 0.0,
        sunGlow: 0.4,
        mountainTint: '#ffffff'
      },
      {
        t: 16.5,
        skyTop: '#2259b8',
        skyHorizon: '#f0c79a',
        sunDir: [-0.62, 0.34, 0.52],
        sunColor: '#ffd09a',
        sunIntensity: 2.72,
        hemiSky: '#a9c0e8',
        hemiGround: '#7b654c',
        hemiIntensity: 0.9,
        ambient: 0.05,
        fog: '#d9c8b4',
        exposure: 1.02,
        lamps: 0.1,
        windows: 0.06,
        cloudCover: 0.44,
        cloudLit: '#ffe0b8',
        cloudShadow: '#7b7f9e',
        stars: 0.0,
        sunGlow: 1.0,
        mountainTint: '#ffffff'
      },
      {
        t: 18.35,
        skyTop: '#2f3e7a',
        skyHorizon: '#ff9a5e',
        sunDir: [-0.88, 0.08, 0.42],
        sunColor: '#ff9c5a',
        sunIntensity: 1.15,
        hemiSky: '#7e7cb0',
        hemiGround: '#5a4038',
        hemiIntensity: 0.74,
        ambient: 0.07,
        fog: '#c98e78',
        exposure: 1.0,
        lamps: 0.85,
        windows: 0.8,
        cloudCover: 0.47,
        cloudLit: '#ffb07a',
        cloudShadow: '#4a4568',
        stars: 0.08,
        sunGlow: 1.35,
        mountainTint: '#ffffff'
      },
      {
        t: 19.6,
        skyTop: '#101b3e',
        skyHorizon: '#5d4a6a',
        sunDir: [-0.5, 0.35, 0.5],
        sunColor: '#b8c8ff',
        sunIntensity: 0.42,
        hemiSky: '#3d4f80',
        hemiGround: '#231f2b',
        hemiIntensity: 0.72,
        ambient: 0.12,
        fog: '#363652',
        exposure: 0.98,
        lamps: 1.0,
        windows: 1.0,
        cloudCover: 0.4,
        cloudLit: '#6d5f86',
        cloudShadow: '#1b2038',
        stars: 0.65,
        sunGlow: 0.35,
        mountainTint: '#ffffff'
      },
      {
        t: 21.2,
        skyTop: '#030711',
        skyHorizon: '#0d1930',
        sunDir: [0.32, 0.62, 0.46],
        sunColor: '#a9c1ff',
        sunIntensity: 0.42,
        hemiSky: '#253a63',
        hemiGround: '#111620',
        hemiIntensity: 0.74,
        ambient: 0.15,
        fog: '#0c1526',
        exposure: 1.0,
        lamps: 1.0,
        windows: 1.0,
        cloudCover: 0.36,
        cloudLit: '#34466a',
        cloudShadow: '#0d1528',
        stars: 1.0,
        sunGlow: 0.35,
        mountainTint: '#ffffff'
      },
      {
        t: 24,
        skyTop: '#030711',
        skyHorizon: '#0d1930',
        sunDir: [0.32, 0.62, 0.46],
        sunColor: '#a9c1ff',
        sunIntensity: 0.42,
        hemiSky: '#253a63',
        hemiGround: '#111620',
        hemiIntensity: 0.74,
        ambient: 0.15,
        fog: '#0c1526',
        exposure: 1.0,
        lamps: 1.0,
        windows: 1.0,
        cloudCover: 0.36,
        cloudLit: '#34466a',
        cloudShadow: '#0d1528',
        stars: 1.0,
        sunGlow: 0.35,
        mountainTint: '#ffffff'
      }
    ],

    seasons: {
      spring: {
        label: '春',
        grassTint: '#f4fbf0',
        mountainTint: '#ffffff',
        foliage: ['#7fae4f', '#96c25f', '#6f9e47', '#b4d27b'],
        cherry: ['#f3b3c7', '#f7cbd8', '#fbe2ea', '#e98fb0'],
        ginkgo: ['#9cc35c', '#b3d172', '#8db653', '#c7dd8a'],
        willow: ['#a9c95b', '#bbd46e', '#96bc52'],
        conifer: ['#3e6845', '#48744d', '#365d3f'],
        bedA: '#dd789c',
        bedB: '#8caf58',
        flowerBand: '#dc6f94',
        flowerDots: ['#f59ab8', '#ffd166', '#fff2f4', '#c79be6', '#f283a3'],
        particles: 'petal',
        particleColors: ['#ffd4e2', '#ffc0d4', '#fff0f5', '#f7a8c4'],
        particleCount: 420,
        particleSize: 0.32,
        particleFall: 0.55,
        particleDrift: 1.25
      },
      summer: {
        label: '夏',
        grassTint: '#f2f8ea',
        mountainTint: '#ffffff',
        foliage: ['#4f8a3d', '#5f9b47', '#427a36', '#76ab55'],
        cherry: ['#4f8a3d', '#5c9847', '#437a36', '#6ea555'],
        ginkgo: ['#5f9b47', '#70aa52', '#528b3e', '#84b864'],
        willow: ['#6fa64a', '#80b558', '#5f9740'],
        conifer: ['#315b3c', '#3a6843', '#2b5235'],
        bedA: '#d94b45',
        bedB: '#6fa044',
        flowerBand: '#e0483f',
        flowerDots: ['#ff5c5c', '#ffd23f', '#ff8a3d', '#f7f1e3', '#d76ad8'],
        particles: 'pollen',
        particleColors: ['#fff6c9', '#ffe9a8', '#ffffff'],
        particleCount: 180,
        particleSize: 0.14,
        particleFall: 0.05,
        particleDrift: 0.8
      },
      autumn: {
        label: '秋',
        grassTint: '#f2e8d2',
        mountainTint: '#f1f3ec',
        foliage: ['#d19a3c', '#ddb04d', '#c27a30', '#a85f2d', '#8f9849'],
        cherry: ['#c96a3a', '#d68745', '#b65a31', '#d9a04a'],
        ginkgo: ['#e6b43c', '#f0c452', '#d9a12f', '#f5d06b'],
        willow: ['#c9b24b', '#d4bd5a', '#b7a043'],
        conifer: ['#3a5c3d', '#446945', '#335236'],
        bedA: '#c23a30',
        bedB: '#9aa24a',
        flowerBand: '#cf4636',
        flowerDots: ['#e04a3c', '#f2c24a', '#fff3e0', '#d66a8a', '#e8b13c'],
        particles: 'leaf',
        particleColors: ['#e9b23e', '#f2c75a', '#cf7d2f', '#b65a2a', '#d9a13b'],
        particleCount: 360,
        particleSize: 0.42,
        particleFall: 0.75,
        particleDrift: 1.5
      },
      winter: {
        label: '冬',
        grassTint: '#dfe7ea',
        mountainTint: '#eef3ff',
        foliage: ['#8d8b7a', '#a19b88', '#7d7c6d', '#b6b09e'],
        cherry: ['#8d8178', '#9b8e83', '#7e746c', '#aaa093'],
        ginkgo: ['#9c9382', '#ada391', '#8c8475', '#bdb5a4'],
        willow: ['#a39f8a', '#b0ab96', '#928e7b'],
        conifer: ['#33513c', '#3c5b43', '#2c4735'],
        bedA: '#cfd9dc',
        bedB: '#9fb0a8',
        flowerBand: '#c3d0d4',
        flowerDots: ['#eef4f7', '#d7e3e8', '#b9c8cd', '#f8fbfc', '#a9bbc1'],
        particles: 'snow',
        particleColors: ['#ffffff', '#eef4ff', '#e0ebf7'],
        particleCount: 520,
        particleSize: 0.36,
        particleFall: 1.1,
        particleDrift: 0.85
      }
    }
  },

  /* ------------------------------------------------------------------ */
  /* 植被                                                                */
  /* ------------------------------------------------------------------ */
  vegetation: {
    treeTrunkColor: '#5b4636',
    treeTrunkColorDark: '#4a3a2f',
    treeTargetHeight: {
      broadleaf: [9.5, 14.0],
      cherry: [6.5, 9.0],
      ginkgo: [11.0, 15.5],
      willow: [9.0, 12.5],
      pine: [9.0, 15.0],
      cedar: [13.0, 18.0]
    },
    // 随机森林采样区域；具体避让由 nature/trees.js 依据 CONFIG 计算
    zones: [
      { id: 'westBelt', x0: -89.5, z0: 6, x1: -84, z1: 138, count: 16, types: ['ginkgo', 'broadleaf', 'cherry'], seed: 101 },
      { id: 'southWestGrove', x0: -88, z0: 124, x1: -66, z1: 151, count: 14, types: ['broadleaf', 'ginkgo', 'cherry'], seed: 111 },
      { id: 'eastBelt', x0: 84.5, z0: 6, x1: 89.5, z1: 138, count: 12, types: ['ginkgo', 'broadleaf', 'cherry'], seed: 102 },
      { id: 'southEastGrove', x0: 68, z0: 124, x1: 98, z1: 151, count: 12, types: ['broadleaf', 'ginkgo', 'cherry'], seed: 112 },
      { id: 'baibaiGarden', x0: -192, z0: 58, x1: -86, z1: 151, count: 66, types: ['broadleaf', 'ginkgo', 'cherry', 'pine', 'willow'], seed: 103 },
      { id: 'eastGarden', x0: 64, z0: 64, x1: 194, z1: 151, count: 72, types: ['broadleaf', 'ginkgo', 'cherry', 'pine'], seed: 104 },
      { id: 'libraryWest', x0: -88, z0: -124, x1: -66, z1: -44, count: 12, types: ['cedar', 'pine', 'broadleaf'], seed: 105 },
      { id: 'libraryEast', x0: 64, z0: -94, x1: 88, z1: -44, count: 9, types: ['cedar', 'pine', 'broadleaf'], seed: 106 },
      { id: 'northWest', x0: -196, z0: -236, x1: -62, z1: -24, count: 46, types: ['broadleaf', 'ginkgo', 'pine', 'cherry'], seed: 107 },
      { id: 'northEast', x0: 62, z0: -236, x1: 196, z1: -132, count: 36, types: ['broadleaf', 'ginkgo', 'pine', 'cherry'], seed: 108 },
      { id: 'westOuter', x0: -196, z0: -30, x1: -146, z1: 64, count: 16, types: ['broadleaf', 'ginkgo', 'pine'], seed: 109 },
      { id: 'eastOuter', x0: 154, z0: -40, x1: 196, z1: 70, count: 12, types: ['broadleaf', 'ginkgo', 'pine'], seed: 110 }
    ],
    rows: [
      { id: 'ningxiaSouth', type: 'ginkgo', axis: 'x', fixed: 191.2, from: -228, to: 228, step: 11.5, jitter: 0.5, skip: [[-30, 30]] },
      { id: 'ningxiaNorth', type: 'ginkgo', axis: 'x', fixed: 153.2, from: -228, to: 228, step: 11.5, jitter: 0.5, skip: [[-66, 66]] },
      { id: 'entryWest', type: 'ginkgo', axis: 'z', fixed: -25.2, from: 122, to: 133, step: 11.0, jitter: 0.3, skip: [], heightScale: 0.72 },
      { id: 'entryEast', type: 'ginkgo', axis: 'z', fixed: 25.2, from: 122, to: 133, step: 11.0, jitter: 0.3, skip: [], heightScale: 0.72 }
    ],
    specials: [
      { type: 'cedar', x: -68.5, z: -42.5, scale: 1.12 },
      { type: 'cedar', x: 68.5, z: -42.5, scale: 1.12 },
      { type: 'cedar', x: -73.5, z: -25.5, scale: 0.96 },
      { type: 'cedar', x: 73.5, z: -25.5, scale: 0.96 },
      { type: 'willow', x: -132, z: 76, scale: 1.05 },
      { type: 'willow', x: -127, z: 99.5, scale: 0.98 },
      { type: 'willow', x: -111, z: 103.5, scale: 1.08 },
      { type: 'willow', x: -95, z: 101, scale: 0.95 },
      { type: 'willow', x: -88.5, z: 80, scale: 1.0 },
      { type: 'willow', x: -104, z: 69.5, scale: 0.92 }
    ],
    bushCount: 190,
    bushZones: [
      { x0: -186, z0: 60, x1: -86, z1: 148, count: 55, seed: 201 },
      { x0: 64, z0: 66, x1: 190, z1: 148, count: 50, seed: 202 },
      { x0: -84, z0: -24, x1: -62, z1: 132, count: 30, seed: 203 },
      { x0: 62, z0: 38, x1: 86, z1: 132, count: 26, seed: 204 },
      { x0: -190, z0: -230, x1: 190, z1: -132, count: 29, seed: 205 }
    ]
  },

  /* ------------------------------------------------------------------ */
  /* 道具：车辆 / 路灯 / 国旗                                            */
  /* ------------------------------------------------------------------ */
  props: {
    carColors: ['#e9e7e1', '#d9dbde', '#b8bdc3', '#8b929a', '#2b3038', '#14171b', '#8f2024', '#1f3f6b', '#55616d', '#cfc7b6', '#3d4b3f'],
    carFill: { ring: 0.6, forecourt: 0.5, east: 0.42, lowFactor: 0.68 },
    lampColor: '#ffcf8a',
    flags: [
      { x: 0, z: -19, baseY: 0.05, poleH: 13.5, w: 4.2, h: 2.8, main: true },
      { x: -46, z: -43.5, baseY: 4.03, poleH: 10.5, w: 3.2, h: 2.13, main: false },
      { x: 46, z: -43.5, baseY: 4.03, poleH: 10.5, w: 3.2, h: 2.13, main: false }
    ]
  },

  /* ------------------------------------------------------------------ */
  /* 地标标签                                                            */
  /* ------------------------------------------------------------------ */
  labels: [
    { text: '校门', sub: '宁夏路 308 号', pos: [0, 7.2, 149] },
    { text: '百卉广场', sub: 'BAIHUI SQUARE', pos: [24, 10, 92] },
    { text: '思涌泉', sub: 'SIYONG FOUNTAIN', pos: [0, 7.6, 58] },
    { text: '图书馆', sub: 'LIBRARY', pos: [0, 31.5, -58] },
    { text: '双子楼', sub: 'TWIN TOWERS', pos: [0, 77.5, -108] },
    { text: '香港回归纪念钟', sub: 'CLOCK TOWER', pos: [85.5, 29.5, 24] },
    { text: '百卉园', sub: 'BAIHUI GARDEN', pos: [-112, 9, 86] },
    { text: '博学楼', sub: '西1教', pos: [-124, 23, 10] },
    { text: '博文楼', sub: '西2教', pos: [-124, 23, 44] },
    { text: '博观楼', sub: '西3教', pos: [-124, 23, -34] },
    { text: '博知楼', sub: '西4教', pos: [-124, 23, -68] },
    { text: '博远楼', sub: '西5教', pos: [-170, 19, -34] },
    { text: '博逸楼', sub: '西6教', pos: [-170, 19, 44] },
    { text: '励行楼', sub: '西7教', pos: [-170, 19, 86] },
    { text: '办公楼', sub: '行政楼', pos: [-77, 26, -24] },
    { text: '科技馆', sub: 'SCIENCE HALL', pos: [120, 29, -24] },
    { text: '国际学术交流中心', sub: 'CONFERENCE CENTER', pos: [128, 25, 84] },
    { text: '博雅楼', sub: '基础医学楼', pos: [128, 28, 38] },
    { text: '德雅楼', sub: '艺术楼', pos: [128, 23, -64] },
    { text: '敏行楼', sub: 'MINXING', pos: [-104, 19, 116] },
    { text: '慎行楼', sub: '校医院', pos: [114, 15, 118] },
    { text: '体育馆', sub: 'GYMNASIUM', pos: [-172, 19, -90] },
    { text: '笃行楼', sub: 'DUXING', pos: [98, 19, -166] },
    { text: '浩园', sub: 'HAOYUAN', pos: [-96, 23, -168] }
  ]
};

export default CONFIG;
