import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=outdoor-walks';

export function buildAthleticsWalk(approach, fields, terrain, stations) {
  const mapped = { points: [...approach.points, ...fields.points.slice(1)], edges: [...approach.edges, ...fields.edges] };
  const heightAt = (_, x, z) => terrain.heightAt(x, z) + 0.18;
  const { length, distances, at } = sampleMappedWalk(mapped, heightAt);
  const plazaIndex = mapped.edges.findIndex(({ way }) => way === 'lmu/athletics-south-plaza');
  const shots = buildReferenceShots(stations, 'athletics', heightAt);
  for (const shot of shots) {
    const [x, z] = shot.xz;
    const index = mapped.points.findIndex(([a, b]) => Math.hypot(a - x, b - z) < 0.01);
    if (index >= 0) shot.distance = distances[index];
  }
  const points = mapped.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z));
  function stageAt(metres) {
    if (metres >= length - 0.1) return 'Page Stadium · northwest outdoor plaza';
    if (metres < approach.metres * 0.35) return 'Burns Recreation · west approach';
    if (plazaIndex >= 0 && metres >= distances[plazaIndex] && metres < distances[plazaIndex + 1]) {
      return 'Gersten south plaza · imagery-traced connection';
    }
    return metres < approach.metres ? 'Gersten Pavilion · west and southwest paths' : 'Athletics · outdoor stadium paths';
  }
  return { points, length, at, shots, stageAt, duration: length / WALK_SPEED };
}
