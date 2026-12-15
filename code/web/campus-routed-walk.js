import * as THREE from './vendor/three/three.module.min.js';
import { sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

function contains(x, z, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1];
    const [c, d] = ring[i];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

export function buildRoutedWalk(mapped, data, terrain, walkHeight, from, to, passages = [], { mode = 'walk' } = {}) {
  const driving = mode === 'drive';
  const elevated = data.elevated_ways ?? {};
  const sharedAisles = new Set((data.highways ?? []).filter(({ shared_parking_access }) => shared_parking_access).map(({ id }) => id));
  function surface(way, x, z) {
    const height = walkHeight(way, x, z);
    return height === terrain.heightAt(x, z) && !elevated[way] ? height + 0.18 : height;
  }
  const sampled = sampleMappedWalk(mapped, surface);
  const inset = Math.min(1.85, sampled.length * 0.11);
  const portal = !driving && data.route_endpoints?.walk.find(({ id }) => id === 'university-bridge')?.label;
  const first = portal && from === portal ? inset : 0;
  const length = sampled.length - first - (portal && to === portal ? inset : 0);
  const at = (m, point) => sampled.at(THREE.MathUtils.clamp(m, 0, length) + first, point);
  const limits = data.buildings.map(({ id, footprint_xz_m: shell, inner_rings_xz_m: courts = [] }) => {
    const xs = shell.map(([x]) => x), zs = shell.map(([, z]) => z);
    const passageRings = passages.filter(p => p.building_id === id).map(p => p.clearance_boundary_xz_m);
    return { shell, courts, passageRings, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
  });
  const heightProbe = new THREE.Vector3();
  const clearAt = (m) => {
    const { x, z } = at(m, heightProbe);
    return !limits.some(({ shell, courts, passageRings, west, east, north, south }) => {
      if (x <= west || x >= east || z <= north || z >= south || !contains(x, z, shell)) return false;
      if (passageRings.some(ring => contains(x, z, ring))) return false;
      return !courts.some((ring) => contains(x, z, ring));
    });
  };
  for (let m = 0; m < length; m += 0.50) {
    if (!clearAt(m)) return null;
  }
  if (!clearAt(length)) return null;

  return {
    points: mapped.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    shots: [],
    at, length, duration: length / WALK_SPEED,
    stageAt(metres) {
      if (metres < 0.20) return from;
      if (metres >= length - 0.12) return to;
      const next = sampled.distances.findIndex((distance, index) => index > 0 && distance >= metres + first);
      const segment = mapped.edges[next - 1];
      at(metres, heightProbe);
      if (driving) return segment.road ?? 'Driving route';
      if (elevated[segment.way]?.bridge) return 'LeVecke Bridge · elevated walkway';
      for (const passage of passages) {
        const rings = passage.canopy_parts?.map(({outer_xz_m}) => outer_xz_m) ?? [passage.clearance_boundary_xz_m];
        if (rings.some(ring => contains(heightProbe.x,heightProbe.z,ring))) return passage.label;
      }
      if (segment.stairs) return 'Mapped steps';
      if (segment.crossing) return 'Pedestrian crossing';
      if (sharedAisles.has(segment.way)) return 'Shared parking aisle';
      return segment.road ?? `Toward ${to.split(' · ')[0]}`;
    },
  };
}
