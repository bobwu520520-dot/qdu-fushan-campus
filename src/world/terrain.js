import * as THREE from 'three';

/**
 * 场地地面：
 *  - 校园高精度总图平面（480m × 540m），覆盖道路、铺装、草坪、停车位、园路等底图；
 *  - 远景大地平面（3200m × 3200m），承接城市与山体。
 */
export function buildTerrain({ scene, config, mats }) {
  const group = new THREE.Group();
  group.name = 'terrain';

  const S = config.world.site;
  const w = S.xMax - S.xMin;
  const d = S.zMax - S.zMin;
  const siteGeo = new THREE.PlaneGeometry(w, d, 1, 1);
  siteGeo.rotateX(-Math.PI / 2);
  const site = new THREE.Mesh(siteGeo, mats.groundSite);
  site.position.set((S.xMin + S.xMax) / 2, 0, (S.zMin + S.zMax) / 2);
  site.receiveShadow = true;
  site.name = 'campus-site';
  group.add(site);

  const outerGeo = new THREE.PlaneGeometry(config.world.outer.size, config.world.outer.size, 1, 1);
  outerGeo.rotateX(-Math.PI / 2);
  const outer = new THREE.Mesh(outerGeo, mats.groundOuter);
  outer.position.set(0, config.world.outer.y, -100);
  outer.receiveShadow = false;
  outer.name = 'outer-ground';
  group.add(outer);

  // 校园南侧城市人行道外缘：一条低矮路缘石，强化校门前的边界
  const curbMat = mats.granite;
  const curbGeo = new THREE.BoxGeometry(480, 0.22, 0.5);
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.set(0, 0.11, 190.3);
  curb.receiveShadow = true;
  group.add(curb);

  scene.add(group);
  return { group, site, outer };
}

export default buildTerrain;
