// Walking pieces the OpenStreetMap copy lacks, kept as plain records: "recorded_walks" in westchester_landmark_sites.json.
// Each has its nodes, its line in campus metres, the evidence and, where it leaves the ground, the height above sea level at each point.
import * as THREE from './vendor/three/three.module.min.js';

/** Put the first node of a recorded walk into the mapped way it starts from. */
function joinWay(data, { nodes: [node], points_xz_m: [[x, z]], join }) {
  const way = data.highways.find(({ id }) => id === join.way);
  if (!way || way.osm_node_ids.includes(node)) return;
  const line = way.centerline_xz_m, away = line.slice(1).map((b, i) => {
    const a = line[i], dx = b[0] - a[0], dz = b[1] - a[1], t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
  });
  const i = away.indexOf(Math.min(...away)) + 1;
  way.osm_node_ids.splice(i, 0, node);
  way.centerline_xz_m.splice(i, 0, [x, z]);
  if (way.vehicle_candidate) (way.walk_only_nodes ??= []).push(node);      // the lane itself goes on without a break
}

export function addRecordedWalks(data, records) {
  for (const walk of records ?? []) {
    if (data.highways.some(({ id }) => id === walk.id)) continue;
    if (walk.join) joinWay(data, walk);
    const { nodes, points_xz_m: points } = walk, inner = points.slice(1, -1).map((_, i) => `${walk.id}/${i + 1}`);
    data.highways.push({
      id: walk.id, name: walk.name, highway: walk.highway, ...(walk.footway && { footway: walk.footway }), surface: walk.surface,
      width: String(walk.width_m), ...(walk.step_count && { step_count: walk.step_count, handrail: 'yes' }),
      pedestrian_candidate: true, vehicle_candidate: false, ...(walk.drawn_by !== 'map' && { authored_pavement: true }),
      osm_node_ids: [nodes[0], ...inner, nodes[1]], centerline_xz_m: points, reference_alignment: walk.source_ids, source_ids: walk.source_ids,
    });
    if (walk.endpoint && !data.route_endpoints.walk.some(({ id }) => id === walk.endpoint.id)) data.route_endpoints.walk.push({ ...walk.endpoint, node: nodes[1] });
  }
}

/** Places on mapped walks from which a building without a known door is reached. */
export function addRecordedApproaches(data, records) {
  for (const { id, label, node } of records ?? []) if (!data.route_endpoints.walk.some((point) => point.id === id)) data.route_endpoints.walk.push({ id, label, node });
}

/** Heights of the pieces that do not lie on the ground, by way id. */
export function recordedWalkProfiles(records, reference) {
  const profiles = [];
  for (const walk of records ?? []) {
    if (!walk.levels_m) continue;
    const points = walk.points_xz_m, levels = walk.levels_m.map((v) => v - reference);
    profiles.push([walk.id, {
      width: walk.width_m, authoredSurface: true, elevatedWalk: true, stairs: walk.highway === 'steps',
      heightAt(x, z) {
        let near = Infinity, height = levels[0];
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]], dx = b[0] - a[0], dz = b[1] - a[1];
          const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
          const away = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
          if (away < near) [near, height] = [away, THREE.MathUtils.lerp(levels[i - 1], levels[i], t)];
        }
        return height;
      },
    }]);
  }
  return profiles;
}
