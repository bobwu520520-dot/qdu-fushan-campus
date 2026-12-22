import * as THREE from 'three';
import { addMerged, boxGeo } from './utils.js';

/** 调整 BoxGeometry ±X 面的 U 范围，使侧立面玻璃分格与正立面保持同间距 */
function fitSideGlassUV(geo, ratio) {
  const uv = geo.attributes.uv;
  // BoxGeometry 面顺序：+X(0-3), -X(4-7), +Y(8-11), -Y(12-15), +Z(16-19), -Z(20-23)
  for (let i = 0; i < 8; i++) uv.setX(i, uv.getX(i) * ratio);
  uv.needsUpdate = true;
  return geo;
}

/**
 * 双子楼（依据实景照片重建）：
 *  - 两座 17 层对称塔楼（36 × 32 × 72.9m）：四立面竖向米白石材遮阳肋 + 蓝色反射玻璃幕墙；
 *  - 顶部 2 层为开敞柱廊冠部：玻璃内退为深色核心，石肋贯通至顶，顶设白色压顶；
 *  - 图书馆两侧对称低层长翼（4 层，竖向窗肋母题），与端楼共同构成舒展的裙房。
 */
export function buildTowers({ scene, config, mats }) {
  const T = config.layout.towers;
  const group = new THREE.Group();
  group.name = 'twin-towers';

  const stoneBeige = [];
  const stoneLight = [];
  const stoneWarm = [];
  const crownParts = [];
  const roofMetal = [];
  const glassCores = [];

  const W = T.width;
  const D = T.depth;
  const H = T.height;
  const capH = T.capH;
  const bodyH = H - capH; // 石肋与玻璃主体高度（压顶另计）
  const floorH = bodyH / T.floors;
  const crownH = floorH * T.crownFloors;
  const crownY0 = bodyH - crownH;
  const coreW = W - T.glassInset * 2;
  const coreD = D - T.glassInset * 2;
  const pitchX = W / T.bays;
  const pitchZ = D / T.baysSide;

  /* ---------- 1. 塔楼 ---------- */
  for (const cx of T.centersX) {
    const cz = T.z;

    // 玻璃幕墙核心（四侧幕墙 + 深色屋面），仅到冠部底
    const coreGeo = fitSideGlassUV(new THREE.BoxGeometry(coreW, crownY0, coreD), T.baysSide / T.bays);
    const core = new THREE.Mesh(coreGeo, [
      mats.towerGlass,
      mats.towerGlass,
      mats.roofDark,
      mats.roofDark,
      mats.towerGlass,
      mats.towerGlass
    ]);
    core.position.set(cx, crownY0 / 2, cz);
    core.castShadow = false;
    core.receiveShadow = false;
    core.name = 'tower-glass-core';
    group.add(core);
    glassCores.push(core);

    // 冠部内退深色核心（开敞柱廊背后的暗部）
    crownParts.push(boxGeo(coreW - 2.6, crownH + 0.3, coreD - 2.6, 3, 3).translate(cx, crownY0 + crownH / 2 - 0.15, cz));
    // 冠部顶部楼板（封住柱廊上方）
    crownParts.push(boxGeo(coreW + 0.1, 0.42, coreD + 0.1, 3, 3).translate(cx, bodyH - 0.21, cz));

    // 南 / 北立面竖向石肋（含两端角肋）
    for (let i = 0; i <= T.bays; i++) {
      const px = cx - W / 2 + i * pitchX;
      stoneBeige.push(
        boxGeo(T.pierWidth, bodyH, T.pierDepth, 3, 3).translate(px, bodyH / 2, cz + D / 2 - T.pierDepth / 2)
      );
      stoneBeige.push(
        boxGeo(T.pierWidth, bodyH, T.pierDepth, 3, 3).translate(px, bodyH / 2, cz - D / 2 + T.pierDepth / 2)
      );
    }
    // 东 / 西立面竖向石肋（不含角部，避免与角肋重叠）
    for (let i = 1; i < T.baysSide; i++) {
      const pz = cz - D / 2 + i * pitchZ;
      stoneBeige.push(
        boxGeo(T.pierDepth, bodyH, T.pierWidth, 3, 3).translate(cx + W / 2 - T.pierDepth / 2, bodyH / 2, pz)
      );
      stoneBeige.push(
        boxGeo(T.pierDepth, bodyH, T.pierWidth, 3, 3).translate(cx - W / 2 + T.pierDepth / 2, bodyH / 2, pz)
      );
    }
    // 四角实心角柱（略加宽，强化塔楼转角）
    const cornerW = T.pierWidth + 0.42;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        stoneBeige.push(
          boxGeo(cornerW, bodyH, cornerW, 3, 3).translate(
            cx + sx * (W / 2 - cornerW / 2 + 0.02),
            bodyH / 2,
            cz + sz * (D / 2 - cornerW / 2 + 0.02)
          )
        );
      }
    }

    // 楼层窗槛墙（藏在竖肋之后的浅色水平带，每层一道）
    const glassFloors = T.floors - T.crownFloors;
    for (let f = 1; f < glassFloors; f++) {
      const y = f * floorH;
      stoneBeige.push(boxGeo(W - 0.24, T.spandrelH, 0.26, 3, 3).translate(cx, y, cz + D / 2 - 0.38));
      stoneBeige.push(boxGeo(W - 0.24, T.spandrelH, 0.26, 3, 3).translate(cx, y, cz - D / 2 + 0.38));
      stoneBeige.push(boxGeo(0.26, T.spandrelH, D - 0.24, 3, 3).translate(cx + W / 2 - 0.38, y, cz));
      stoneBeige.push(boxGeo(0.26, T.spandrelH, D - 0.24, 3, 3).translate(cx - W / 2 + 0.38, y, cz));
    }

    // 冠部底边腰线
    stoneLight.push(boxGeo(W + 0.16, 0.44, D + 0.16, 3, 3).translate(cx, crownY0, cz));
    // 顶部白色压顶（四面挑出）
    stoneLight.push(boxGeo(W + T.capOverhang * 2, capH, D + T.capOverhang * 2, 3, 3).translate(cx, bodyH + capH / 2, cz));

    // 屋顶电梯机房与设备
    stoneBeige.push(boxGeo(9.6, 3.0, 7.2, 4, 4).translate(cx, H + 1.5, cz - 6.2));
    stoneLight.push(boxGeo(10.2, 0.3, 7.8, 3, 3).translate(cx, H + 3.15, cz - 6.2));
    roofMetal.push(boxGeo(3.6, 1.2, 2.6, 2, 2).translate(cx - 9.5, H + 0.6, cz + 5.5));
    roofMetal.push(boxGeo(2.8, 1.0, 2.2, 2, 2).translate(cx + 8.5, H + 0.5, cz + 2.0));
    roofMetal.push(boxGeo(3.0, 1.1, 2.4, 2, 2).translate(cx + 4.0, H + 0.55, cz - 10.5));
  }

  /* ---------- 2. 两侧低层长翼（竖向窗肋母题） ---------- */
  const WG = T.wings;
  const wingW = WG.x1 - WG.x0;
  const wingD = WG.z1 - WG.z0;
  const wingCz = (WG.z0 + WG.z1) / 2;
  const wingFloorH = WG.h / WG.floors;
  for (const side of [-1, 1]) {
    const wx0 = side === 1 ? WG.x0 : -WG.x1;
    const wx1 = side === 1 ? WG.x1 : -WG.x0;
    const wcx = (wx0 + wx1) / 2;
    const pitch = wingW / WG.bays;

    // 玻璃幕墙核心
    const wCoreGeo = boxGeo(wingW - 1.0, WG.h - 0.8, wingD - 1.0, 11.5, 10.4);
    const wCore = new THREE.Mesh(wCoreGeo, mats.libraryGlass);
    wCore.position.set(wcx, (WG.h - 0.8) / 2 + 0.1, wingCz);
    wCore.castShadow = false;
    wCore.receiveShadow = false;
    wCore.name = 'wing-glass-core';
    group.add(wCore);
    glassCores.push(wCore);

    // 南 / 北立面竖肋
    for (let i = 0; i <= WG.bays; i++) {
      const px = wx0 + i * pitch;
      stoneBeige.push(boxGeo(WG.finW, WG.h, WG.finD, 3, 3).translate(px, WG.h / 2, WG.z1 - WG.finD / 2));
      stoneBeige.push(boxGeo(WG.finW, WG.h, WG.finD, 3, 3).translate(px, WG.h / 2, WG.z0 + WG.finD / 2));
    }
    // 东 / 西山墙竖肋（不含角部）
    for (let i = 1; i < WG.sideBays; i++) {
      const pz = WG.z0 + (wingD * i) / WG.sideBays;
      stoneBeige.push(boxGeo(WG.finD, WG.h, WG.finW, 3, 3).translate(wx1 - WG.finD / 2, WG.h / 2, pz));
      stoneBeige.push(boxGeo(WG.finD, WG.h, WG.finW, 3, 3).translate(wx0 + WG.finD / 2, WG.h / 2, pz));
    }
    // 四角实心角柱
    const wCorner = WG.finW + 0.36;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        stoneBeige.push(
          boxGeo(wCorner, WG.h, wCorner, 3, 3).translate(
            wcx + sx * (wingW / 2 - wCorner / 2 + 0.02),
            WG.h / 2,
            wingCz + sz * (wingD / 2 - wCorner / 2 + 0.02)
          )
        );
      }
    }
    // 楼层窗槛墙
    for (let f = 1; f < WG.floors; f++) {
      const y = f * wingFloorH;
      stoneBeige.push(boxGeo(wingW - 0.24, 0.26, 0.28, 3, 3).translate(wcx, y, WG.z1 - 0.26));
      stoneBeige.push(boxGeo(wingW - 0.24, 0.26, 0.28, 3, 3).translate(wcx, y, WG.z0 + 0.26));
      stoneBeige.push(boxGeo(0.28, 0.26, wingD - 0.24, 3, 3).translate(wx1 - 0.26, y, wingCz));
      stoneBeige.push(boxGeo(0.28, 0.26, wingD - 0.24, 3, 3).translate(wx0 + 0.26, y, wingCz));
    }
    // 顶部白色压顶 + 底部暖色勒脚
    stoneLight.push(boxGeo(wingW + 0.5, 0.62, wingD + 0.5, 3, 3).translate(wcx, WG.h + 0.31, wingCz));
    stoneWarm.push(boxGeo(wingW + 0.22, 1.5, wingD + 0.22, 3, 3).translate(wcx, 0.75, wingCz));
    // 屋面设备
    roofMetal.push(boxGeo(5.2, 1.4, 3.2, 2, 2).translate(wcx - 14, WG.h + 0.62 + 0.7, wingCz - 4));
    roofMetal.push(boxGeo(4.0, 1.1, 2.6, 2, 2).translate(wcx + 6, WG.h + 0.62 + 0.55, wingCz + 3));
    roofMetal.push(boxGeo(5.6, 1.5, 3.0, 2, 2).translate(wcx + 18, WG.h + 0.62 + 0.75, wingCz - 5));
    roofMetal.push(boxGeo(3.2, 1.0, 2.4, 2, 2).translate(wcx - 2, WG.h + 0.62 + 0.5, wingCz + 6));
  }

  /* ---------- 3. 合并输出 ---------- */
  addMerged(group, stoneBeige, mats.stoneBeige, { name: 'towers-piers' });
  addMerged(group, stoneLight, mats.stoneLight, { name: 'towers-caps' });
  addMerged(group, stoneWarm, mats.stoneWarm, { name: 'towers-plinths' });
  addMerged(group, crownParts, mats.crownDark, { name: 'towers-crown-recess', cast: false });
  addMerged(group, roofMetal, mats.roofMetal, { name: 'towers-roof-units' });

  scene.add(group);
  return { group, glassCores };
}

export default buildTowers;
