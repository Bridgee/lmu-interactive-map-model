import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

export function buildEastQuadWalk(mappedRoute, terrain, references) {
  const surface = (_way, x, z) => terrain.heightAt(x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mappedRoute, surface);
  const position = new THREE.Vector3();
  return {
    points: mappedRoute.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'east', surface),
    stageAt(metres) {
      if (metres >= length - 0.10) return 'Palm Quad · Doheny courtyard approach';
      const { x, z } = at(metres, position);
      if (z > -15) return 'Doolan / East Hall · engineering courtyard path';
      if (z > -110) return 'Ignatian Circle · east sidewalk';
      if (x < -58) return 'Ignatian Circle · Palm Walk junction';
      return 'East Quad · Palm North and Palm South';
    },
  };
}
