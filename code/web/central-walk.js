import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

export function buildMallWalk(mappedRoute, terrain, stairways, walkHeight, references) {
  const modeledStairs = new Set(stairways.map(({ way_id: id }) => id));
  const surface = (way, x, z) => modeledStairs.has(way) ? walkHeight(way, x, z) : terrain.heightAt(x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mappedRoute, surface);
  const stagePosition = new THREE.Vector3();
  return {
    points: mappedRoute.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'mall', surface),
    stageAt(metres) {
      if (metres >= length - 0.10) return 'Alumni Mall · Loyola flagpoles';
      const { z } = at(metres, stagePosition);
      if (z < -261) return 'Sacred Heart Chapel · Ignatian Circle crossing';
      if (z < -197) return 'Sunken Garden · lawn path';
      if (z < -156) return 'Regents Terrace · steps and upper plaza';
      return 'Alumni Mall · north–south walkway';
    },
  };
}
