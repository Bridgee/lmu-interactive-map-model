import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=ground-extent-2';
import { laneLayerId } from './campus-map-layers.js';

// One line per lane, a layer of its own above the corridors. A darker line has a
// sourced lane count, a paler one an assumed count.
const known = new THREE.Color(0x255f9e), assumed = new THREE.Color(0x86acd4);
const width = .46, turnWidth = .24, spacing = 22;

const lengthOf = (line) => line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);

function pointOn(line, distance) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const metres = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if ((distance <= metres || i === line.length - 1) && metres > 0) {
      const [ux, uz] = [(b[0] - a[0]) / metres, (b[1] - a[1]) / metres];
      return { x: a[0] + ux * distance, z: a[1] + uz * distance, ux, uz };
    }
    distance -= metres;
  }
  return null;
}

// Two points around the middle of a lane, for an arrow pointing along it
export function laneMiddle(line, reach = 6) {
  const p = pointOn(line, lengthOf(line) / 2);
  return [[p.x - p.ux * reach, p.z - p.uz * reach], [p.x + p.ux * reach, p.z + p.uz * reach]];
}

export function drawLanes(lanes, surfaceFor, terrain, arrow) {
  const positions = [], colors = [], ranges = [], byRoad = new Map(), travelled = new Map();
  function add(ids, way, sourced, draw) {
    const surface = surfaceFor(way), lift = surface === terrain ? .305 : .1;
    const start = positions.length / 3;
    draw(surface, surface === terrain ? lift : () => lift, lift);
    const count = positions.length / 3 - start, { r, g, b } = sourced ? known : assumed;
    for (let i = 0; i < count; i++) colors.push(r, g, b);
    if (count) ranges.push({ start, count, ids, lift });
  }
  const strip = (line, size, surface, lift) => {
    for (let i = 1; i < line.length; i++) drapedStrip(positions, line[i - 1], line[i], size, surface, lift, .001, true);
  };
  for (const { ids, way, turn, known: sourced, line } of lanes.links) {
    for (const id of ids) byRoad.set(id, [line]);
    add(ids, way, sourced, (surface, lift) => strip(line, turn ? turnWidth : width, surface, lift));
  }
  for (const { ids, way, known: sourced, lanes: lines } of lanes.roads) {
    const shared = ids.length === 2;
    for (const id of ids) byRoad.set(id, lines);
    add(ids, way, sourced, (surface, lift, metres) => {
      for (const line of lines) strip(line, width, surface, lift);
      const length = lengthOf(lines[0]);
      const since = (travelled.get(way) ?? spacing / 2) + length;
      if (since < spacing || length < 5) { travelled.set(way, since); return; }
      travelled.set(way, 0);
      const heads = Math.max(1, Math.floor(length / spacing));
      for (const line of lines) for (let n = 0; n < heads; n++) {
        const p = pointOn(line, length * (n + .5) / heads);
        for (const sign of shared ? [1, -1] : [1]) {
          const at = [p.x + p.ux * (shared ? 1.1 * sign : 0), p.z + p.uz * (shared ? 1.1 * sign : 0)];
          const reach = 3 * sign;
          arrow(positions, [at[0] - p.ux * reach, at[1] - p.uz * reach], [at[0] + p.ux * reach, at[1] + p.uz * reach], surface, 2.2, metres + .012);
        }
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const layer = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  layer.name = 'Driving lanes';
  layer.userData.mapLayerId = laneLayerId;
  layer.receiveShadow = true;
  layer.userData.featureRanges = ranges;
  return { layer, byRoad };
}
