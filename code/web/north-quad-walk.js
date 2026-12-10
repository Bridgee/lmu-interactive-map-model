import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

export function buildNorthQuadWalk(mappedRoute, terrain, references) {
  const surface = (_way, x, z) => terrain.heightAt(x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mappedRoute, surface);
  const position = new THREE.Vector3();
  return {
    points: mappedRoute.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'north', surface),
    stageAt(metres) {
      if (metres >= length - 0.10) return 'Founders Pavilion · outdoor court approach';
      const { x, z } = at(metres, position);
      if (x < -174) return 'Sacred Heart Chapel · Ignatian Circle crossing';
      if (x < -82 && z > -288) return 'North of Sunken Garden · residence path';
      return 'North Quad · Founders Pavilion approach';
    },
  };
}
