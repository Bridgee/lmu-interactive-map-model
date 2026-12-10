import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=lot-g-surface';
import { drapedStrip } from './campus-terrain.js';

const finish = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.96, side: THREE.DoubleSide });
const concrete = finish(0xc7c4b8);
const walkway = finish(0xd4cec0);
const joints = finish(0xa4a098);
const seatWall = finish(0xb8b2a3);
const wallCap = finish(0xc8c5bb);
const turf = finish(0x879556);
const mulch = finish(0xbab197);
const pebbles = finish(0xd5cec0);
const drain = finish(0x696960);
const unitBox = new THREE.BoxGeometry();

function rectangle([west, north, east, south]) {
  return [[west, north], [east, north], [east, south], [west, south]];
}

function groundMesh(group, name, positions, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function boxAlong(group, terrain, a, b, bottom, height, width, finish, name) {
  const [x,z] = a, [xx,zz] = b;
  const start = new THREE.Vector3(x, terrain.heightAt(x,z) + bottom + height/2, z);
  const end = new THREE.Vector3(xx, terrain.heightAt(xx,zz) + bottom + height/2, zz);
  const direction = end.clone().sub(start);
  const mesh = new THREE.Mesh(unitBox, finish);
  mesh.position.copy(start).lerp(end, .5);
  mesh.scale.set(direction.length(), height, width);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0), direction.normalize());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = name;
  group.add(mesh);
}

function pebbleTexture() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const tone = 212 + Math.round(37 * seed(i * 7.01));
    pixels.set([tone, tone - 2, tone - 4, 255], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function paveCourt(group, terrain, layout) {
  const seams = [];
  const textured = concrete.clone();
  textured.color.setHex(0xdbd9d0);
  textured.map = pebbleTexture();
  for (const {bounds, spacing, texture} of layout.paving) {
    const material = texture === 'aggregate' ? textured : walkway;
    const paving = tintRing(rectangle(bounds), [], terrain, .249, material, `Palm Quad · ${texture} paving`);
    if (material.map) {
      const points = paving.geometry.attributes.position;
      const uv = [];
      for (let i = 0; i < points.count; i++) uv.push(points.getX(i) / .82, points.getZ(i) / .82);
      paving.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    }
    group.add(paving);
    const [west,north,east,south] = bounds;
    for (let z = north + spacing[1]; z < south - .08; z += spacing[1]) {
      drapedStrip(seams, [west,z], [east,z], .017, terrain, .259);
    }
    for (let x = west + spacing[0]; x < east - .08; x += spacing[0]) {
      drapedStrip(seams, [x,north], [x,south], .018, terrain, .259);
    }
  }
  groundMesh(group, 'Palm Quad · pavement control joints', seams, joints);
  for (const [x,z] of layout.utility_covers_xz_m) {
    const cover = new THREE.Mesh(new THREE.CircleGeometry(.27,21).rotateX(-Math.PI/2), drain);
    cover.name = 'Palm Quad · flush utility cover';
    cover.position.set(x, terrain.heightAt(x,z) + .263, z);
    cover.receiveShadow = true;
    group.add(cover);
  }
}

function seed(x) {
  const number = Math.sin(x * 78.233 + 55.93) * 43758.5453;
  return number - Math.floor(number);
}

function plantDryVerge(group, terrain, verge) {
  const stoneGeometry = new THREE.IcosahedronGeometry(1, 0);
  const rockBatch = new THREE.InstancedMesh(stoneGeometry, pebbles, verge.stone_count);
  const grassFinish = finish(0xffffff);
  const bunches = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), grassFinish, verge.grass_count * 4);
  rockBatch.name = 'Palm North · dry-swale stones';
  bunches.name = 'Palm North · sage-green grasses and groundcover';
  const shades = [0x829078, 0x798458, 0x9a9d75, 0x718773].map((color) => new THREE.Color(color));
  const pose = new THREE.Object3D();
  const [a,b] = verge.drain_xz_m;
  const detail = [];
  drapedStrip(detail, a, b, verge.stone_width_m, terrain, .076);
  groundMesh(group, 'Palm North · pale gravel swale edge', detail, pebbles);
  for (let i = 0; i < verge.stone_count; i++) {
    const t = (i + .5) / verge.stone_count;
    const x = THREE.MathUtils.lerp(a[0],b[0],t) + (seed(i)-.5) * verge.stone_width_m;
    const z = THREE.MathUtils.lerp(a[1],b[1],t);
    const size = .09 + seed(i+13) * .09;
    pose.position.set(x, terrain.heightAt(x,z) + .086, z);
    pose.rotation.y = 6.28 * seed(i+54);
    pose.scale.set(size, size*.55, size*.81);
    pose.updateMatrix();
    rockBatch.setMatrixAt(i, pose.matrix);
  }
  const [near, far] = verge.grass_edge_xz_m;
  for (let i = 0; i < verge.grass_count; i++) {
    const t = (i + .5) / verge.grass_count;
    const x = THREE.MathUtils.lerp(near[0], far[0], t) + seed(i+162)*1.67;
    const z = THREE.MathUtils.lerp(near[1], far[1], t);
    const size = seed(i+81) * .26 + .22;
    for (let stem = 0; stem < 4; stem++) {
      const id = i * 4 + stem;
      pose.position.set(x+(stem-1.5)*size*.37, terrain.heightAt(x,z)+size*.62+.10, z+size*(seed(id+185)-.5));
      pose.rotation.set(0, id*.6, (stem-1.5)*.16);
      pose.scale.set(size*.53,size*(.64+seed(id+29)*.57),size*.49);
      pose.updateMatrix();
      bunches.setMatrixAt(id, pose.matrix);
      bunches.setColorAt(id, shades[(i+stem)%shades.length]);
    }
    pose.rotation.set(0,0,0);
  }
  rockBatch.castShadow = rockBatch.receiveShadow = true;
  bunches.castShadow = bunches.receiveShadow = true;
  group.add(rockBatch, bunches);
}

export function addPalmCourtDetail(group, vegetation, terrain, layout) {
  paveCourt(group, terrain, layout);
  for (const ring of layout.lawn_rings_xz_m) {
    vegetation.add(tintRing(ring, [], terrain, .14, turf, 'Palm Quad · lawn edge'));
  }
  for (const ring of layout.gravel_rings_xz_m) {
    vegetation.add(tintRing(ring, [], terrain, .095, mulch, 'Palm Quad · drought-tolerant planting bed'));
  }
  for (const [from,to] of layout.seat_walls_xz_m) {
    boxAlong(group, terrain, from, to, .14, .35, .36, seatWall, 'Palm Quad · low concrete seat wall');
    boxAlong(group, terrain, from, to, .49, .065, .42, wallCap, 'Palm Quad · seat wall cap');
  }
  plantDryVerge(vegetation, terrain, layout.dry_verge);
}
