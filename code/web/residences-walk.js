import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=outdoor-walks';

export function buildResidenceWalk(west, east, terrain, walkHeight, references) {
  const points = [...west.points, ...east.points.slice(1)];
  const edges = [...west.edges, ...east.edges];
  const stair = 'way/1077819764';
  const height = (way, x, z) => way === stair ? walkHeight(way, x, z) : terrain.heightAt(x, z) + 0.18;
  const { at, length, distances } = sampleMappedWalk({ points, edges }, height);
  return {
    points: points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'leavey', height),
    stageAt(metres) {
      if (metres >= length - 0.1) return 'O’Malley Lawn · east path';
      const edge = edges[distances.findIndex((end, index) => index > 0 && metres <= end) - 1];
      if (edge?.way === stair) return 'O’Malley Lawn · exterior steps';
      if (metres >= west.metres - 22) return 'O’Malley · courtyard approach';
      if (metres < 29) return 'LeVecke Bridge · Leavey side';
      return 'Leavey · outdoor plaza and residences';
    },
  };
}
