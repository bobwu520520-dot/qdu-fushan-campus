import { buildTerrain } from './terrain.js';
import { buildStreets } from './streets.js';
import { buildGate } from './gate.js';
import { buildPlaza } from './plaza.js';
import { buildLibrary } from './library.js';
import { buildTowers } from './towers.js';
import { buildCampus } from './campus.js';
import { buildProps } from './props.js';
import { buildLabels } from './labels.js';

/**
 * 静态世界总装：地形、校门、百卉广场、图书馆、双子楼、周边校园、道具、地标标签。
 */
export function buildWorld({ scene, config, mats, textures, quality }) {
  const terrain = buildTerrain({ scene, config, mats });
  const streets = buildStreets({ scene, config, mats });
  const gate = buildGate({ scene, config, mats });
  const plaza = buildPlaza({ scene, config, mats, quality });
  const library = buildLibrary({ scene, config, mats });
  const towers = buildTowers({ scene, config, mats });
  const campus = buildCampus({ scene, config, mats, textures, quality });
  const props = buildProps({ scene, config, mats, quality });
  const labels = buildLabels({ scene, config });

  function setSeason(seasonKey) {
    plaza.setSeason(seasonKey);
    campus.setSeason(seasonKey);
  }

  function setTime(hours) {
    campus.setTime(hours);
  }

  function update(dt, elapsed, state) {
    plaza.update(dt, elapsed, state);
    props.update(dt, elapsed, state);
    campus.setTime(state.time);
  }

  return {
    terrain,
    streets,
    gate,
    plaza,
    library,
    towers,
    campus,
    props,
    labels,
    setSeason,
    setTime,
    update,
    setLabelsVisible: labels.setVisible
  };
}

export default buildWorld;
