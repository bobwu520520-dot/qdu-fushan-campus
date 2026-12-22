import * as THREE from 'three';
import {
  addMerged,
  mulberry32,
  range,
  pick,
  clamp,
  transformGeo,
  boxGeo,
  planBox,
  planeGeoXZ,
  circleGeoXZ,
  ringGeoXZ,
  planShapeFromPoints,
  roundedRectRingShape,
  roundedRectShape,
  arcSectorPoints,
  extrudeToXZ,
  scaleUV
} from './utils.js';

/* ------------------------------------------------------------------ */
/* 圆角矩形环带（可带轴向外缺口），返回局部平面几何（未放置）              */
/* ------------------------------------------------------------------ */
function roundedBandGeos({ W, D, R, inset = 0, band, gapOuter = 0, gapInner = 0, height, bevel = 0 }) {
  const parts = [];
  const o = inset;
  const i = inset + band;
  const Ro = R - o;
  const Ri = R - i;
  const straightHalf = W / 2 - R;

  const addStrip = (x0, x1, z0, z1) => {
    if (x1 - x0 < 0.06 || z1 - z0 < 0.06) return;
    const shape = planShapeFromPoints([
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1]
    ]);
    parts.push(extrudeToXZ(shape, height, { bevel }));
  };

  const gTop = gapOuter / 2;
  const gBot = gapInner / 2;
  // 外端（z = D）：左右两段
  addStrip(-straightHalf, -gTop, D - i, D - o);
  addStrip(gTop, straightHalf, D - i, D - o);
  // 内端（z = 0）：左右两段
  addStrip(-straightHalf, -gBot, o, i);
  addStrip(gBot, straightHalf, o, i);
  // 左右直边
  addStrip(-W / 2 + o, -W / 2 + i, R, D - R);
  addStrip(W / 2 - i, W / 2 - o, R, D - R);

  // 四个圆角环带
  const corners = [
    [W / 2 - R, D - R, 0, Math.PI / 2],
    [-W / 2 + R, D - R, Math.PI / 2, Math.PI],
    [-W / 2 + R, R, Math.PI, Math.PI * 1.5],
    [W / 2 - R, R, Math.PI * 1.5, Math.PI * 2]
  ];
  for (const [cx, cz, a0, a1] of corners) {
    if (Ri <= 0.05) continue;
    const pts = arcSectorPoints(cx, cz, Ri, Ro, a0, a1, 8);
    parts.push(extrudeToXZ(planShapeFromPoints(pts), height, { bevel }));
  }
  return parts;
}

/* ------------------------------------------------------------------ */
/* 螺旋卷草纹绿篱                                                      */
/* ------------------------------------------------------------------ */
function spiralHedgeGeo({ cx, cz, rOuter, rInner, turns, width, height, dir = 1, startAngle = 0 }) {
  const N = 70;
  const left = [];
  const right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const ang = startAngle + dir * t * turns * Math.PI * 2;
    const r = rOuter + (rInner - rOuter) * t;
    const px = cx + Math.cos(ang) * r;
    const pz = cz + Math.sin(ang) * r;
    const hw = width / 2;
    left.push([px + Math.cos(ang) * hw, pz + Math.sin(ang) * hw]);
    right.push([px - Math.cos(ang) * hw, pz - Math.sin(ang) * hw]);
  }
  const poly = left.concat(right.reverse());
  return extrudeToXZ(planShapeFromPoints(poly), height, { bevel: 0.045 });
}

/* ------------------------------------------------------------------ */
/* 扇形花坛楔形床                                                      */
/* ------------------------------------------------------------------ */
function fanWedgePoints(ax, az, rIn, rOut, th0, th1, seg = 9) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const th = th0 + ((th1 - th0) * i) / seg;
    pts.push([ax + Math.sin(th) * rOut, az + Math.cos(th) * rOut]);
  }
  for (let i = seg; i >= 0; i--) {
    const th = th0 + ((th1 - th0) * i) / seg;
    pts.push([ax + Math.sin(th) * rIn, az + Math.cos(th) * rIn]);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* 坡地草坪辅助：ZY 平面多边形沿 X 拉伸（挡墙 / 压顶）                    */
/* ------------------------------------------------------------------ */
function prismX(pointsZY, width, uvScale = 0.25) {
  const shape = new THREE.Shape();
  pointsZY.forEach(([z, y], i) => (i === 0 ? shape.moveTo(-z, y) : shape.lineTo(-z, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2, 0, 0);
  scaleUV(geo, uvScale, uvScale);
  return geo;
}

/* ================================================================== */
/* 百卉广场 + 思涌泉                                                    */
/* ================================================================== */

export function buildPlaza({ scene, config, mats, quality }) {
  const PL = config.layout.plaza;
  const P = PL.parterre;
  const F = P.fan;
  const SP = P.spiral;
  const cz = PL.centerZ;
  const apexNorth = cz - PL.apexOffset;
  const apexSouth = cz + PL.apexOffset;

  const group = new THREE.Group();
  group.name = 'baihui-plaza';

  /* ---------- 1. 局部平面几何（花坛本体，两座镜像） ---------- */
  const localHedge = [];
  const localFlower = [];
  const localBedA = [];
  const localBedB = [];
  const localBase = [];
  const localTopiary = [];

  // 1.1 花坛底床
  const baseShape = roundedRectShape(0, P.depth / 2, P.halfWidth - 1.4, P.depth - 1.4, P.radius - 0.7);
  localBase.push(extrudeToXZ(baseShape, P.baseHeight, { curveSegments: 10 }));

  // 1.2 外圈绿篱 + 内侧花带
  localHedge.push(
    ...roundedBandGeos({
      W: P.halfWidth * 2,
      D: P.depth,
      R: P.radius,
      inset: 0,
      band: P.hedgeBand,
      gapOuter: P.gapOuter,
      gapInner: P.gapInner,
      height: P.hedgeHeight,
      bevel: P.hedgeBevel
    })
  );
  localFlower.push(
    ...roundedBandGeos({
      W: P.halfWidth * 2,
      D: P.depth,
      R: P.radius,
      inset: P.flowerInset,
      band: P.flowerBand,
      gapOuter: Math.max(2, P.gapOuter - 0.8),
      gapInner: Math.max(2, P.gapInner - 0.6),
      height: P.flowerHeight,
      bevel: 0.025
    })
  );

  // 1.3 扇形：7 条放射绿篱、2 道同心弧带、6 块楔形花床
  const ax = 0;
  const az = F.apexLocalZ;
  const halfRad = (F.halfAngle * Math.PI) / 180;
  const rayEnd = F.arcBands[F.arcBands.length - 1][0] - 0.15;
  for (let i = 0; i < F.rayCount; i++) {
    const th = -halfRad + (i * 2 * halfRad) / (F.rayCount - 1);
    const r0 = F.innerR;
    const r1 = rayEnd;
    const rMid = (r0 + r1) / 2;
    const px = ax + Math.sin(th) * rMid;
    const pz = az + Math.cos(th) * rMid;
    localHedge.push(planBox(F.rayWidth, F.rayHeight, r1 - r0, px, 0.02, pz, th));
  }
  for (const [r0, r1] of F.arcBands) {
    const pts = arcSectorPoints(ax, az, r0, r1, Math.PI / 2 - halfRad, Math.PI / 2 + halfRad, 28);
    localHedge.push(extrudeToXZ(planShapeFromPoints(pts), F.arcHeight, { bevel: 0.045 }));
  }
  // 楔形花床
  const wedgeBounds = [];
  for (let j = 0; j <= F.wedgeCount; j++) {
    wedgeBounds.push(-halfRad + (j * 2 * halfRad) / F.wedgeCount);
  }
  for (let k = 0; k < F.wedgeCount; k++) {
    const th0 = wedgeBounds[k] + 0.028;
    const th1 = wedgeBounds[k + 1] - 0.028;
    const pts = fanWedgePoints(ax, az, F.innerR + 0.15, F.outerR - 0.55, th0, th1, 10);
    const g = extrudeToXZ(planShapeFromPoints(pts), 0.1, { bevel: 0 });
    if (k % 2 === 0) localBedA.push(g);
    else localBedB.push(g);
  }
  // 顶点圆形小绿篱
  localHedge.push(new THREE.CylinderGeometry(1.25, 1.35, 0.52, 20).translate(ax, 0.26, az));

  // 1.4 四角螺旋卷草纹绿篱
  for (const side of [-1, 1]) {
    localHedge.push(
      spiralHedgeGeo({
        cx: side * SP.cx,
        cz: SP.cz,
        rOuter: SP.rOuter,
        rInner: SP.rInner,
        turns: SP.turns,
        width: SP.width,
        height: SP.height,
        dir: side,
        startAngle: side > 0 ? Math.PI * 0.95 : Math.PI * 0.05
      })
    );
    // 螺旋中心球形灌木
    const sphere = new THREE.IcosahedronGeometry(1, 1);
    sphere.scale(0.95, 0.85, 0.95);
    sphere.translate(side * SP.cx, 0.14 + 0.78, SP.cz);
    localTopiary.push(sphere);
  }

  // 1.5 点景球灌木
  for (const [tx, tz, tr] of P.topiary) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(tr, tr * 0.9, tr);
    g.translate(tx, 0.14 + tr * 0.86, tz);
    localTopiary.push(g);
  }

  /* ---------- 2. 放置到南 / 北两座花坛并合并 ---------- */
  const placeBoth = (parts) => {
    const placed = [];
    for (const g of parts) {
      placed.push(transformGeo(g.clone(), { pos: [0, 0, apexSouth] }));
      placed.push(transformGeo(g.clone(), { rot: [0, Math.PI, 0], pos: [0, 0, apexNorth] }));
    }
    return placed;
  };

  const baseParts = placeBoth(localBase).map((g) => g.translate(0, 0.06, 0));
  const hedgeParts = placeBoth(localHedge).map((g) => g.translate(0, 0.13, 0));
  const flowerParts = placeBoth(localFlower).map((g) => g.translate(0, 0.13, 0));
  const bedAParts = placeBoth(localBedA).map((g) => g.translate(0, 0.135, 0));
  const bedBParts = placeBoth(localBedB).map((g) => g.translate(0, 0.135, 0));
  const topiaryParts = placeBoth(localTopiary);

  addMerged(group, baseParts, mats.parterreBase, { name: 'parterre-base', cast: false });
  addMerged(group, hedgeParts, mats.hedge, { name: 'parterre-hedges' });
  addMerged(group, flowerParts, mats.flowerBand, { name: 'parterre-flower-bands' });
  addMerged(group, bedAParts, mats.bedA, { name: 'parterre-beds-a', cast: false });
  addMerged(group, bedBParts, mats.bedB, { name: 'parterre-beds-b', cast: false });
  addMerged(group, topiaryParts, mats.topiary, { name: 'parterre-topiary' });

  /* ---------- 3. 南缘两条花带种植池 ---------- */
  const stripStone = [];
  const stripFlowers = [];
  for (const st of PL.flowerStrips) {
    stripStone.push(boxGeo(st.w, 0.42, st.d, 2.5, 2.5).translate(st.x, 0.08 + 0.21, st.z));
    stripStone.push(boxGeo(st.w + 0.18, 0.08, st.d + 0.18, 2.5, 2.5).translate(st.x, 0.54, st.z));
    stripFlowers.push(boxGeo(st.w - 0.36, 0.16, st.d - 0.36, 2, 2).translate(st.x, 0.58 + 0.08, st.z));
  }
  addMerged(group, stripStone, mats.stoneWarm, { name: 'flower-strip-planters' });
  addMerged(group, stripFlowers, mats.flowerBand, { name: 'flower-strip-flowers', cast: false });

  /* ---------- 4. 铺装：外环步道、中心圆、中轴与东西通道 ---------- */
  const WK = PL.outerWalk;
  const walkShape = roundedRectRingShape(0, cz, WK.w, WK.d, WK.r, WK.band);
  const walkGeo = extrudeToXZ(walkShape, 0.035, { curveSegments: 10 });
  scaleUV(walkGeo, 0.25, 0.25);
  walkGeo.translate(0, 0.01, 0);
  const walkMesh = new THREE.Mesh(walkGeo, mats.paving);
  walkMesh.receiveShadow = true;
  walkMesh.name = 'plaza-outer-walk';
  group.add(walkMesh);

  const circleParts = [];
  const darkParts = [];
  const circleDisc = circleGeoXZ(PL.circle.radius, 4, 72);
  circleDisc.translate(0, 0.05, cz);
  circleParts.push(circleDisc);
  for (const rr of PL.circle.rings) {
    const ring = ringGeoXZ(rr - 0.2, rr + 0.2, 4, 72);
    ring.translate(0, 0.063, cz);
    darkParts.push(ring);
  }
  const outerRing = ringGeoXZ(PL.circle.radius - 0.38, PL.circle.radius, 4, 72);
  outerRing.translate(0, 0.064, cz);
  darkParts.push(outerRing);
  for (let i = 0; i < PL.circle.radialCount; i++) {
    const a = (i / PL.circle.radialCount) * Math.PI * 2;
    const rMid = (PL.circle.rings[0] + PL.circle.rings[1]) / 2;
    const len = PL.circle.rings[1] - PL.circle.rings[0] - 0.55;
    const strip = planBox(0.22, 0.018, len, Math.sin(a) * rMid, 0.05, cz + Math.cos(a) * rMid, a);
    darkParts.push(strip);
  }
  addMerged(group, circleParts, mats.pavingLight, { name: 'plaza-circle', cast: false });
  addMerged(group, darkParts, mats.pavingDark, { name: 'plaza-circle-pattern', cast: false });

  const pathParts = [];
  const PA = PL.paths.axisSouth;
  pathParts.push(planeGeoXZ(PA.w, PA.z1 - PA.z0, 4).translate(0, 0.055, (PA.z0 + PA.z1) / 2));
  const PN = PL.paths.axisNorth;
  pathParts.push(planeGeoXZ(PN.w, PN.z1 - PN.z0, 4).translate(0, 0.055, (PN.z0 + PN.z1) / 2));
  const sideLen = PL.paths.sideX1 - PL.paths.sideX0;
  pathParts.push(planeGeoXZ(sideLen, PL.paths.sideW, 4).translate(-(PL.paths.sideX0 + sideLen / 2), 0.055, PL.paths.sideY));
  pathParts.push(planeGeoXZ(sideLen, PL.paths.sideW, 4).translate(PL.paths.sideX0 + sideLen / 2, 0.055, PL.paths.sideY));
  addMerged(group, pathParts, mats.pavingLight, { name: 'plaza-axis-paths', cast: false });

  // 路径收边石（深色细条）
  const edgeParts = [];
  for (const sx of [-1, 1]) {
    edgeParts.push(boxGeo(0.28, 0.05, PA.z1 - PA.z0, 2, 2).translate(sx * (PA.w / 2 + 0.16), 0.055, (PA.z0 + PA.z1) / 2));
    edgeParts.push(boxGeo(0.28, 0.05, PN.z1 - PN.z0, 2, 2).translate(sx * (PN.w / 2 + 0.16), 0.055, (PN.z0 + PN.z1) / 2));
  }
  addMerged(group, edgeParts, mats.stoneDark, { name: 'plaza-path-curbs', cast: false });

  /* ---------- 4.5 图书馆前坡地草坪（两侧对称，非平面地形） ---------- */
  const LN = PL.lawn;
  // 坡面高度函数：南端（zLow）低、北端（zHigh）高，线性为主 + 轻微缓入缓出
  const lawnY = (z) => {
    const t = clamp((LN.zLow - z) / (LN.zLow - LN.zHigh), 0, 1);
    const s = t * t * (3 - 2 * t);
    return LN.yLow + (LN.yHigh - LN.yLow) * (0.55 * t + 0.45 * s);
  };
  const lawnParts = [];
  const lawnWallParts = [];
  const lawnCapParts = [];
  const lawnDecorParts = [];
  const lawnTrunkParts = [];

  for (const side of [-1, 1]) {
    /* 4.5.1 起伏草坪网格（边缘起伏衰减为 0，与挡墙严密衔接） */
    const cols = LN.cols;
    const rows = LN.rows;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const z = LN.zHigh + (LN.zLow - LN.zHigh) * v; // 北（高）→ 南（低）
      const edgeZ = Math.min(v, 1 - v);
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = LN.xInner + (LN.xOuter - LN.xInner) * u;
        const edgeX = Math.min(u, 1 - u);
        const fade = Math.min(1, Math.min(edgeX, edgeZ) * 7);
        const und =
          (Math.sin(x * 0.42 + z * 0.27) * 0.55 + Math.sin(x * 0.17 - z * 0.41 + 1.3) * 0.45) * LN.undulation * fade;
        positions.push(side * x, lawnY(z) + und, z);
        uvs.push(x / 14, z / 14);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const d = a + cols + 1;
        const e = d + 1;
        if (side === 1) indices.push(a, d, b, b, d, e);
        else indices.push(a, b, d, b, e, d);
      }
    }
    const lawnGeo = new THREE.BufferGeometry();
    lawnGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    lawnGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    lawnGeo.setIndex(indices);
    lawnGeo.computeVertexNormals();
    lawnGeo.computeBoundingSphere();
    const lawnMesh = new THREE.Mesh(lawnGeo, mats.lawn);
    lawnMesh.name = 'library-front-lawn';
    lawnMesh.receiveShadow = true;
    lawnMesh.castShadow = false;
    group.add(lawnMesh);
    lawnParts.push(lawnGeo);

    /* 4.5.2 挡墙：步道侧坐墙 / 外侧挡墙 / 北端挡墙 / 南端矮缘石 */
    const yTopN = lawnY(LN.zHigh);
    const yTopS = lawnY(LN.zLow);
    // 步道侧坐墙（高出草坪 seatH，沿坡度斜顶）
    const seatTopS = yTopS + LN.seatH;
    const seatTopN = yTopN + LN.seatH;
    lawnWallParts.push(
      prismX(
        [
          [LN.zLow, 0],
          [LN.zHigh, 0],
          [LN.zHigh, seatTopN],
          [LN.zLow, seatTopS]
        ],
        LN.wallT
      ).translate(side * (LN.xInner - LN.wallT / 2), 0, 0)
    );
    // 坐墙压顶（斜向石材压顶）
    {
      const dz = LN.zHigh - LN.zLow;
      const dy = seatTopN - seatTopS;
      const len = Math.hypot(dz, dy);
      const cap = boxGeo(LN.wallT + 0.14, 0.1, len + 0.1, 3, 3);
      cap.rotateX(Math.atan2(dy, -dz));
      cap.translate(side * (LN.xInner - LN.wallT / 2), (seatTopS + seatTopN) / 2 + 0.05, (LN.zLow + LN.zHigh) / 2);
      lawnCapParts.push(cap);
    }
    // 外侧挡墙（面向停车带）
    const outTopS = yTopS + 0.08;
    const outTopN = yTopN + 0.08;
    lawnWallParts.push(
      prismX(
        [
          [LN.zLow, 0],
          [LN.zHigh, 0],
          [LN.zHigh, outTopN],
          [LN.zLow, outTopS]
        ],
        LN.wallT
      ).translate(side * (LN.xOuter + LN.wallT / 2), 0, 0)
    );
    {
      const dz = LN.zHigh - LN.zLow;
      const dy = outTopN - outTopS;
      const len = Math.hypot(dz, dy);
      const cap = boxGeo(LN.wallT + 0.14, 0.1, len + 0.1, 3, 3);
      cap.rotateX(Math.atan2(dy, -dz));
      cap.translate(side * (LN.xOuter + LN.wallT / 2), (outTopS + outTopN) / 2 + 0.05, (LN.zLow + LN.zHigh) / 2);
      lawnCapParts.push(cap);
    }
    // 北端挡墙（面向图书馆前庭，高约 1.8m）
    const wallSpanX0 = LN.xInner - LN.wallT;
    const wallSpanX1 = LN.xOuter + LN.wallT;
    const wallCx = (wallSpanX0 + wallSpanX1) / 2;
    const wallW = wallSpanX1 - wallSpanX0;
    lawnWallParts.push(
      boxGeo(wallW, yTopN + 0.08, LN.wallT, 3, 3).translate(side * wallCx, (yTopN + 0.08) / 2, LN.zHigh - LN.wallT / 2)
    );
    lawnCapParts.push(
      boxGeo(wallW + 0.12, 0.12, LN.wallT + 0.14, 3, 3).translate(side * wallCx, yTopN + 0.14, LN.zHigh - LN.wallT / 2)
    );
    // 南端矮缘石（与广场铺装衔接）
    lawnWallParts.push(boxGeo(wallW, 0.26, 0.34, 3, 3).translate(side * wallCx, 0.13, LN.zLow + 0.17));
    lawnCapParts.push(boxGeo(wallW + 0.1, 0.08, 0.44, 3, 3).translate(side * wallCx, 0.3, LN.zLow + 0.17));

    /* 4.5.3 坡地植被：球形修剪灌木 + 角部锥形针叶树（高度贴合坡面） */
    for (const [bx, bz, r] of [
      [15.6, -15.4, 1.02],
      [27.6, -22.6, 1.28],
      [34.8, -14.0, 0.92],
      [20.6, -25.8, 0.84]
    ]) {
      const g = new THREE.IcosahedronGeometry(1, 1);
      g.scale(r, r * 0.88, r);
      g.translate(side * bx, lawnY(bz) + r * 0.72, bz);
      lawnDecorParts.push(g);
    }
    for (const [tx, tz, h] of [
      [37.6, -27.4, 4.3],
      [37.2, -12.2, 3.5]
    ]) {
      const gy = lawnY(tz);
      lawnTrunkParts.push(new THREE.CylinderGeometry(0.12, 0.16, 1.1, 8).translate(side * tx, gy + 0.55, tz));
      lawnDecorParts.push(new THREE.ConeGeometry(h * 0.3, h * 0.72, 10).translate(side * tx, gy + 0.95 + h * 0.36, tz));
      lawnDecorParts.push(new THREE.ConeGeometry(h * 0.22, h * 0.5, 10).translate(side * tx, gy + 0.95 + h * 0.68, tz));
    }
  }
  addMerged(group, lawnWallParts, mats.stoneBeige, { name: 'lawn-retaining-walls' });
  addMerged(group, lawnCapParts, mats.stoneLight, { name: 'lawn-wall-caps' });
  addMerged(group, lawnDecorParts, mats.topiary, { name: 'lawn-topiary' });
  addMerged(group, lawnTrunkParts, mats.trunk, { name: 'lawn-tree-trunks' });

  /* ---------- 5. 思涌泉 ---------- */
  const B = PL.basin;
  const fountain = new THREE.Group();
  fountain.name = 'siyong-fountain';
  fountain.position.set(0, 0, cz);
  group.add(fountain);

  // 外圈踏步平台
  const platformY = 0.05;
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(B.platformR, B.platformR + 0.16, B.platformH, 72),
    mats.stoneLight
  );
  platform.position.y = platformY + B.platformH / 2;
  platform.receiveShadow = true;
  platform.castShadow = false;
  fountain.add(platform);

  // 池沿（Lathe 剖面）
  const baseTop = platformY + B.platformH;
  const profile = [
    new THREE.Vector2(B.innerR, 0.0),
    new THREE.Vector2(B.innerR, B.rimTop - 0.12),
    new THREE.Vector2(B.innerR + 0.15, B.rimTop),
    new THREE.Vector2(B.outerR - 0.22, B.rimTop),
    new THREE.Vector2(B.outerR, B.rimTop - 0.18),
    new THREE.Vector2(B.outerR, 0.0)
  ];
  const rimGeo = new THREE.LatheGeometry(profile, 72);
  const rim = new THREE.Mesh(rimGeo, mats.stoneLight);
  rim.position.y = baseTop;
  rim.castShadow = true;
  rim.receiveShadow = true;
  rim.name = 'fountain-rim';
  fountain.add(rim);

  // 池底
  const floorGeo = new THREE.CircleGeometry(B.innerR, 56);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, mats.pavingDark);
  floor.position.y = baseTop + 0.04;
  floor.receiveShadow = true;
  fountain.add(floor);

  // 水面
  const waterGeo = new THREE.CircleGeometry(B.waterR, 72);
  waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, mats.waterFountain);
  water.position.y = B.waterY;
  water.renderOrder = 2;
  water.name = 'fountain-water';
  fountain.add(water);

  // 中心石墩
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(B.pedestalR, B.pedestalR + 0.18, 0.34, 28),
    mats.stoneLight
  );
  pedestal.position.y = B.waterY + 0.15;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  fountain.add(pedestal);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 16), mats.metalDark);
  nozzle.position.y = B.waterY + 0.42;
  fountain.add(nozzle);

  // 水柱（TubeGeometry 弧线合并）+ 记录曲线供动态水滴使用
  const jetParts = [];
  const jetCurves = [];
  for (let i = 0; i < B.jetCount; i++) {
    const a = (i / B.jetCount) * Math.PI * 2 + 0.18;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const p0 = new THREE.Vector3(dx * 1.55, 0.78, dz * 1.55);
    const p1 = new THREE.Vector3(dx * (2.2 + B.jetReach * 0.16), 0.78 + B.jetHeight * 1.12, dz * (2.2 + B.jetReach * 0.16));
    const p2 = new THREE.Vector3(dx * B.jetReach, B.waterY + 0.05, dz * B.jetReach);
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    jetParts.push(new THREE.TubeGeometry(curve, 16, 0.055, 5, false));
    jetCurves.push({ curve, drops: B.dropsPerArc, speed: [0.5, 0.68] });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const p0 = new THREE.Vector3(dx * 0.95, 0.76, dz * 0.95);
    const p1 = new THREE.Vector3(dx * 1.45, 0.76 + B.jetHeight * 0.72, dz * 1.45);
    const p2 = new THREE.Vector3(dx * 2.75, B.waterY + 0.05, dz * 2.75);
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    jetParts.push(new THREE.TubeGeometry(curve, 14, 0.048, 5, false));
    jetCurves.push({ curve, drops: B.dropsPerInner, speed: [0.62, 0.82] });
  }
  const jetsMesh = addMerged(fountain, jetParts, mats.jet, { name: 'fountain-jets', cast: false, receive: false });
  jetsMesh.renderOrder = 4;

  // 中央主水柱（动态：上升流纹 + 高度脉动）
  const PLM = B.plume;
  const plumeGeo = new THREE.CylinderGeometry(PLM.rTop, PLM.rBase, PLM.h, 20, 8, true);
  plumeGeo.translate(0, PLM.h / 2, 0);
  const plume = new THREE.Mesh(plumeGeo, mats.fountainPlume);
  plume.position.y = B.waterY + 0.42;
  plume.renderOrder = 4;
  plume.name = 'fountain-plume';
  plume.castShadow = false;
  plume.receiveShadow = false;
  fountain.add(plume);

  // 动态水滴（InstancedMesh：沿弧线水柱运动 + 主水柱抛洒）
  const dropList = [];
  const dropRand = mulberry32(7311);
  for (const jc of jetCurves) {
    for (let k = 0; k < jc.drops; k++) {
      dropList.push({
        curve: jc.curve,
        phase: (k + range(dropRand, 0, 0.55)) / jc.drops,
        speed: range(dropRand, jc.speed[0], jc.speed[1]),
        size: range(dropRand, 0.042, 0.07)
      });
    }
  }
  for (let k = 0; k < PLM.drops; k++) {
    dropList.push({
      plume: true,
      phase: dropRand(),
      speed: range(dropRand, 0.62, 0.92),
      angle: range(dropRand, 0, Math.PI * 2),
      radius: range(dropRand, 0.25, 1.35),
      size: range(dropRand, 0.038, 0.066),
      h: PLM.h * range(dropRand, 0.72, 1.0)
    });
  }
  const dropGeo = new THREE.SphereGeometry(1, 6, 5);
  const dropMat = new THREE.MeshBasicMaterial({
    color: '#eaf6ff',
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropList.length);
  drops.name = 'fountain-droplets';
  drops.frustumCulled = false;
  drops.renderOrder = 5;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fountain.add(drops);

  // 落水涟漪（扩散圆环）
  const ripples = [];
  for (let i = 0; i < B.rippleCount; i++) {
    const rg = new THREE.RingGeometry(0.88, 1.0, 72);
    rg.rotateX(-Math.PI / 2);
    const rm = new THREE.Mesh(
      rg,
      new THREE.MeshBasicMaterial({
        color: '#e8f5ff',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    rm.position.y = B.waterY + 0.012;
    rm.renderOrder = 3;
    rm.name = 'fountain-ripple';
    fountain.add(rm);
    ripples.push(rm);
  }

  // 水雾粒子
  const MIST_COUNT = quality.low ? 48 : 96;
  const mistPos = new Float32Array(MIST_COUNT * 3);
  const mistSeed = [];
  const mr = mulberry32(4242);
  for (let i = 0; i < MIST_COUNT; i++) {
    mistSeed.push({
      angle: range(mr, 0, Math.PI * 2),
      phase: mr(),
      speed: range(mr, 0.35, 0.7),
      radius: range(mr, 1.4, 3.8),
      height: range(mr, 1.6, 3.1)
    });
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistMat = new THREE.PointsMaterial({
    map: mats.lampPool.map,
    color: '#e9f6ff',
    size: 0.62,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  const mist = new THREE.Points(mistGeo, mistMat);
  mist.frustumCulled = false;
  mist.renderOrder = 5;
  fountain.add(mist);

  /* ---------- 6. 四季花点（InstancedMesh + 每实例颜色） ---------- */
  const dotCount = PL.flowerDotCount * 2 + PL.flowerStrips.length * 36;
  const dotGeo = new THREE.IcosahedronGeometry(1, 0);
  const dots = new THREE.InstancedMesh(dotGeo, mats.flowerDots, dotCount);
  dots.name = 'flower-dots';
  dots.castShadow = false;
  dots.receiveShadow = false;
  const dotMeta = [];
  const dr = mulberry32(8881);
  const dummy = new THREE.Object3D();
  let di = 0;
  for (let p = 0; p < 2; p++) {
    for (let i = 0; i < PL.flowerDotCount; i++) {
      const wedge = Math.floor(dr() * F.wedgeCount);
      const th = -halfRad + ((wedge + 0.12 + dr() * 0.76) * 2 * halfRad) / F.wedgeCount;
      const r = F.innerR + 1.8 + Math.sqrt(dr()) * (F.arcBands[0][0] - F.innerR - 2.4);
      const lx = Math.sin(th) * r;
      const lz = F.apexLocalZ + Math.cos(th) * r;
      let wx;
      let wz;
      if (p === 0) {
        wx = lx;
        wz = apexSouth + lz;
      } else {
        wx = -lx;
        wz = apexNorth - lz;
      }
      const sc = range(dr, 0.13, 0.27);
      dummy.position.set(wx, 0.29, wz);
      dummy.scale.set(sc, sc * 0.72, sc);
      dummy.rotation.set(dr() * 0.6, dr() * 6.28, dr() * 0.6);
      dummy.updateMatrix();
      dots.setMatrixAt(di, dummy.matrix);
      dotMeta.push({ color: Math.floor(dr() * 5), shade: range(dr, 0.82, 1.08) });
      di++;
    }
  }
  for (const st of PL.flowerStrips) {
    for (let i = 0; i < 36; i++) {
      const sc = range(dr, 0.14, 0.25);
      dummy.position.set(st.x + range(dr, -st.w / 2 + 0.5, st.w / 2 - 0.5), 0.745, st.z + range(dr, -st.d / 2 + 0.35, st.d / 2 - 0.35));
      dummy.scale.set(sc, sc * 0.72, sc);
      dummy.rotation.set(dr() * 0.6, dr() * 6.28, dr() * 0.6);
      dummy.updateMatrix();
      dots.setMatrixAt(di, dummy.matrix);
      dotMeta.push({ color: Math.floor(dr() * 5), shade: range(dr, 0.82, 1.08) });
      di++;
    }
  }
  dots.count = di;
  dots.instanceMatrix.needsUpdate = true;
  dots.computeBoundingSphere();
  group.add(dots);

  /* ---------- 7. 季节更新 ---------- */
  const tmpColor = new THREE.Color();
  function setSeason(seasonKey) {
    const season = config.environment.seasons[seasonKey];
    if (!season) return;
    mats.bedA.color.set(season.bedA);
    mats.bedB.color.set(season.bedB);
    mats.flowerBand.color.set(season.flowerBand);
    mats.parterreBase.color.set(season.bedB).multiplyScalar(0.56);
    for (let i = 0; i < di; i++) {
      const m = dotMeta[i];
      tmpColor.set(season.flowerDots[m.color % season.flowerDots.length]).multiplyScalar(m.shade);
      dots.setColorAt(i, tmpColor);
    }
    dots.instanceColor.needsUpdate = true;
  }

  /* ---------- 8. 每帧更新：水面 / 动态喷泉 / 水滴 / 涟漪 / 水雾 ---------- */
  let jetLevel = 1; // 喷水强度平滑过渡（开/关不突变）
  const _p = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _up = new THREE.Vector3(0, 1, 0);

  function update(dt, elapsed, state) {
    const t = elapsed;
    const target = state.jetsOn ? 1 : 0;
    jetLevel += (target - jetLevel) * Math.min(1, dt * 5.5);
    if (Math.abs(target - jetLevel) < 0.004) jetLevel = target;
    const level = jetLevel;

    const wf = mats.waterFountain.uniforms;
    wf.uTime.value = t;
    wf.uTop.value.copy(state.skyTop);
    wf.uHorizon.value.copy(state.skyHorizon);
    wf.uSunDir.value.copy(state.sunDir);
    wf.uSunColor.value.copy(state.sunColor);
    wf.uLamp.value = state.lamps;
    wf.uJet.value = level;

    const wp = mats.waterPond.uniforms;
    wp.uTime.value = t;
    wp.uTop.value.copy(state.skyTop);
    wp.uHorizon.value.copy(state.skyHorizon);
    wp.uSunDir.value.copy(state.sunDir);
    wp.uSunColor.value.copy(state.sunColor);
    wp.uLamp.value = state.lamps;

    // 弧形水柱
    mats.jet.uniforms.uTime.value = t;
    mats.jet.uniforms.uOpacity.value = 0.9 * level;
    if (jetsMesh) jetsMesh.visible = level > 0.01;

    // 中央主水柱（高度与粗细随水压轻微脉动）
    const pu = mats.fountainPlume.uniforms;
    pu.uTime.value = t;
    pu.uOpacity.value = 0.92 * level;
    plume.visible = level > 0.01;
    if (plume.visible) {
      const pulse = 1 + Math.sin(t * 3.3) * 0.04 + Math.sin(t * 7.9 + 1.2) * 0.016;
      plume.scale.set(1 + Math.sin(t * 2.5 + 0.6) * 0.05, pulse * (0.35 + 0.65 * level), 1 + Math.cos(t * 2.2) * 0.05);
    }

    // 动态水滴（沿弧线流动 + 主水柱抛洒）
    drops.visible = level > 0.01;
    if (drops.visible) {
      for (let i = 0; i < dropList.length; i++) {
        const d = dropList[i];
        const u = (t * d.speed + d.phase) % 1;
        if (d.plume) {
          const yy = 0.42 + B.waterY + 4 * u * (1 - u) * d.h;
          const rr = 0.1 + d.radius * u;
          dummy.position.set(Math.cos(d.angle) * rr, yy, Math.sin(d.angle) * rr);
          dummy.quaternion.identity();
          const sc = d.size * level * (0.55 + 0.65 * (1 - u));
          dummy.scale.set(sc, sc * 1.7, sc);
        } else {
          d.curve.getPoint(u, _p);
          d.curve.getTangent(u, _tan).normalize();
          _q.setFromUnitVectors(_up, _tan);
          dummy.position.copy(_p);
          dummy.quaternion.copy(_q);
          const sc = d.size * level * (0.72 + 0.5 * Math.sin(u * Math.PI));
          dummy.scale.set(sc, sc * 3.6, sc);
        }
        dummy.updateMatrix();
        drops.setMatrixAt(i, dummy.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
      dropMat.opacity = 0.85 * Math.min(1, level * 1.25);
    }

    // 落水涟漪（向外扩散并淡出）
    for (let i = 0; i < ripples.length; i++) {
      const rm = ripples[i];
      rm.visible = level > 0.01;
      if (!rm.visible) continue;
      const u = (t * 0.42 + i / ripples.length) % 1;
      const rad = (0.42 + u * 0.74) * B.jetReach;
      rm.scale.set(rad, 1, rad);
      rm.material.opacity = (1 - u) * 0.36 * level;
    }

    // 水雾粒子
    mist.visible = level > 0.01;
    mistMat.opacity = 0.26 * (0.65 + 0.35 * state.lamps) * level;
    if (mist.visible) {
      for (let i = 0; i < mistSeed.length; i++) {
        const s = mistSeed[i];
        const age = (t * s.speed * 0.45 + s.phase) % 1;
        const rr = 0.8 + age * s.radius;
        mistPos[i * 3] = Math.cos(s.angle + age * 0.6) * rr;
        mistPos[i * 3 + 1] = 0.8 + Math.sin(age * Math.PI) * s.height * 0.82;
        mistPos[i * 3 + 2] = Math.sin(s.angle + age * 0.6) * rr;
      }
      mistGeo.attributes.position.needsUpdate = true;
    }
  }

  scene.add(group);
  return { group, fountain, setSeason, update, dots };
}

export default buildPlaza;
