import { registerStopLine } from './campus-transport.js';
import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b6a';
import * as THREE from './vendor/three/three.module.min.js';
import { stopMark } from './campus-streetscape.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { roadText } from './daum-approach.js?v=b6a';
import { tintRing } from './campus-fields.js?v=b6a';
import { addTrees } from './landscape.js?v=b6a';

const solid = (color) => new THREE.MeshStandardMaterial({ color, roughness: .96, side: THREE.DoubleSide });
const white = solid(0xece4d2);
const fadedWhite = solid(0xccc6b5);
const clayCurb = solid(0x9b544b);
const concreteCurb = solid(0xbbb6a1);
const hedgeLeaves = solid(0x6d8150);
const hedgeGeometry = new THREE.BoxGeometry(2, 2, 2, 4, 4, 4);
const hedgeVertices = hedgeGeometry.attributes.position;
for (let i = 0; i < hedgeVertices.count; i++) {
  const x = hedgeVertices.getX(i), y = hedgeVertices.getY(i), z = hedgeVertices.getZ(i);
  const inner = new THREE.Vector3(x, y, z).clampScalar(-.73, .73);
  const edge = new THREE.Vector3(x, y, z).sub(inner).normalize().multiplyScalar(.27);
  const profile = inner.add(edge).multiplyScalar(1 + .025 * Math.cos(x * 17 + y * 12 + z * 31));
  hedgeVertices.setXYZ(i, ...profile);
}
hedgeGeometry.computeVertexNormals();

function insertMesh(parent, label, points, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  if (material.map) setGroundUV(geometry);
  const layer = new THREE.Mesh(geometry, material);
  layer.name = label;
  layer.receiveShadow = true;
  parent.add(layer);
  return layer;
}

function cover(parent, name, ring, terrain, lift, material) {
  const patch = tintRing(ring, [], terrain, lift, material, name);
  if (material.map) setGroundUV(patch.geometry);
  parent.add(patch);
  return patch;
}

function pavedRoads(parent, layout, terrain) {
  const asphalt = groundMaterial('asphalt', 0x88837a);
  const crossingConcrete = groundMaterial('concrete', 0xc0b6a5);
  const asphaltVertices = [];
  const apronVertices = [];
  for (const { line, width_m: width } of layout.carriageways) {
    for (let i = 1; i < line.length; i++) drapedStrip(asphaltVertices, line[i - 1], line[i], width, terrain, .197);
  }
  for (const { line: [from, to], width_m: width, concrete } of layout.driveways) {
    drapedStrip(concrete ? apronVertices : asphaltVertices, from, to, width, terrain, concrete ? .210 : .195);
  }
  if (layout.gate_widening_xz_m) cover(parent, 'Loyola Boulevard · third entry lane at the gatehouse', layout.gate_widening_xz_m, terrain, .196, asphalt);
  insertMesh(parent, 'Loyola Boulevard · two asphalt carriageways and parking mouths', asphaltVertices, asphalt);
  insertMesh(parent, 'Lot A · concrete driveway thresholds', apronVertices, crossingConcrete);
}

function curbProfile(parent, terrain, records) {
  const faces = new Map([[clayCurb, []], [concreteCurb, []]]);
  for (const { line, red } of records) {
    const face = faces.get(red ? clayCurb : concreteCurb);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      drapedStrip(face, a, b, .15, terrain, .278);
      const pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.25);
      for (let j = 0; j < pieces; j++) {
        const point = (t, h) => {
          const x = THREE.MathUtils.lerp(a[0], b[0], t);
          const z = THREE.MathUtils.lerp(a[1], b[1], t);
          return [x, terrain.heightAt(x, z) + h, z];
        };
        const p = point(j / pieces, .199), q = point((j + 1) / pieces, .199);
        const u = point(j / pieces, .278), v = point((j + 1) / pieces, .278);
        face.push(...p, ...q, ...u, ...u, ...q, ...v);
      }
    }
  }
  insertMesh(parent,'Loyola Boulevard · red vertical curb faces',faces.get(clayCurb),clayCurb);
  insertMesh(parent,'Loyola Boulevard · median concrete curbs',faces.get(concreteCurb),concreteCurb);
}

function pavementMarks(roadMarkings, terrain, layout) {
  const markings = [];
  for (const { ends: [a, b], breadth_m: breadth } of layout.crossings) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const point = (s) => a.map((coordinate, axis) => THREE.MathUtils.lerp(coordinate, b[axis], s / length));
    for (let s = .35; s + .45 < length - .2; s += .95) {
      drapedStrip(markings, point(s), point(s + .43), breadth, terrain, .243);
    }
  }
  for (const [i, line] of layout.stop_bars.entries()) {
    const southbound = i === 0;
    const vertices = [];
    drapedStrip(vertices, ...line, .36, terrain, .243);
    const bar = insertMesh(roadMarkings, southbound ? 'Loyola Boulevard · Lot A southbound stop line'
      : 'Loyola Boulevard · Lot A northbound stop line', vertices, white);
    registerStopLine(bar, {
      id: southbound ? 'loyola-lot-a-southbound' : 'loyola-lot-a-northbound', line, width_m: .36,
      source_ids: layout.source_ids,
      ...(southbound && { board_id: 'lmu/traffic/lot-a-loyola-stop', control_id: 'node/7621560304' }),
    });
  }
  for (const { ends: [a,b], on_m: on, off_m: off } of layout.lane_lines) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const point = (t) => a.map((coordinate, axis) => THREE.MathUtils.lerp(coordinate,b[axis],t / length));
    for (let s=0; s < length; s += on + off) {
      drapedStrip(markings,point(s),point(Math.min(length,s+on)),.099,terrain,.233);
    }
  }
  insertMesh(roadMarkings, 'Loyola Boulevard · zebra crossings and lane lines', markings, white);
  for (const [x,z,heading] of layout.stop_words) {
    roadText(roadMarkings,terrain,'STOP',x,z,THREE.MathUtils.degToRad(heading),2.48,3.31);
  }
}

function parkingStalls(parent, roadMarkings, terrain, parking, lotRing, sourceIds) {
  const asphalt = cover(parent, 'Hannon Parking Lot · continuous asphalt', lotRing, terrain, .175, groundMaterial('asphalt',0x77736e));
  // Shared vertex of Lot A and way/817044123. Keep the support confined
  // to the rendered asphalt, including the cutouts along the north edge.
  const joint = lotRing.find(([x,z]) => Math.hypot(x+283.785,z-228.051)<.01);
  if (joint) asphalt.userData.gradeJoint = { point:joint, inner:2, outer:7 };
  const marks = [];
  const stalls = [];
  for (const [bank, { z_m: z, x_m: [west, east], count, offset_m: offset, depth_m: depth }] of parking.banks.entries()) {
    const mid = (x) => [x,z + (x - west) * .003];
    drapedStrip(marks, mid(west), mid(east), .095, terrain, .245);
    for (const side of [-1, 1]) {
      const dividers = Array.from({ length: count + 1 }, (_, i) => {
        const [x, middle] = mid(THREE.MathUtils.lerp(west, east, i / count));
        return [[x, middle], [x + offset * side, middle + depth * side]];
      });
      for (const [front, back] of dividers) drapedStrip(marks, front, back, .091, terrain, .245);
      stalls.push(...stallBands(dividers, `row-${bank + 1}-${side < 0 ? 'north' : 'south'}`));
    }
  }
  const paint = insertMesh(roadMarkings, 'Hannon Parking Lot · angled stall markings', marks, fadedWhite);
  indexParkingPaint(paint, parking.id, sourceIds, stalls, 'lot-a');
}

function hedges(parent, terrain, records) {
  const sizes = records.map(({ ends: [[x,z],[a,b]] }) => Math.ceil(Math.hypot(a-x,b-z) / .82));
  const instances = new THREE.InstancedMesh(hedgeGeometry, hedgeLeaves, sizes.reduce((a,b) => a + b, 0));
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  let slot = 0;
  for (const [i, { ends: [[x,z],[a,b]], height_m: height, width_m: width }] of records.entries()) {
    for (let j = 0; j < sizes[i]; j++) {
      const t = (j + .5) / sizes[i];
      const west = THREE.MathUtils.lerp(x,a,t), south = THREE.MathUtils.lerp(z,b,t);
      const noise = Math.sin(slot * 27.181);
      pose.position.set(west,terrain.heightAt(west,south) + height * .49,south);
      pose.rotation.y = Math.atan2(a - x,b - z);
      pose.scale.set(width * (.56 + noise * .035),height * (.51 - noise * .033),.47);
      pose.updateMatrix();
      instances.setMatrixAt(slot,pose.matrix);
      instances.setColorAt(slot,tint.setScalar(.75 + noise * .095));
      slot++;
    }
  }
  instances.name = 'Hannon Parking Lot · clipped street hedges at separate entrances';
  instances.castShadow = instances.receiveShadow = true;
  parent.add(instances);
}

export function addLoyolaCorridor(group, roadMarkings, signs, vegetation, terrain, layout, landSurfaces) {
  const corridor = new THREE.Group();
  corridor.name = 'Loyola Boulevard · Hannon Field and Lot A';
  const grass = groundMaterial('grass', 0x809452);
  const mulch = groundMaterial('soil', 0xa59877);
  for (const { ring, planted } of layout.islands) {
    cover(corridor, 'Loyola Boulevard · planted verge and traffic islands', ring, terrain, .226, planted ? mulch : grass);
  }
  pavedRoads(corridor,layout,terrain);
  curbProfile(corridor,terrain,layout.curbs);
  pavementMarks(roadMarkings,terrain,layout);
  const lot = landSurfaces.find(({ id }) => id === layout.parking.id);
  if (lot) parkingStalls(corridor,roadMarkings,terrain,layout.parking,lot.footprint_xz_m,layout.source_ids);
  const planting = new THREE.Group();
  planting.name = 'Loyola Boulevard · tree and hedge rows';
  hedges(planting,terrain,layout.hedges);
  addTrees(planting,layout.trees.map(([x,z,height,radius])=>({
    xz_m:[x,z], ground_m:terrain.heightAt(x,z), height_m:height, radius_m:radius, form:'broadleaf',
  })),solid(0x789257));
  for (const sign of layout.stops) stopMark(signs,sign,terrain.heightAt);
  vegetation.add(planting);
  group.add(corridor);
}
