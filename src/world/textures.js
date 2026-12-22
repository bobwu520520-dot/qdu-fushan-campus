import * as THREE from 'three';
import { mulberry32, range, pick, roundedRectPoints, resampleClosedPath } from './utils.js';

/* ================================================================== */
/* 基础工具                                                            */
/* ================================================================== */

export function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function toTexture(canvas, { repeat = true, srgb = true, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function speckle(ctx, w, h, colors, count, rand, rMin, rMax, aMin = 0.05, aMax = 0.16) {
  for (let i = 0; i < count; i++) {
    const c = pick(rand, colors);
    ctx.globalAlpha = range(rand, aMin, aMax);
    ctx.fillStyle = c;
    const r = range(rand, rMin, rMax);
    ctx.beginPath();
    ctx.ellipse(range(rand, 0, w), range(rand, 0, h), r, r * range(rand, 0.45, 1.0), range(rand, 0, Math.PI), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function roundRectPx(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/* ================================================================== */
/* 石材 / 铺装 / 沥青 / 草地                                            */
/* ================================================================== */

function makeStoneCanvas({ base, light, dark, seam, seed = 1, cells = 4, size = 512 }) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, size, [light, dark, base], 1400, rand, 1, 8, 0.04, 0.12);
  // 细微水渍/色差
  for (let i = 0; i < 16; i++) {
    ctx.globalAlpha = range(rand, 0.03, 0.07);
    ctx.fillStyle = pick(rand, [light, dark]);
    const r = range(rand, size * 0.05, size * 0.16);
    ctx.beginPath();
    ctx.ellipse(range(rand, 0, size), range(rand, 0, size), r, r * 0.6, range(rand, 0, 3.14), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const cell = size / cells;
  // 每块石板轻微色差
  for (let iy = 0; iy < cells; iy++) {
    for (let ix = 0; ix < cells; ix++) {
      ctx.globalAlpha = range(rand, 0.02, 0.08);
      ctx.fillStyle = pick(rand, [light, dark, base]);
      ctx.fillRect(ix * cell, iy * cell, cell, cell);
    }
  }
  ctx.globalAlpha = 1;
  // 板缝
  ctx.strokeStyle = seam;
  ctx.lineWidth = Math.max(1, size / 512) * 1.2;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  ctx.strokeStyle = light;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell + 1.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/** 棕红色花岗岩：错缝条石 + 粗颗粒结晶斑（图书馆入口凹廊、窗下墙） */
function makeGraniteBrownCanvas(seed = 15, size = 512) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#6f4335';
  ctx.fillRect(0, 0, size, size);
  // 粗颗粒结晶斑
  speckle(ctx, size, size, ['#8a5746', '#5b3529', '#9a6b58', '#4c2c22', '#7d4f40', '#a3786a'], 5200, rand, 0.6, 3.2, 0.1, 0.32);
  // 错缝条石（4 行 × 2 列 → 0.8m × 0.4m 板材）
  const rows = 8;
  const cols = 2;
  const bh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c < cols + 1; c++) {
      const x = c * bw + offset;
      ctx.globalAlpha = range(rand, 0.05, 0.16);
      ctx.fillStyle = pick(rand, ['#9a6b58', '#4c2c22', '#7d4f40', '#8a5746']);
      ctx.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(38,22,16,0.62)';
  ctx.lineWidth = Math.max(1, size / 512) * 2;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * bh);
    ctx.lineTo(size, r * bh);
    ctx.stroke();
  }
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = 0; c <= cols; c++) {
      const x = c * bw + offset;
      ctx.beginPath();
      ctx.moveTo(x, r * bh);
      ctx.lineTo(x, (r + 1) * bh);
      ctx.stroke();
    }
  }
  // 高光边
  ctx.strokeStyle = 'rgba(196,150,130,0.2)';
  ctx.lineWidth = 1;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * bh + 1.5);
    ctx.lineTo(size, r * bh + 1.5);
    ctx.stroke();
  }
  return canvas;
}

function makePavingCanvas({ base, light, dark, seam, seed = 2, cols = 4, rows = 8, size = 512 }) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = seam;
  ctx.fillRect(0, 0, size, size);
  const bw = size / cols;
  const bh = size / rows;
  const gap = Math.max(1.2, size / 512) * 1.4;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c < cols + 1; c++) {
      const x = c * bw + offset;
      const y = r * bh;
      ctx.fillStyle = base;
      ctx.fillRect(x + gap, y + gap, bw - gap * 2, bh - gap * 2);
      ctx.globalAlpha = range(rand, 0.03, 0.12);
      ctx.fillStyle = pick(rand, [light, dark]);
      ctx.fillRect(x + gap, y + gap, bw - gap * 2, bh - gap * 2);
      ctx.globalAlpha = 1;
    }
  }
  speckle(ctx, size, size, [light, dark, base], 900, rand, 0.6, 4, 0.04, 0.1);
  return canvas;
}

function makeAsphaltCanvas(seed = 3, size = 256) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#3b3f45';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, size, ['#4d525a', '#2c3035', '#5a5f66', '#33373c'], 2600, rand, 0.4, 1.8, 0.15, 0.45);
  return canvas;
}

function makeGrassCanvas(seed = 4, size = 256) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#6f8a53';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, size, ['#5f7b47', '#7c9760', '#68834d', '#8aa06c', '#54703f'], 1800, rand, 0.5, 3.2, 0.12, 0.3);
  for (let i = 0; i < 2600; i++) {
    ctx.strokeStyle = pick(rand, ['#7e9a62', '#5a7642', '#8ca66d']);
    ctx.globalAlpha = range(rand, 0.15, 0.4);
    ctx.lineWidth = 1;
    const x = range(rand, 0, size);
    const y = range(rand, 0, size);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + range(rand, -1.5, 1.5), y - range(rand, 2, 5));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/* ================================================================== */
/* 建筑立面（2 层 × 4 开间为一个贴图单元）                                */
/* ================================================================== */

/** 图书馆前坡地草坪：修剪条纹 + 草叶细纹 + 三叶草/枯黄斑块（16m 一循环，8 条 2m 宽割草带） */
function makeLawnCanvas(seed = 45, size = 512) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#6c8c4f';
  ctx.fillRect(0, 0, size, size);
  // 割草条纹（沿纹理 V 方向交替，平铺后形成南北向条带）
  const bands = 8;
  const bw = size / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(196,220,150,0.14)' : 'rgba(24,48,16,0.14)';
    ctx.fillRect(i * bw, 0, bw, size);
  }
  // 草色斑块
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = range(rand, 0.04, 0.1);
    ctx.fillStyle = pick(rand, ['#7fa05c', '#5a7a40', '#8aa868', '#4f6d38', '#9ab273']);
    const r = range(rand, size * 0.02, size * 0.09);
    ctx.beginPath();
    ctx.ellipse(range(rand, 0, size), range(rand, 0, size), r, r * range(rand, 0.5, 0.9), range(rand, 0, 3.14), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  speckle(ctx, size, size, ['#5f7b47', '#7c9760', '#68834d', '#8aa06c', '#54703f', '#93a870'], 5200, rand, 0.5, 2.4, 0.12, 0.3);
  // 草叶细线
  for (let i = 0; i < 5200; i++) {
    ctx.strokeStyle = pick(rand, ['#7e9a62', '#5a7642', '#8ca66d', '#4e6a3a', '#a1b47e']);
    ctx.globalAlpha = range(rand, 0.16, 0.42);
    ctx.lineWidth = 1;
    const x = range(rand, 0, size);
    const y = range(rand, 0, size);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + range(rand, -1.4, 1.4), y - range(rand, 2, 5.5));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function makeFacadeSet(style, seed, anisotropy) {
  const cfg = {
    ochre: {
      wall: '#c89652', wallLight: '#d8a862', wallDark: '#b58443',
      glassTop: '#5b7188', glassBottom: '#2a3746', frame: '#e6d7bb', sill: '#a6783d', mullion: '#d9c8a8'
    },
    cream: {
      wall: '#d8cfbd', wallLight: '#e7dfcf', wallDark: '#c6bba6',
      glassTop: '#566b82', glassBottom: '#283544', frame: '#f0ebe0', sill: '#b7ab96', mullion: '#e2dbcd'
    },
    gray: {
      wall: '#aeb3b8', wallLight: '#c0c5c9', wallDark: '#9aa0a6',
      glassTop: '#4d6279', glassBottom: '#24313f', frame: '#e3e6e8', sill: '#8e9499', mullion: '#d5d9dc'
    }
  }[style];
  const cols = 4;
  const rows = 2;
  const size = 512;
  const cw = size / cols;
  const ch = size / rows;
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = cfg.wall;
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, size, [cfg.wallLight, cfg.wallDark], 700, rand, 1, 6, 0.06, 0.16);
  // 楼层腰线
  for (let r = 0; r <= rows; r++) {
    ctx.fillStyle = cfg.wallDark;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, r * ch - 2, size, 4);
    ctx.globalAlpha = 1;
  }
  // 竖向壁柱阴影
  for (let c = 0; c <= cols; c++) {
    ctx.fillStyle = cfg.wallLight;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(c * cw - 2, 0, 4, size);
    ctx.globalAlpha = 1;
  }

  const { canvas: eCanvas, ctx: ectx } = createCanvas(size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const litRand = mulberry32(seed * 7 + 13);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * 0.2;
      const wy = r * ch + ch * 0.24;
      const ww = cw * 0.6;
      const wh = ch * 0.5;
      // 窗框
      ctx.fillStyle = cfg.frame;
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      // 玻璃
      const grad = ctx.createLinearGradient(0, wy, 0, wy + wh);
      grad.addColorStop(0, cfg.glassTop);
      grad.addColorStop(1, cfg.glassBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);
      // 反射高光
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#d7e8fa';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.08, wy + wh * 0.1);
      ctx.lineTo(wx + ww * 0.52, wy + wh * 0.1);
      ctx.lineTo(wx + ww * 0.22, wy + wh * 0.9);
      ctx.lineTo(wx + ww * 0.08, wy + wh * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      // 中梃
      ctx.fillStyle = cfg.mullion;
      ctx.fillRect(wx + ww * 0.5 - 1.6, wy, 3.2, wh);
      ctx.fillRect(wx, wy + wh * 0.46 - 1.4, ww, 2.8);
      // 窗台
      ctx.fillStyle = cfg.sill;
      ctx.fillRect(wx - 6, wy + wh + 4, ww + 12, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(wx - 4, wy + wh + 8, ww + 8, 3);

      // 夜景亮窗
      if (litRand() < 0.18) {
        const warm = litRand() < 0.82;
        const col = warm ? pick(litRand, ['#ffd693', '#ffe2ae', '#ffc978']) : '#cfe2ff';
        const eg = ectx.createLinearGradient(0, wy, 0, wy + wh);
        eg.addColorStop(0, col);
        eg.addColorStop(1, warm ? '#c98f4a' : '#9fb9df');
        ectx.fillStyle = eg;
        ectx.globalAlpha = range(litRand, 0.72, 1.0);
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        ectx.globalAlpha = 1;
      }
    }
  }

  return {
    map: toTexture(canvas, { repeat: true, anisotropy }),
    emissive: toTexture(eCanvas, { repeat: true, anisotropy })
  };
}

/* ================================================================== */
/* 双子楼 / 图书馆玻璃幕墙                                              */
/* ================================================================== */

function makeTowerGlassSet(cols, floors, seed, anisotropy) {
  const W = 1024;
  const H = 1536;
  const cw = W / cols;
  const ch = H / floors;
  const rand = mulberry32(seed);
  const { canvas, ctx } = createCanvas(W, H);

  // 蓝色反射玻璃：上亮下深的天光渐变
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#3e6ea6');
  bg.addColorStop(0.36, '#274c7a');
  bg.addColorStop(0.72, '#1b3557');
  bg.addColorStop(1, '#142840');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 每格玻璃的色差（蓝玻璃 + 少量室内暗色）
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      ctx.globalAlpha = range(rand, 0.08, 0.24);
      ctx.fillStyle = pick(rand, ['#6493c8', '#12263e', '#355f90', '#22416a', '#7ba6d4', '#182e4a']);
      ctx.fillRect(c * cw, f * ch, cw, ch);
      // 玻璃竖向反光（每格左亮右暗）
      const g = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      g.addColorStop(0, 'rgba(190,220,248,0.16)');
      g.addColorStop(0.45, 'rgba(190,220,248,0.0)');
      g.addColorStop(1, 'rgba(6,14,26,0.22)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(c * cw, f * ch, cw, ch);
    }
  }
  ctx.globalAlpha = 1;

  // 斜向天光反射带（云与天空的高光）
  for (let i = 0; i < 6; i++) {
    const x0 = range(rand, -W * 0.5, W);
    const bw = range(rand, W * 0.07, W * 0.24);
    const g = ctx.createLinearGradient(x0, 0, x0 + bw, 0);
    g.addColorStop(0, 'rgba(200,226,250,0)');
    g.addColorStop(0.5, `rgba(206,230,252,${range(rand, 0.08, 0.2)})`);
    g.addColorStop(1, 'rgba(200,226,250,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + bw, 0);
    ctx.lineTo(x0 + bw - H * 0.3, H);
    ctx.lineTo(x0 - H * 0.3, H);
    ctx.closePath();
    ctx.fill();
  }

  // 层间窗槛墙（每层顶部 18% 略浅的蓝灰带）+ 楼层横线
  for (let f = 0; f < floors; f++) {
    ctx.fillStyle = 'rgba(58,86,120,0.55)';
    ctx.fillRect(0, f * ch, W, ch * 0.16);
    ctx.fillStyle = 'rgba(150,180,212,0.32)';
    ctx.fillRect(0, f * ch + ch * 0.16, W, Math.max(1.5, ch * 0.025));
  }
  ctx.strokeStyle = 'rgba(8,14,24,0.6)';
  ctx.lineWidth = 2.5;
  for (let f = 0; f <= floors; f++) {
    ctx.beginPath();
    ctx.moveTo(0, f * ch);
    ctx.lineTo(W, f * ch);
    ctx.stroke();
  }
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, H);
    ctx.stroke();
  }

  // 夜景自发光贴图
  const { canvas: eCanvas, ctx: ectx } = createCanvas(W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);
  const litRand = mulberry32(seed * 11 + 5);
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      if (litRand() < 0.17) {
        const cool = litRand() < 0.14;
        const col = cool ? '#d6e6ff' : pick(litRand, ['#ffd596', '#ffe0ad', '#ffca7c', '#fff0cf']);
        const x = c * cw + cw * 0.14;
        const y = f * ch + ch * 0.2;
        const w = cw * 0.72;
        const h = ch * 0.68;
        const g = ectx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, col);
        g.addColorStop(1, cool ? '#93b2de' : '#c48c49');
        ectx.globalAlpha = range(litRand, 0.65, 1.0);
        ectx.fillStyle = g;
        ectx.fillRect(x, y, w, h);
      }
    }
  }
  ectx.globalAlpha = 1;

  return {
    map: toTexture(canvas, { repeat: true, anisotropy }),
    emissive: toTexture(eCanvas, { repeat: true, anisotropy })
  };
}

function makeGlassWallSet(seed, anisotropy) {
  const W = 768;
  const H = 384;
  const cols = 4;
  const rows = 2;
  const rand = mulberry32(seed);
  const { canvas, ctx } = createCanvas(W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#5c8ec6');
  bg.addColorStop(0.55, '#2f5582');
  bg.addColorStop(1, '#1a304c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c * W) / cols;
      const y = (r * H) / rows;
      const w = W / cols;
      const h = H / rows;
      ctx.fillStyle = `rgba(${Math.floor(range(rand, 60, 120))},${Math.floor(range(rand, 100, 150))},${Math.floor(range(rand, 150, 200))},0.3)`;
      ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
      // 斜向反光
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 6, y + 6, w - 12, h - 12);
      ctx.clip();
      ctx.fillStyle = 'rgba(214,234,252,0.2)';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.1, y);
      ctx.lineTo(x + w * 0.42, y);
      ctx.lineTo(x + w * 0.05, y + h);
      ctx.lineTo(x - w * 0.2, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // 深色铝合金窗框
      ctx.strokeStyle = 'rgba(16,22,30,0.92)';
      ctx.lineWidth = 7;
      ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    }
  }
  // 横梃
  ctx.fillStyle = 'rgba(16,22,30,0.85)';
  ctx.fillRect(0, H * 0.5 - 3, W, 6);

  const { canvas: eCanvas, ctx: ectx } = createCanvas(W, H);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, W, H);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rand() < 0.42) {
        const x = (c * W) / cols + 10;
        const y = (r * H) / rows + 10;
        const w = W / cols - 20;
        const h = H / rows - 20;
        const g = ectx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, '#ffe2b0');
        g.addColorStop(1, '#c48b46');
        ectx.fillStyle = g;
        ectx.globalAlpha = range(rand, 0.55, 0.95);
        ectx.fillRect(x, y, w, h);
      }
    }
  }
  ectx.globalAlpha = 1;
  return {
    map: toTexture(canvas, { repeat: true, anisotropy }),
    emissive: toTexture(eCanvas, { repeat: true, anisotropy })
  };
}

/* ================================================================== */
/* 校门字牌 / 校徽 / 图书馆竖牌                                         */
/* ================================================================== */

function makeGateAtlas(anisotropy) {
  const panelW = 256;
  const panelH = 416;
  const { canvas, ctx } = createCanvas(panelW * 4, panelH);
  const chars = ['青', '岛', '大', '学'];
  const rand = mulberry32(88);
  chars.forEach((ch, i) => {
    const ox = i * panelW;
    const g = ctx.createLinearGradient(ox, 0, ox + panelW, panelH);
    g.addColorStop(0, '#1a1d22');
    g.addColorStop(0.5, '#111317');
    g.addColorStop(1, '#191c21');
    ctx.fillStyle = g;
    ctx.fillRect(ox, 0, panelW, panelH);
    // 花岗岩颗粒
    for (let k = 0; k < 900; k++) {
      ctx.globalAlpha = range(rand, 0.06, 0.3);
      ctx.fillStyle = pick(rand, ['#4a5058', '#0a0b0d', '#5d646d', '#2c3138']);
      const r = range(rand, 0.5, 2.2);
      ctx.fillRect(ox + range(rand, 0, panelW), range(rand, 0, panelH), r, r);
    }
    ctx.globalAlpha = 1;
    // 金色大字
    const gg = ctx.createLinearGradient(0, 80, 0, 350);
    gg.addColorStop(0, '#fff0bb');
    gg.addColorStop(0.35, '#e8c572');
    gg.addColorStop(0.65, '#c08c36');
    gg.addColorStop(1, '#f6dc96');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 220px "STXingkai", "KaiTi", "STKaiti", "SimSun", "Microsoft YaHei", serif';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = gg;
    ctx.fillText(ch, ox + panelW / 2, panelH * 0.51);
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,246,210,0.45)';
    ctx.strokeText(ch, ox + panelW / 2, panelH * 0.51);
    // 面板内描边
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 3;
    ctx.strokeRect(ox + 8, 8, panelW - 16, panelH - 16);
  });
  return toTexture(canvas, { repeat: false, anisotropy });
}

function drawStar(ctx, cx, cy, r, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.382;
    const a = -Math.PI / 2 + rotation + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function makeEmblemTexture(anisotropy) {
  const { canvas, ctx } = createCanvas(256, 256);
  const c = 128;
  // 外环
  ctx.beginPath();
  ctx.arc(c, c, 118, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(14,20,28,0.92)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#d9b66b';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, 98, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(217,182,107,0.8)';
  ctx.stroke();
  // 中心文字
  ctx.fillStyle = '#e6c67d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 78px "STKaiti", "KaiTi", "SimSun", serif';
  ctx.fillText('青大', c, c - 6);
  ctx.font = '600 19px Georgia, serif';
  ctx.fillStyle = 'rgba(230,198,125,0.9)';
  ctx.fillText('QINGDAO UNIVERSITY', c, c + 60);
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText('1909', c, c + 86);
  // 顶部小字
  ctx.font = '600 22px "SimHei", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#e6c67d';
  ctx.fillText('青岛大学', c, c - 74);
  return toTexture(canvas, { repeat: false, anisotropy });
}

function makeLibrarySignTexture(text, anisotropy) {
  const W = 200;
  const H = 1024;
  const { canvas, ctx } = createCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const chars = [...text];
  const step = H / chars.length;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 150px "STKaiti", "KaiTi", "SimSun", "Microsoft YaHei", serif';
  chars.forEach((ch, i) => {
    const cy = step * (i + 0.5);
    const g = ctx.createLinearGradient(0, cy - 70, 0, cy + 70);
    g.addColorStop(0, '#f6e4b6');
    g.addColorStop(0.45, '#cfa455');
    g.addColorStop(1, '#8f6a2f');
    ctx.save();
    ctx.shadowColor = 'rgba(60,40,10,0.6)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = g;
    ctx.fillText(ch, W / 2, cy);
    ctx.restore();
  });
  return toTexture(canvas, { repeat: false, anisotropy });
}

/** 图书馆端楼题字“明德博学 守正出奇”：2 列 × 4 行，自右向左竖排（右列“德学正奇”，左列“明博守出”） */
function makeMottoTexture(text, anisotropy) {
  const W = 512;
  const H = 1024;
  const { canvas, ctx } = createCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const chars = [...text]; // 明 德 博 学 守 正 出 奇
  const rows = 4;
  const cols = 2;
  const cellW = W / cols;
  const cellH = H / rows;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 168px "STKaiti", "KaiTi", "SimSun", "Microsoft YaHei", serif';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // 每行两字：左列取偶数下标（明/博/守/出），右列取奇数下标（德/学/正/奇）
      const ch = chars[r * 2 + c];
      if (!ch) continue;
      const cx = (c + 0.5) * cellW;
      const cy = (r + 0.5) * cellH;
      const g = ctx.createLinearGradient(0, cy - 80, 0, cy + 80);
      g.addColorStop(0, '#f6e4b6');
      g.addColorStop(0.45, '#cfa455');
      g.addColorStop(1, '#8f6a2f');
      ctx.save();
      ctx.shadowColor = 'rgba(60,40,10,0.6)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = g;
      ctx.fillText(ch, cx, cy);
      ctx.restore();
    }
  }
  return toTexture(canvas, { repeat: false, anisotropy });
}

/* ================================================================== */
/* 钟面（可随时间重绘）                                                 */
/* ================================================================== */

export function drawClockFace(canvas, hours) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const c = W / 2;
  ctx.clearRect(0, 0, W, H);
  // 底盘
  const bg = ctx.createRadialGradient(c, c, 10, c, c, c);
  bg.addColorStop(0, '#fbf7ea');
  bg.addColorStop(0.82, '#efe8d6');
  bg.addColorStop(1, '#d8cfb8');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(c, c, c - 4, 0, Math.PI * 2);
  ctx.fill();
  // 外圈
  ctx.lineWidth = W * 0.055;
  ctx.strokeStyle = '#1d2a33';
  ctx.beginPath();
  ctx.arc(c, c, c - W * 0.055, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(190,150,80,0.9)';
  ctx.beginPath();
  ctx.arc(c, c, c - W * 0.1, 0, Math.PI * 2);
  ctx.stroke();
  // 刻度
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const major = i % 5 === 0;
    const r0 = c - W * (major ? 0.145 : 0.125);
    const r1 = c - W * 0.105;
    ctx.strokeStyle = major ? '#1e2a33' : 'rgba(30,42,51,0.55)';
    ctx.lineWidth = major ? W * 0.018 : W * 0.007;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.stroke();
  }
  // 数字 12 / 3 / 6 / 9
  ctx.fillStyle = '#1c2830';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(W * 0.115)}px Georgia, "Times New Roman", serif`;
  const nums = [
    [12, 0],
    [3, Math.PI / 2],
    [6, Math.PI],
    [9, -Math.PI / 2]
  ];
  for (const [n, a] of nums) {
    const rr = c - W * 0.245;
    ctx.fillText(String(n), c + Math.cos(a) * rr, c + Math.sin(a) * rr + 2);
  }
  // 小字
  ctx.font = `600 ${Math.round(W * 0.06)}px "STKaiti", "KaiTi", "SimSun", serif`;
  ctx.fillStyle = 'rgba(40,55,66,0.75)';
  ctx.fillText('青岛大学', c, c + W * 0.17);

  // 指针
  const h = ((hours % 12) + 12) % 12;
  const m = (hours % 1) * 60;
  const hourA = ((h + m / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const minA = (m / 60) * Math.PI * 2 - Math.PI / 2;
  const hand = (angle, len, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c - Math.cos(angle) * len * 0.12, c - Math.sin(angle) * len * 0.12);
    ctx.lineTo(c + Math.cos(angle) * len, c + Math.sin(angle) * len);
    ctx.stroke();
  };
  hand(hourA, W * 0.23, W * 0.042, '#1b252d');
  hand(minA, W * 0.33, W * 0.026, '#1b252d');
  ctx.fillStyle = '#c69a4b';
  ctx.beginPath();
  ctx.arc(c, c, W * 0.038, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b252d';
  ctx.beginPath();
  ctx.arc(c, c, W * 0.018, 0, Math.PI * 2);
  ctx.fill();
}

function makeClockTexture(anisotropy) {
  const { canvas } = createCanvas(256, 256);
  drawClockFace(canvas, 16.5);
  const tex = toTexture(canvas, { repeat: false, anisotropy });
  tex.userData = { canvas };
  return tex;
}

/* ================================================================== */
/* 国旗 / 光晕 / 粒子                                                  */
/* ================================================================== */

function makeFlagTexture(anisotropy) {
  const W = 300;
  const H = 200;
  const { canvas, ctx } = createCanvas(W, H);
  ctx.fillStyle = '#de2910';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffde00';
  drawStar(ctx, 50, 50, 30, 0);
  const small = [
    [100, 20],
    [120, 40],
    [120, 70],
    [100, 90]
  ];
  for (const [sx, sy] of small) {
    const angleToBig = Math.atan2(50 - sy, 50 - sx);
    drawStar(ctx, sx, sy, 10, angleToBig + Math.PI / 2);
  }
  return toTexture(canvas, { repeat: false, anisotropy });
}

function makeGlowTexture(anisotropy) {
  const { canvas, ctx } = createCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(canvas, { repeat: false, anisotropy: 1 });
}

function makeParticleTexture(type) {
  const { canvas, ctx } = createCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  if (type === 'petal') {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.92)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(32, 32);
    ctx.rotate(-0.6);
    ctx.beginPath();
    ctx.ellipse(0, 0, 25, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (type === 'leaf') {
    ctx.fillStyle = 'rgba(255,255,255,0.98)';
    ctx.save();
    ctx.translate(32, 34);
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.quadraticCurveTo(-30, 8, -24, -16);
    ctx.quadraticCurveTo(-8, -6, 0, 2);
    ctx.quadraticCurveTo(8, -6, 24, -16);
    ctx.quadraticCurveTo(30, 8, 0, 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(0, 31);
    ctx.stroke();
    ctx.restore();
  } else if (type === 'snow') {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22);
      ctx.stroke();
    }
  } else {
    // pollen
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 26);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(canvas, { repeat: false, anisotropy: 1 });
}

/* ================================================================== */
/* 校园场地总图（2048 / 1024）                                          */
/* ================================================================== */

function makeSiteCanvas(config, size) {
  const S = config.world.site;
  const L = config.layout;
  const W = S.xMax - S.xMin;
  const D = S.zMax - S.zMin;
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(20240917);

  const X = (x) => ((x - S.xMin) / W) * size;
  const Z = (z) => ((z - S.zMin) / D) * size;
  const SX = (m) => (m / W) * size;
  const SZ = (m) => (m / D) * size;
  const SM = (m) => ((m / W + m / D) * 0.5) * size;

  const rect = (x0, z0, x1, z1, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(X(x0), Z(z0), X(x1) - X(x0), Z(z1) - Z(z0));
  };
  const circle = (x, z, r, color, fill = true, lineW = 0) => {
    ctx.beginPath();
    ctx.ellipse(X(x), Z(z), SX(r), SZ(r), 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  };
  const line = (x0, z0, x1, z1, widthM, color, dash = null) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = SM(widthM);
    ctx.lineCap = 'butt';
    if (dash) ctx.setLineDash([SM(dash[0]), SM(dash[1])]);
    ctx.beginPath();
    ctx.moveTo(X(x0), Z(z0));
    ctx.lineTo(X(x1), Z(z1));
    ctx.stroke();
    ctx.restore();
  };
  const roundedWorld = (cx, cz, w, d, r, color, mode = 'fill', widthM = 1) => {
    const x = X(cx - w / 2);
    const y = Z(cz - d / 2);
    const pw = SX(w);
    const ph = SZ(d);
    const pr = SM(r);
    roundRectPx(ctx, x, y, pw, ph, pr);
    if (mode === 'fill') {
      ctx.fillStyle = color;
      ctx.fill();
    } else if (mode === 'stroke') {
      ctx.strokeStyle = color;
      ctx.lineWidth = SM(widthM);
      ctx.stroke();
    }
  };
  const smoothWorld = (pts, widthM, color, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = SM(widthM);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const p = pts.map(([x, z]) => [X(x), Z(z)]);
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2;
      const my = (p[i][1] + p[i + 1][1]) / 2;
      ctx.quadraticCurveTo(p[i][0], p[i][1], mx, my);
    }
    const last = p[p.length - 1];
    ctx.lineTo(last[0], last[1]);
    ctx.stroke();
    ctx.restore();
  };
  const gridPattern = (x0, z0, x1, z1, step, color, widthM = 0.08, alpha = 0.3) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = SM(widthM);
    for (let x = x0; x <= x1; x += step) {
      ctx.beginPath();
      ctx.moveTo(X(x), Z(z0));
      ctx.lineTo(X(x), Z(z1));
      ctx.stroke();
    }
    for (let z = z0; z <= z1; z += step) {
      ctx.beginPath();
      ctx.moveTo(X(x0), Z(z));
      ctx.lineTo(X(x1), Z(z));
      ctx.stroke();
    }
    ctx.restore();
  };

  /* ---------- 1. 基底：城市 + 校园草地 ---------- */
  ctx.fillStyle = '#868981';
  ctx.fillRect(0, 0, size, size);
  // 城市地面噪点
  speckle(ctx, size, size, ['#7a7e76', '#91948c', '#6f756d', '#9a9b93'], 1800, rand, 2, 14, 0.08, 0.2);
  // 校园草地
  const campus = { x0: -198, z0: -255, x1: 198, z1: 156 };
  ctx.fillStyle = '#73895b';
  ctx.fillRect(X(campus.x0), Z(campus.z0), X(campus.x1) - X(campus.x0), Z(campus.z1) - Z(campus.z0));
  // 草地色块
  for (let i = 0; i < 5200; i++) {
    const x = range(rand, campus.x0, campus.x1);
    const z = range(rand, campus.z0, campus.z1);
    const r = range(rand, 1.2, 7.5);
    ctx.globalAlpha = range(rand, 0.05, 0.18);
    ctx.fillStyle = pick(rand, ['#688050', '#7e9565', '#5e7647', '#889d6e', '#6d8654', '#97a877']);
    ctx.beginPath();
    ctx.ellipse(X(x), Z(z), SX(r), SZ(r * range(rand, 0.6, 1.2)), range(rand, 0, 3.14), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 校园外围绿带/树林底色（百卉园、东花园）
  ctx.globalAlpha = 0.55;
  circle(-112, 88, 40, '#5f764c', true);
  ctx.beginPath();
  ctx.ellipse(X(-112), Z(88), SX(42), SZ(34), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(X(124), Z(108), SX(58), SZ(40), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // 补充细碎草点
  for (let i = 0; i < 7000; i++) {
    const x = range(rand, campus.x0, campus.x1);
    const z = range(rand, campus.z0, campus.z1);
    ctx.globalAlpha = range(rand, 0.06, 0.22);
    ctx.fillStyle = pick(rand, ['#8aa26f', '#5d7547', '#9aad7c', '#667f4e']);
    ctx.fillRect(X(x), Z(z), SX(range(rand, 0.25, 0.7)), SZ(range(rand, 0.25, 0.7)));
  }
  ctx.globalAlpha = 1;

  /* ---------- 2. 城市街区底纹（仅限校园范围之外） ---------- */
  for (let i = 0; i < 520; i++) {
    const side = i % 4;
    let x;
    let z;
    if (side === 0) {
      x = range(rand, -238, -200);
      z = range(rand, -298, 156);
    } else if (side === 1) {
      x = range(rand, 200, 238);
      z = range(rand, -298, 156);
    } else if (side === 2) {
      x = range(rand, -238, 238);
      z = range(rand, -298, -257);
    } else {
      x = range(rand, -238, 238);
      z = range(rand, 192, 238);
    }
    ctx.globalAlpha = range(rand, 0.12, 0.3);
    ctx.fillStyle = pick(rand, ['#7a7e76', '#989a92', '#6c736a', '#a3a299']);
    ctx.fillRect(X(x), Z(z), SX(range(rand, 5, 16)), SZ(range(rand, 4, 12)));
  }
  ctx.globalAlpha = 1;

  /* ---------- 3. 校园道路网 ---------- */
  const roads = L.roads;
  for (const r of roads) {
    if (r.style === 'parking') continue;
    // 人行道边带
    rect(r.x0 - 2.2, r.z0 - 2.2, r.x1 + 2.2, r.z1 + 2.2, '#b9b4a7');
    rect(r.x0, r.z0, r.x1, r.z1, r.style === 'service' ? '#4a4e54' : '#3b4046');
    // 路缘阴影
    ctx.globalAlpha = 0.35;
    rect(r.x0, r.z0, r.x1, r.z0 + 0.35, '#23272c');
    rect(r.x0, r.z1 - 0.35, r.x1, r.z1, '#23272c');
    ctx.globalAlpha = 1;
    // 标线
    const horiz = r.x1 - r.x0 > r.z1 - r.z0;
    const midZ = (r.z0 + r.z1) / 2;
    const midX = (r.x0 + r.x1) / 2;
    if (r.style === 'campus') {
      if (horiz) line(r.x0 + 2, midZ, r.x1 - 2, midZ, 0.16, 'rgba(240,236,220,0.62)', [3.2, 4.2]);
      else line(midX, r.z0 + 2, midX, r.z1 - 2, 0.16, 'rgba(240,236,220,0.62)', [3.2, 4.2]);
    } else if (r.style === 'service') {
      if (horiz) line(r.x0 + 2, midZ, r.x1 - 2, midZ, 0.14, 'rgba(240,236,220,0.4)', [2.2, 4.2]);
      else line(midX, r.z0 + 2, midX, r.z1 - 2, 0.14, 'rgba(240,236,220,0.4)', [2.2, 4.2]);
    }
  }

  /* ---------- 4. 宁夏路（南侧城市主干道） ---------- */
  const NZ0 = 158;
  const NZ1 = 184;
  rect(S.xMin, NZ0 - 4.5, S.xMax, NZ0, '#bdb7a9');
  rect(S.xMin, NZ1, S.xMax, NZ1 + 6, '#bdb7a9');
  gridPattern(S.xMin, NZ0 - 4.5, S.xMax, NZ0, 2.4, '#9d978a', 0.08, 0.5);
  gridPattern(S.xMin, NZ1, S.xMax, NZ1 + 6, 2.4, '#9d978a', 0.08, 0.5);
  rect(S.xMin, NZ0, S.xMax, NZ1, '#3a3f45');
  // 路面颗粒
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = range(rand, 0.04, 0.1);
    ctx.fillStyle = pick(rand, ['#565b62', '#2a2e33']);
    ctx.fillRect(X(range(rand, S.xMin, S.xMax)), Z(range(rand, NZ0, NZ1)), SX(range(rand, 0.3, 1.2)), SZ(range(rand, 0.15, 0.4)));
  }
  ctx.globalAlpha = 1;
  // 中央双黄线
  line(S.xMin, 170.85, S.xMax, 170.85, 0.16, '#d9b64c');
  line(S.xMin, 171.35, S.xMax, 171.35, 0.16, '#d9b64c');
  // 车道虚线
  for (const z of [163.5, 167.2, 175.0, 178.7]) {
    line(S.xMin, z, S.xMax, z, 0.14, 'rgba(240,240,235,0.72)', [3.4, 4.8]);
  }
  // 边线
  line(S.xMin, NZ0 + 0.55, S.xMax, NZ0 + 0.55, 0.16, 'rgba(240,240,235,0.72)');
  line(S.xMin, NZ1 - 0.55, S.xMax, NZ1 - 0.55, 0.16, 'rgba(240,240,235,0.72)');
  // 校门正前斑马线
  for (let x = -5.4; x <= 5.4; x += 1.08) {
    rect(x - 0.27, NZ0 + 0.9, x + 0.27, NZ1 - 0.9, 'rgba(238,236,226,0.86)');
  }
  // 停止线
  rect(-7.2, 168.2, -0.4, 168.65, 'rgba(238,236,226,0.8)');
  rect(0.4, 173.5, 7.2, 173.95, 'rgba(238,236,226,0.8)');

  /* ---------- 5. 校门与入口前广场 ---------- */
  const F = L.gate.forecourt;
  rect(F.halfW * -1, F.z0, F.halfW, F.z1, '#c9bfae');
  gridPattern(-F.halfW, F.z0, F.halfW, F.z1, 3.0, '#a99f8e', 0.09, 0.55);
  // 中轴步道
  rect(-L.gate.promenade.halfW, L.gate.promenade.z0, L.gate.promenade.halfW, L.gate.promenade.z1, '#ddd3c2');
  line(-L.gate.promenade.halfW - 0.45, 114, -L.gate.promenade.halfW - 0.45, 150, 0.28, '#8c8272');
  line(L.gate.promenade.halfW + 0.45, 114, L.gate.promenade.halfW + 0.45, 150, 0.28, '#8c8272');
  // 中央深色装饰带
  rect(-0.35, 115, 0.35, 149, '#b3a792');
  // 车行道（两条）
  const EL = L.gate.entryLane;
  rect(EL.x0, 114, EL.x1, 157, '#3c4147');
  rect(-EL.x1, 114, -EL.x0, 157, '#3c4147');
  line(EL.x0 + 0.3, 114, EL.x0 + 0.3, 154, 0.14, 'rgba(240,236,220,0.6)');
  line(EL.x1 - 0.3, 114, EL.x1 - 0.3, 154, 0.14, 'rgba(240,236,220,0.6)');
  line(-EL.x0 - 0.3, 114, -EL.x0 - 0.3, 154, 0.14, 'rgba(240,236,220,0.6)');
  line(-EL.x1 + 0.3, 114, -EL.x1 + 0.3, 154, 0.14, 'rgba(240,236,220,0.6)');
  // 人行横道（入口广场南端）
  for (let x = -17.2; x <= 17.2; x += 1.2) {
    if (Math.abs(x) < 3.9) continue;
    if (Math.abs(x) > 8.0 && Math.abs(x) < 9.2) continue;
    rect(x - 0.3, 150.2, x + 0.3, 153.6, 'rgba(238,236,226,0.78)');
  }
  // 入口两侧绿化带（车位/绿篱）
  rect(-F.halfW, 114, -EL.x1 - 0.6, 150, '#6d8555');
  rect(EL.x1 + 0.6, 114, F.halfW, 150, '#6d8555');
  // 门房铺装
  const GH = L.gate.gatehouse;
  roundedWorld(GH.x, GH.z, GH.w + 4, GH.d + 4, 2, '#beb4a3', 'fill');
  roundedWorld(-GH.x, GH.z, GH.w + 4, GH.d + 4, 2, '#beb4a3', 'fill');

  /* ---------- 6. 百卉广场环路、停车场、铺装基底 ---------- */
  const loop = L.plaza.loopRoad;
  // 外圈人行道
  roundedWorld(0, loop.centerZ, loop.w + 27, loop.d + 27, loop.r + 13.5, '#b9b3a6', 'stroke', 3.0);
  // 外侧停车带
  roundedWorld(0, loop.centerZ, loop.w + loop.parkingOffset * 2, loop.d + loop.parkingOffset * 2, loop.r + loop.parkingOffset, '#444950', 'stroke', loop.parkingWidth);
  // 主环路
  roundedWorld(0, loop.centerZ, loop.w, loop.d, loop.r, '#383c42', 'stroke', loop.width);
  // 路缘线
  roundedWorld(0, loop.centerZ, loop.w - loop.width - 0.6, loop.d - loop.width - 0.6, loop.r - loop.width / 2, 'rgba(235,232,222,0.55)', 'stroke', 0.16);
  // 车道中线
  const loopLinePts = resampleClosedPath(roundedRectPoints(0, loop.centerZ, loop.w - 0.5, loop.d - 0.5, loop.r - 0.25, 8), 5.2);
  ctx.save();
  ctx.strokeStyle = 'rgba(240,236,222,0.5)';
  ctx.lineWidth = SM(0.15);
  ctx.setLineDash([SM(2.6), SM(3.0)]);
  ctx.beginPath();
  loopLinePts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(X(p.x), Z(p.z));
    else ctx.lineTo(X(p.x), Z(p.z));
  });
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // 停车位线（沿外圈停车带）
  const bayPts = resampleClosedPath(roundedRectPoints(0, loop.centerZ, loop.w, loop.d, loop.r, 10), loop.bayStep, 0.9);
  ctx.save();
  ctx.strokeStyle = 'rgba(236,234,224,0.62)';
  ctx.lineWidth = SM(0.12);
  for (const p of bayPts) {
    // 避开入口及广场东西通道口
    if (p.z > 111 && Math.abs(p.x) < 30) continue;
    if (p.z < 2) continue;
    if (Math.abs(p.z - 58) < 5.5 && Math.abs(Math.abs(p.x) - 72) < 5.5) continue;
    const x0 = p.x + p.nx * 5.65;
    const z0 = p.z + p.nz * 5.65;
    const x1 = p.x + p.nx * 10.75;
    const z1 = p.z + p.nz * 10.75;
    ctx.beginPath();
    ctx.moveTo(X(x0), Z(z0));
    ctx.lineTo(X(x1), Z(z1));
    ctx.stroke();
  }
  ctx.restore();

  // 内圈人行铺装底
  roundedWorld(0, loop.centerZ, loop.w - loop.width - 1.2, loop.d - loop.width - 1.2, loop.r - loop.width / 2 + 0.6, '#c9bfad', 'fill');
  gridPattern(-64, -4, 64, 120, 4.0, '#b3a896', 0.08, 0.28);

  // 百卉广场铺装 & 花坛底
  roundedWorld(0, L.plaza.centerZ, L.plaza.outerWalk.w, L.plaza.outerWalk.d, L.plaza.outerWalk.r, '#d2c8b6', 'fill');
  const P = L.plaza.parterre;
  roundedWorld(0, L.plaza.centerZ, P.halfWidth * 2 - 1, 113, 15, '#5c6a47', 'fill');
  // 花坛外围环形人行道（底色，3D 步道叠加）
  roundedWorld(0, L.plaza.centerZ, L.plaza.outerWalk.w - 2, L.plaza.outerWalk.d - 2, L.plaza.outerWalk.r - 1, '#d6ccba', 'fill');
  roundedWorld(0, L.plaza.centerZ, P.halfWidth * 2 + 0.6, 112.4, 15, '#586742', 'fill');
  // 中心圆广场
  circle(0, L.plaza.centerZ, L.plaza.circle.radius + 0.6, '#d8cebc', true);
  for (const rr of L.plaza.circle.rings) circle(0, L.plaza.centerZ, rr, '#a79c89', false, SM(0.32));
  for (let i = 0; i < L.plaza.circle.radialCount; i++) {
    const a = (i / L.plaza.circle.radialCount) * Math.PI * 2;
    const r0 = L.plaza.circle.rings[0] + 0.3;
    const r1 = L.plaza.circle.rings[1] - 0.3;
    line(Math.cos(a) * r0, L.plaza.centerZ + Math.sin(a) * r0, Math.cos(a) * r1, L.plaza.centerZ + Math.sin(a) * r1, 0.22, '#a79c89');
  }
  circle(0, L.plaza.centerZ, L.plaza.circle.radius + 0.2, '#9d927f', false, SM(0.32));

  // 中轴步道（南段 + 北段）
  const pa = L.plaza.paths.axisSouth;
  rect(-pa.w / 2, pa.z0, pa.w / 2, pa.z1, '#ded4c2');
  line(-pa.w / 2 - 0.25, pa.z0, -pa.w / 2 - 0.25, pa.z1, 0.22, '#978c7a');
  line(pa.w / 2 + 0.25, pa.z0, pa.w / 2 + 0.25, pa.z1, 0.22, '#978c7a');
  const pn = L.plaza.paths.axisNorth;
  rect(-pn.w / 2, pn.z0, pn.w / 2, pn.z1, '#ded4c2');
  line(-pn.w / 2 - 0.25, pn.z0, -pn.w / 2 - 0.25, pn.z1, 0.22, '#978c7a');
  line(pn.w / 2 + 0.25, pn.z0, pn.w / 2 + 0.25, pn.z1, 0.22, '#978c7a');
  // 东西通道
  const pw = L.plaza.paths;
  rect(-pw.sideX1, pw.sideY - pw.sideW / 2, -pw.sideX0, pw.sideY + pw.sideW / 2, '#ded4c2');
  rect(pw.sideX0, pw.sideY - pw.sideW / 2, pw.sideX1, pw.sideY + pw.sideW / 2, '#ded4c2');
  // 东西通道与环路交叉斑马线
  for (const side of [-1, 1]) {
    for (let z = 53.8; z <= 62.2; z += 1.05) {
      rect(side * 72 - 2.8, z - 0.28, side * 72 + 2.8, z + 0.28, 'rgba(238,236,226,0.8)');
    }
  }

  /* ---------- 7. 图书馆前庭、停车位、台基底图 ---------- */
  const fore = roads.find((r) => r.id === 'forecourt');
  rect(fore.x0, fore.z0, fore.x1, fore.z1, '#3f444a');
  // 中轴前庭步道
  rect(-10.5, fore.z0, 10.5, fore.z1, '#cfc5b3');
  gridPattern(-10.5, fore.z0, 10.5, fore.z1, 3.2, '#b2a794', 0.09, 0.5);
  // 坡地草坪底图（3D 起伏草坪覆盖，此处为绿色兜底）
  const LN = L.plaza.lawn;
  for (const side of [-1, 1]) {
    const x0 = side === 1 ? LN.xInner - LN.wallT : -(LN.xOuter + LN.wallT);
    const x1 = side === 1 ? LN.xOuter + LN.wallT : -(LN.xInner - LN.wallT);
    rect(x0, LN.zHigh - LN.wallT, x1, LN.zLow, '#6d8555');
  }
  // 停车位（台基前单排，位于坡地草坪外侧）
  ctx.save();
  ctx.strokeStyle = 'rgba(236,234,224,0.62)';
  ctx.lineWidth = SM(0.12);
  for (const side of [-1, 1]) {
    for (let x = 42.4; x <= 58.4; x += 2.9) {
      const sx = side * x;
      ctx.beginPath();
      ctx.moveTo(X(sx), Z(-35.5));
      ctx.lineTo(X(sx), Z(-30.3));
      ctx.stroke();
    }
  }
  ctx.restore();
  // 台基底图（3D 石材覆盖）
  const T = L.library.terrace;
  rect(T.x0, T.z0, T.x1, T.z1, '#b9ad99');

  /* ---------- 8. 教学楼铺装前庭 ---------- */
  for (const b of L.buildings) {
    const pad = 7;
    roundedWorld(b.x, b.z, b.w + pad * 2, b.d + pad * 2, 3, '#bdb4a3', 'fill');
    roundedWorld(b.x, b.z, b.w + pad * 2, b.d + pad * 2, 3, '#a59b89', 'stroke', 0.28);
    // 入口小径
    if (b.z > 0) rect(b.x - 2.2, b.z + b.d / 2 + pad, b.x + 2.2, b.z + b.d / 2 + pad + 6, '#c9c0ae');
  }
  // 图书馆两侧长翼底图
  rect(-106, -98, -50, -60, '#b9ae9b');
  rect(50, -98, 106, -60, '#b7ad9b');

  /* ---------- 9. 百卉园（水池、亭、桥、园路） ---------- */
  const pond = L.pond;
  // 园路
  smoothWorld(
    [
      [-66, 58],
      [-76, 62],
      [-88, 68],
      [-96, 76],
      [-106, 82]
    ],
    3.2,
    '#cdc3b0'
  );
  smoothWorld(
    [
      [-28, 132],
      [-48, 137],
      [-70, 132],
      [-88, 122],
      [-104, 114]
    ],
    3.0,
    '#c8beab'
  );
  smoothWorld(
    [
      [-84, 84],
      [-78, 98],
      [-86, 112],
      [-100, 116],
      [-122, 118],
      [-144, 108],
      [-152, 90],
      [-144, 72],
      [-126, 62],
      [-102, 64],
      [-88, 74],
      [-84, 84]
    ],
    2.8,
    '#c5bba8'
  );
  smoothWorld(
    [
      [-144, 108],
      [-160, 128],
      [-182, 136]
    ],
    2.4,
    '#bdb3a0'
  );
  // 水池岸边
  ctx.beginPath();
  ctx.ellipse(X(pond.x), Z(pond.z), SX(pond.rx + 1.6), SZ(pond.rz + 1.6), 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b7ab94';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(X(pond.x), Z(pond.z), SX(pond.rx), SZ(pond.rz), 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2b3f46';
  ctx.fill();
  // 亭台铺装
  circle(pond.pavilion.x, pond.pavilion.z, pond.pavilion.r + 2.3, '#c9bfac', true);
  // 小桥
  rect(pond.bridge.x0, pond.bridge.z - pond.bridge.w / 2 - 0.4, pond.bridge.x1, pond.bridge.z + pond.bridge.w / 2 + 0.4, '#b3a792');
  rect(pond.bridge.x0, pond.bridge.z - pond.bridge.w / 2, pond.bridge.x1, pond.bridge.z + pond.bridge.w / 2, '#d2c8b5');
  // 园内小广场
  circle(-86, 84, 5.2, '#c9bfac', true);
  circle(-86, 84, 3.2, '#6c8455', true);

  /* ---------- 10. 东侧花园、钟楼广场 ---------- */
  smoothWorld(
    [
      [66, 58],
      [80, 62],
      [94, 72],
      [110, 84],
      [130, 88],
      [148, 78]
    ],
    3.0,
    '#cbc1ae'
  );
  smoothWorld(
    [
      [110, 84],
      [116, 104],
      [128, 122],
      [144, 140]
    ],
    2.8,
    '#c7bda9'
  );
  smoothWorld(
    [
      [92, 70],
      [100, 92],
      [96, 114],
      [108, 132]
    ],
    2.4,
    '#c2b8a4'
  );
  const CT = L.clockTower;
  circle(CT.x, CT.z, 9.5, '#cfc5b3', true);
  circle(CT.x, CT.z, 9.5, '#9e9380', false, SM(0.3));
  circle(CT.x, CT.z, 6.8, '#c4b9a6', false, SM(0.22));
  // 钟楼小广场连接步道
  rect(CT.x - 2.2, CT.z + 9.5, CT.x + 2.2, 70, '#c9bfad');
  // 东侧花园小型圆形铺装
  circle(132, 112, 6.5, '#c9bfad', true);
  circle(132, 112, 3.6, '#6f8859', true);

  /* ---------- 11. 服务车道 / 塔楼周边 ---------- */
  // 东翼前停车带（与 config.layout.roads.service_east_wing 对齐）
  const svc = roads.find((r) => r.id === 'service_east_wing');
  if (svc) {
    rect(svc.x0, svc.z0, svc.x1, svc.z1, '#444950');
    ctx.save();
    ctx.strokeStyle = 'rgba(236,234,224,0.55)';
    ctx.lineWidth = SM(0.12);
    for (let x = 72; x <= 108; x += 2.9) {
      ctx.beginPath();
      ctx.moveTo(X(x), Z(-106.4));
      ctx.lineTo(X(x), Z(-100.6));
      ctx.stroke();
    }
    ctx.restore();
  }
  // 塔楼间与图书馆后场铺装
  rect(-40, -142, 40, -96, '#9d9484');

  /* ---------- 12. 地表细节与边缘融合 ---------- */
  // 少量落叶/浅色斑点（秋日氛围由材质 tint 调整）
  for (let i = 0; i < 2400; i++) {
    ctx.globalAlpha = range(rand, 0.05, 0.16);
    ctx.fillStyle = pick(rand, ['#d9b25c', '#c98b42', '#8f9a5e', '#e3cf9e']);
    const x = range(rand, -190, 190);
    const z = range(rand, -240, 150);
    const r = range(rand, 0.12, 0.42);
    ctx.beginPath();
    ctx.ellipse(X(x), Z(z), SX(r), SZ(r * 0.6), range(rand, 0, 3.14), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 边缘向城市底色过渡
  const edgeGrad = ctx.createLinearGradient(0, Z(156), 0, Z(190));
  edgeGrad.addColorStop(0, 'rgba(134,137,129,0)');
  edgeGrad.addColorStop(1, 'rgba(134,137,129,0.55)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, Z(156), size, Z(190) - Z(156));

  return canvas;
}

function makeOuterCanvas(size = 1024) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(771);
  ctx.fillStyle = '#6f7a62';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, size, ['#63705a', '#7a856d', '#5b6852', '#858d77'], 2600, rand, 2, 18, 0.08, 0.22);
  // 城市街区网格
  const step = size / 22;
  ctx.strokeStyle = 'rgba(120,122,118,0.85)';
  ctx.lineWidth = Math.max(2, size * 0.0035);
  for (let i = 0; i <= 22; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  // 街区色块
  for (let iy = 0; iy < 22; iy++) {
    for (let ix = 0; ix < 22; ix++) {
      if (rand() < 0.35) continue;
      ctx.globalAlpha = range(rand, 0.15, 0.4);
      ctx.fillStyle = pick(rand, ['#8a8b83', '#9a978c', '#7d8377', '#6e7c66', '#a09c92']);
      ctx.fillRect(ix * step + step * 0.16, iy * step + step * 0.16, step * 0.68, step * 0.68);
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/* ================================================================== */
/* 楼名牌图集（深色花岗岩 + 金色文字，4 列 × 8 行，每格 256×128）        */
/* ================================================================== */
function makePlaqueAtlas(entries, anisotropy) {
  const cols = 4;
  const rows = 8;
  const cw = 256;
  const ch = 128;
  const { canvas, ctx } = createCanvas(cols * cw, rows * ch);
  const fontFamily = '"Microsoft YaHei","PingFang SC","Noto Sans SC","Source Han Sans SC",sans-serif';
  entries.forEach((e, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * cw;
    const y = row * ch;
    const g = ctx.createLinearGradient(x, y, x, y + ch);
    g.addColorStop(0, '#3c3b3e');
    g.addColorStop(0.5, '#2f2e32');
    g.addColorStop(1, '#252428');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, cw, ch);
    const rand = mulberry32(900 + i);
    for (let k = 0; k < 300; k++) {
      ctx.globalAlpha = range(rand, 0.04, 0.13);
      ctx.fillStyle = pick(rand, ['#5c5a5e', '#1c1b1e', '#6d6a63', '#444248']);
      ctx.fillRect(x + range(rand, 0, cw), y + range(rand, 0, ch), range(rand, 1, 3), range(rand, 1, 2.2));
    }
    ctx.globalAlpha = 1;
    // 金色内边框
    ctx.strokeStyle = 'rgba(201,163,90,0.78)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 7, y + 7, cw - 14, ch - 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e2c685';
    ctx.font = `500 19px ${fontFamily}`;
    ctx.fillText('青 岛 大 学', x + cw / 2, y + 26);
    const name = e.name || '';
    const fs = Math.max(24, Math.min(50, Math.floor(206 / Math.max(1, name.length))));
    ctx.fillStyle = '#f4e8c8';
    ctx.font = `700 ${fs}px ${fontFamily}`;
    ctx.fillText(name, x + cw / 2, y + (e.tag ? 68 : 78));
    if (e.tag) {
      ctx.fillStyle = 'rgba(214,190,138,0.92)';
      ctx.font = `400 18px ${fontFamily}`;
      ctx.fillText(e.tag, x + cw / 2, y + 104);
    }
  });
  const map = toTexture(canvas, { repeat: false, anisotropy });
  const uvs = entries.map((e, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return { u0: col / cols, u1: (col + 1) / cols, vTop: 1 - row / rows, vBottom: 1 - (row + 1) / rows };
  });
  return { map, uvs };
}

/* ================================================================== */
/* 统一创建入口                                                        */
/* ================================================================== */

export function createTextures(renderer, config, quality) {
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), config.render.maxAnisotropy);
  const T = {};

  // 图书馆主体：浅米白石材大板（0.9m 网格，板缝清晰但不刺眼）
  T.stoneBeige = toTexture(
    makeStoneCanvas({ base: '#e2d8c4', light: '#f4eee0', dark: '#c9bfa8', seam: 'rgba(116,105,88,0.5)', seed: 11, cells: 5 }),
    { anisotropy: aniso }
  );
  // 白色檐带 / 压顶 / 线脚
  T.stoneLight = toTexture(
    makeStoneCanvas({ base: '#ece5d5', light: '#fbf7ee', dark: '#d3c9b6', seam: 'rgba(126,116,100,0.4)', seed: 12, cells: 4 }),
    { anisotropy: aniso }
  );
  T.stoneWarm = toTexture(
    makeStoneCanvas({ base: '#d2c3a6', light: '#e7d9bd', dark: '#b6a584', seam: 'rgba(104,90,68,0.45)', seed: 13, cells: 4 }),
    { anisotropy: aniso }
  );
  T.stoneDark = toTexture(
    makeStoneCanvas({ base: '#a9a08f', light: '#c0b6a2', dark: '#8c8475', seam: 'rgba(74,68,58,0.5)', seed: 14, cells: 4 }),
    { anisotropy: aniso }
  );
  // 入口凹廊 / 窗下墙：棕红色花岗岩（错缝条石）
  T.graniteBrown = toTexture(makeGraniteBrownCanvas(15), { anisotropy: aniso });
  T.paving = toTexture(
    makePavingCanvas({ base: '#cfc5b3', light: '#e4dbc9', dark: '#b6ab98', seam: 'rgba(112,104,92,0.5)', seed: 21 }),
    { anisotropy: aniso }
  );
  T.pavingLight = toTexture(
    makePavingCanvas({ base: '#ddd3c1', light: '#f0e7d6', dark: '#c6bba7', seam: 'rgba(120,111,98,0.42)', seed: 22 }),
    { anisotropy: aniso }
  );
  T.pavingDark = toTexture(
    makePavingCanvas({ base: '#8f8779', light: '#a39a8a', dark: '#7c7467', seam: 'rgba(58,54,48,0.5)', seed: 23 }),
    { anisotropy: aniso }
  );
  T.asphalt = toTexture(makeAsphaltCanvas(31), { anisotropy: aniso });
  T.grass = toTexture(makeGrassCanvas(41), { anisotropy: aniso });
  T.lawn = toTexture(makeLawnCanvas(45), { anisotropy: aniso });

  T.facades = {
    ochre: makeFacadeSet('ochre', 301, aniso),
    cream: makeFacadeSet('cream', 302, aniso),
    gray: makeFacadeSet('gray', 303, aniso)
  };

  T.towerGlass = makeTowerGlassSet(
    config.layout.towers.bays,
    config.layout.towers.floors - config.layout.towers.crownFloors,
    401,
    aniso
  );
  T.glassWall = makeGlassWallSet(402, aniso);

  T.gateAtlas = makeGateAtlas(aniso);
  T.emblem = makeEmblemTexture(aniso);
  T.librarySign = makeLibrarySignTexture(config.layout.library.building.sign.text, aniso);
  T.libraryMotto = makeMottoTexture(config.layout.library.building.motto.text, aniso);
  T.plaques = makePlaqueAtlas(
    config.layout.buildings.map((b) => ({ name: b.name, tag: b.tag || '' })),
    aniso
  );
  T.clock = makeClockTexture(aniso);
  T.flag = makeFlagTexture(aniso);
  T.glow = makeGlowTexture(aniso);
  T.particles = {
    petal: makeParticleTexture('petal'),
    leaf: makeParticleTexture('leaf'),
    snow: makeParticleTexture('snow'),
    pollen: makeParticleTexture('pollen')
  };

  const siteSize = quality.low ? config.render.quality.lowTextureSize : config.render.quality.highTextureSize;
  T.site = toTexture(makeSiteCanvas(config, siteSize), { repeat: false, anisotropy: aniso });
  T.site.wrapS = T.site.wrapT = THREE.ClampToEdgeWrapping;
  T.outer = toTexture(makeOuterCanvas(quality.low ? 512 : 1024), { repeat: true, anisotropy: Math.min(aniso, 4) });
  T.outer.repeat.set(6, 6);

  return T;
}
