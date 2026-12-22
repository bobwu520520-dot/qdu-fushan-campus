import { buildMountains } from './mountains.js';
import { buildTrees } from './trees.js';
import { buildParticles } from './particles.js';

/**
 * 自然景观总装：浮山、树木灌木、季节粒子。
 */
export function buildNature({ scene, config, mats, quality }) {
  const mountains = buildMountains({ scene, config, mats });
  const trees = buildTrees({ scene, config, mats, quality });
  const particles = buildParticles({ scene, config, mats, quality });

  function setSeason(key) {
    trees.applySeason(key);
    particles.setSeason(key);
  }

  function update(dt, elapsed, state) {
    particles.update(dt, elapsed, state);
  }

  return { mountains, trees, particles, setSeason, update };
}

export default buildNature;
