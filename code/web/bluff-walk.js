import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=outdoor-walks';

export function buildBluffWalk(mappedRoute, terrain, references = []) {
  const { length, at, distances } = sampleMappedWalk(mappedRoute, (_, x, z) => terrain.heightAt(x, z) + 0.17);
  const points = mappedRoute.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z));
  const turnFrom = points.at(-2);
  const finish = points.at(-1);
  const approachHeading = Math.atan2(finish.x - turnFrom.x, finish.z - turnFrom.z);
  const lookoutHeading = Math.PI - THREE.MathUtils.degToRad(310);
  const bias = Math.atan2(Math.sin(lookoutHeading - approachHeading), Math.cos(lookoutHeading - approachHeading));
  const stageAt = (metres) => {
    if (metres >= length - 0.1) return 'Sculpture Garden · view from the mapped path';
    return metres < distances[2] ? 'Sacred Heart Chapel · west path' : 'Bluff · Sculpture Garden approach';
  };
  const shots = [
    ...buildReferenceShots(references, 'bluff', (_, x, z) => terrain.heightAt(x, z) + 0.17),
    { id: 'BL-NW', label: 'Bluff · toward Santa Monica Mountains', distance: length, compassDegrees: 310, pitch: -0.092,
      fieldCue: 'Match the northwest view from the outdoor path. Keep the path edge and distant ridge in the frame.' },
    { id: 'BL-W', label: 'Bluff · toward the coast', distance: length, compassDegrees: 268, pitch: -0.060,
      fieldCue: 'Match the western view with the bluff slope and the coast in the distance.' },
  ];
  return { points, length, at, shots, stageAt, duration: length / WALK_SPEED,
    headingBias: (metres) => bias * THREE.MathUtils.smoothstep(metres, length - 4.4, length) };
}

export function buildTongvaWalk(scene, terrain, bluff, references) {
  const { way_id: id, start_node: first, stop_node: last } = bluff.outer_walk;
  const way = scene.highways.find(({ id: wayId }) => wayId === id);
  if (!way?.pedestrian_candidate || way.access === 'private' || way.foot === 'no') return null;
  const start = way.osm_node_ids.indexOf(first);
  const stop = way.osm_node_ids.indexOf(last);
  if (start < 0 || stop <= start) return null;
  const path = way.centerline_xz_m.slice(start, stop + 1);
  const points = [...path, ...bluff.tongva.approach_xz_m.slice(1)];
  const edges = points.slice(1).map(([x, z], i) => ({
    way: i < path.length - 1 ? id : 'lmu/tongva-terrace-approach',
    metres: Math.hypot(x - points[i][0], z - points[i][1]),
  }));
  const surface = (_, x, z) => terrain.heightAt(x, z) + 0.20;
  const { length, at, distances } = sampleMappedWalk({ points, edges }, surface);
  const heading = Math.PI - THREE.MathUtils.degToRad(305);
  const final = points.at(-1);
  const previous = points.at(-2);
  const approach = Math.atan2(final[0] - previous[0], final[1] - previous[1]);
  const bias = Math.atan2(Math.sin(heading - approach), Math.cos(heading - approach));
  const shots = [
    { id: 'TM-WALK', distance: length, label: 'Tongva Memorial · plaza approach', compassDegrees: 305, pitch: -0.14,
      fieldCue: 'From the approach, keep the low stone benches and the coastal horizon in frame.' },
    ...buildReferenceShots(references, 'tongva', surface),
  ];
  const stageAt = (metres) => {
    if (metres >= length - 0.1) return 'Tongva Memorial · terrace edge';
    return metres >= distances[path.length - 1] ? 'Tongva Memorial · approach spur' : 'Bluff · outer walking path';
  };
  return {
    points: points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, shots, stageAt, duration: length / WALK_SPEED,
    headingBias: (metres) => bias * THREE.MathUtils.smoothstep(metres, length - 4, length),
  };
}
