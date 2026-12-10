import * as THREE from './vendor/three/three.module.min.js';
import { WALK_SPEED, buildReferenceShots, sampleMappedWalk } from './walk.js?v=outdoor-walks';

const DOOR_STANDOFF = 2.0;

export function buildBridgeWalk(mappedRoute, profiles, walkHeight, stations) {
  const { edges } = mappedRoute;
  const bridgeStart = edges.findIndex(({ way }) => profiles[way]?.bridge);
  const landingStart = edges.findIndex(({ way }, index) => index > bridgeStart && !profiles[way]?.bridge);
  if (bridgeStart < 0 || landingStart < 0 || edges.at(-1).metres <= DOOR_STANDOFF) return null;

  const { distances, length, at } = sampleMappedWalk(mappedRoute, walkHeight, DOOR_STANDOFF);
  function stageAt(distance) {
    if (distance >= length - 0.1) return 'University Hall · outside the fourth-floor bridge doors';
    if (distance < distances[bridgeStart]) return 'Leavey residences · bridge approach';
    if (distance < distances[landingStart]) return 'LeVecke Bridge · above LMU Drive';
    return 'University Hall · fourth-floor bridge landing';
  }

  const shots = buildReferenceShots(stations, 'bridge', walkHeight);
  const samples = Array.from({ length: Math.ceil(length) + 1 }, (_, i) => at(i, new THREE.Vector3()));
  for (const shot of shots) {
    const [x, z] = shot.xz;
    let closest = Infinity;
    samples.forEach((point, index) => {
      const distance = Math.hypot(point.x - x, point.z - z);
      if (distance >= closest) return;
      closest = distance;
      shot.distance = Math.min(index, length);
    });
  }
  return { points: samples, shots, length, duration: length / WALK_SPEED, at, stageAt };
}
