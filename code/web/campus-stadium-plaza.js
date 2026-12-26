import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b7a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

const box = new THREE.BoxGeometry();
const masonry = new THREE.MeshStandardMaterial({ color: 0xb5ad98, roughness: .92 });
const cap = new THREE.MeshStandardMaterial({ color: 0xc5bdac, roughness: .9 });
const steel = new THREE.MeshStandardMaterial({ color: 0x55584f, roughness: .71 });
const grille = new THREE.MeshStandardMaterial({ color: 0x77786f, roughness: .72 });

function member(group, name, material, start, end, height, width) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const delta = b.clone().sub(a);
  const mesh = new THREE.Mesh(box, material);
  mesh.name = name;
  mesh.scale.set(delta.length(), height, width);
  mesh.position.copy(a).lerp(b, .5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), delta.normalize());
  mesh.receiveShadow = true;
  mesh.castShadow = height > .17;
  group.add(mesh);
}

function pavement(group, name, surface, ring, terrain, height) {
  const mesh = tintRing(ring, [], terrain, height, surface, name);
  setGroundUV(mesh.geometry);
  group.add(mesh);
}

function bands(group, name, surface, strips, terrain) {
  const positions = [];
  for (const { points, width, height } of strips) {
    for (let i = 1; i < points.length; i++) {
      drapedStrip(positions, points[i - 1], points[i], width, terrain, height);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function retainingWall(group, line, terrain) {
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    const courses = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / .75));
    const point = (fraction, height) => {
      const x = THREE.MathUtils.lerp(p[0], q[0], fraction);
      const z = THREE.MathUtils.lerp(p[1], q[1], fraction);
      return [x, terrain.heightAt(x, z) + height, z];
    };
    for (let j = 0; j < courses; j++) {
      const lo = j / courses, hi = (j + 1) / courses;
      member(group, 'Athletics turnaround · curved masonry blocks', masonry,
        point(lo + .013, .41), point(hi - .013, .41), .68, .36);
      member(group, 'Athletics turnaround · low wall coping', cap, point(lo,.79), point(hi,.79), .11, .47);
    }
  }
}

function drain(group, terrain, [x,z]) {
  const height = terrain.heightAt(x,z) + .218;
  member(group, 'Athletics turnaround · square drain collar', cap, [x-.36,height,z],[x+.36,height,z],.070,.66);
  member(group, 'Athletics turnaround · drain opening', steel, [x-.25,height+.038,z],[x+.25,height+.038,z],.018,.47);
  for (let i = -4; i <= 4; i++) {
    const left = x + i * .049;
    member(group, 'Athletics turnaround · drain grate bar', grille,
      [left,height+.051,z-.208],[left,height+.051,z+.208],.021,.023);
  }
}

export function buildStadiumPlaza(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Athletics approach · service paving, grass islands and Pride Park';
  const asphalt = groundMaterial('asphalt', 0x797975);
  const concrete = groundMaterial('concrete', 0xd0c4b3);
  const brick = groundMaterial('pavers', 0xbf997d);
  const grass = groundMaterial('grass', 0x768b50);
  pavement(group, 'Gersten south · asphalt service apron', asphalt, layout.service_apron_xz_m, terrain, .202);
  bands(group, 'Gersten south · separate north sidewalk and turnaround paths', concrete,
    layout.edge_walks.map((points, i) => ({ points, width: layout.edge_walk_width_m[i], height: .223 })), terrain);
  pavement(group, 'Gersten south · asphalt cart path', asphalt, layout.cart_path_xz_m, terrain, .204);
  for (const ring of layout.concrete_xz_m) pavement(group, 'Gersten south · concrete yard edge', concrete, ring, terrain, .214);
  bands(group, 'Gersten south · transverse concrete threshold', concrete,
    [{points:[[-106.57,242.04],[-106.5,248.16]], width:.38, height:.222}], terrain);
  for (const ring of layout.lawns) {
    pavement(group, 'Athletics turnaround · raised lawn surface', grass, ring, terrain, .139);
  }
  bands(group, 'Athletics turnaround · curved perimeter curb', concrete,
    layout.lawns.map(points => ({ points, width: .16, height: .181 })), terrain);
  for (const line of layout.wall_lines) retainingWall(group, line, terrain);
  for (const point of layout.drain_centers_xz_m) drain(group, terrain, point);
  pavement(group, 'Page Stadium · Pride Park round brick plaza', brick, layout.pride_apron_xz_m, terrain, .218);
  pavement(group, 'Page Stadium · Pride Park pale centre', concrete, layout.pride_court_xz_m, terrain, .226);
  bands(group, 'Page Stadium · Pride Park brick walks', brick,
    layout.pride_walks.map((points, i) => ({ points, width: layout.pride_walk_width_m[i], height: .22 })), terrain);
  return group;
}
