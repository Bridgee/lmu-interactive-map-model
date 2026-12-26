import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial } from './campus-ground-material.js';

const cube = new THREE.BoxGeometry(1, 1, 1);
const paint = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const concrete = paint(0xc5c0b3), coping = paint(0xaaa59a), steel = paint(0x7d817b), dark = paint(0x33393b);
const canopy = paint(0xc9d3c0, { transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
const pane = paint(0x9fb3b3, { transparent: true, opacity: 0.35, side: THREE.DoubleSide });
const paving = groundMaterial('concrete', 0xc3bbaa);
const bamboo = paint(0xb59a4c), leaf = paint(0x7d9a45), shrub = paint(0x4d6638);

function box(group, name, material, x, y, z, w, h, d, flags) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = mesh.receiveShadow = true;
  Object.assign(mesh.userData, flags);
  group.add(mesh);
  return mesh;
}

/** An upright wall along z whose bottom and top each run straight from one end to the other. */
function slopedWall(group, name, material, x, thick, [z0, low0, high0], [z1, low1, high1]) {
  const c = [];
  for (const [z, low, high] of [[z0, low0, high0], [z1, low1, high1]]) for (const side of [-1, 1]) for (const y of [low, high]) c.push([x + side * thick / 2, y, z]);
  const at = [];
  for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [1, 5, 7, 3], [0, 2, 6, 4]]) for (const i of [0, 1, 2, 0, 2, 3]) at.push(...c[f[i]]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  material.side = THREE.DoubleSide;
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.walkBlocker = true;
  group.add(mesh);
}

/** Open passage between the two parts of the Hilton Center: glazed barrel vault, stair and bridge. */
export function buildHiltonPassage(group, spec, terrain, base, extrude) {
  const y = (elevation) => elevation - terrain.referenceElevation - base;
  const [west, east] = spec.x_m, [north, south] = spec.vault_z_m, middle = (west + east) / 2, half = (east - west) / 2;
  const spring = y(spec.spring_m), rise = spec.crown_m - spec.spring_m, floor = y(spec.floor_m);
  const arc = (i, n) => { const a = Math.PI * i / n; return [middle - half * Math.cos(a), spring + rise * Math.sin(a)]; };
  const segments = 14, sheet = [];
  for (let i = 0; i < segments; i++) {
    const [a, b] = arc(i, segments), [c, d] = arc(i + 1, segments);
    sheet.push(a, b, north, c, d, north, a, b, south, a, b, south, c, d, north, c, d, south);
  }
  const vault = new THREE.BufferGeometry();
  vault.setAttribute('position', new THREE.Float32BufferAttribute(sheet, 3));
  vault.computeVertexNormals();
  const roof = new THREE.Mesh(vault, canopy);
  roof.name = 'Hilton passage · glazed barrel vault';
  group.add(roof);
  const ribs = [];
  const bar = (p, q, thick) => {
    const from = new THREE.Vector3(...p), to = new THREE.Vector3(...q), direction = to.clone().sub(from), length = direction.length();
    ribs.push(new THREE.Matrix4().compose(from.lerp(to, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction.normalize()), new THREE.Vector3(length, thick, thick)));
  };
  const frames = Math.round((south - north) / 3.3);
  for (let f = 0; f <= frames; f++) {
    const z = north + (south - north) * f / frames;
    for (let i = 0; i < segments; i++) bar([...arc(i, segments), z], [...arc(i + 1, segments), z], 0.13);
    bar([west, spring, z], [east, spring, z], 0.1);
  }
  for (let i = 0; i <= segments; i += 2) bar([...arc(i, segments), north], [...arc(i, segments), south], 0.08);
  for (const z of [north, south]) for (const level of spec.end_bars_m) bar([west, y(level), z], [east, y(level), z], 0.14);
  const lattice = new THREE.InstancedMesh(cube, steel, ribs.length);
  lattice.name = 'Hilton passage · vault frame';
  ribs.forEach((matrix, i) => lattice.setMatrixAt(i, matrix));
  lattice.castShadow = true;
  group.add(lattice);

  const ground = { heightAt: (x, z) => terrain.heightAt(x, z) - base };
  const slab = tintRing(spec.floor_ring_xz_m, [], ground, 0.05, paving, 'Hilton passage · concrete floor');
  slab.userData.walkSurface = true;
  group.add(slab);

  // Stair along the east wall, landing above it and the bridge at the north end
  const { foot_z_m: foot, parapet_x_m: side, risers, tread_m: tread, deck_m, bridge_z_m: [b0, b1] } = spec.stair, deck = y(deck_m), step = (deck - floor) / risers;
  const top = foot - tread * (risers - 1), centre = (side + east) / 2, width = east - side - 0.2;
  for (let i = 0; i < risers - 1; i++) {
    const high = floor + step * (i + 1);
    box(group, 'Hilton passage · stair to the bridge', concrete, centre + 0.1, (floor - 0.3 + high) / 2, foot - tread * (i + 0.5), width, high - floor + 0.3, tread + 0.01, { walkSurface: true, walkStair: true });
  }
  box(group, 'Hilton passage · landing above the stair', concrete, centre + 0.1, deck - 0.25, (top + b1) / 2, width, 0.5, top - b1, { walkSurface: true });
  box(group, 'Hilton passage · bridge at the north end', concrete, middle, deck - 0.25, (b0 + b1) / 2, east - west, 0.5, b1 - b0, { walkSurface: true });
  slopedWall(group, 'Hilton passage · stair parapet', concrete, side, 0.32, [foot + 0.5, floor - 0.3, floor + 1.05], [top, floor - 0.3, deck + 1.05]);
  slopedWall(group, 'Hilton passage · stair parapet', concrete, side, 0.32, [top, deck - 0.5, deck + 1.05], [b1, deck - 0.5, deck + 1.05]);
  for (const z of [b0, b1]) {
    const end = z === b1 ? side : east;
    box(group, 'Hilton passage · glass rail of the bridge', pane, (west + end) / 2, deck + 0.5, z, end - west, 0.95, 0.05, { walkBlocker: true });
    box(group, 'Hilton passage · hand rail of the bridge', steel, (west + end) / 2, deck + 1.02, z, end - west, 0.06, 0.07);
  }
  for (const dx of [0.28]) for (let i = 0; i < 9; i++) {
    const t = i / 9, z = foot - (foot - top) * (t + 1 / 18);
    box(group, 'Hilton passage · hand rail at the wall', steel, east - dx, floor + (deck - floor) * (t + 1 / 18) + 0.92, z, 0.05, 0.05, (foot - top) / 9 + 0.05).rotation.x = Math.atan2(deck - floor, foot - top);
  }

  // Doors and lifts in the recess of the west wall
  const face = west + 0.12;
  for (const door of spec.west_doors) {
    box(group, `Hilton passage · ${door.kind === 'lift' ? 'lift door' : 'glazed door'}`, door.kind === 'lift' ? steel : dark, face, floor + 1.15, door.z_m, 0.08, 2.3, door.width_m);
    box(group, 'Hilton passage · door surround', coping, face, floor + 2.42, door.z_m, 0.14, 0.24, door.width_m + 0.4);
    box(group, 'Hilton passage · door joint', coping, face + 0.05, floor + 1.15, door.z_m, 0.03, 2.3, 0.05);
  }
  // Only the two side walls stop a walker: these are shells of the neighbouring buildings. The merged piece is the edge beam below the vault.
  const beam = (x) => extrude([[x - 0.18, north], [x + 0.18, north], [x + 0.18, south], [x - 0.18, south], [x - 0.18, north]], [], 0.4).translate(0, spring - 0.4, 0);
  return mergeBuildingSolids([beam(west + 0.1), beam(east - 0.1)]);
}

/** Service front of the Central Plant in the east wing: three roll-up doors between concrete piers, bamboo in the recesses. */
export function addPlantFront(group, spec, terrain, base) {
  const { face_x_m: x, recess_x_m: back } = spec;
  for (const door of spec.doors) {
    const floor = terrain.heightAt(x + 0.8, door.z_m) - base + 0.06, wide = door.width_m, high = door.height_m;
    box(group, 'Central Plant · service roll-up door', coping, x + 0.05, floor + high / 2, door.z_m, 0.12, high, wide);
    for (let h = 0.22; h < high; h += 0.24) box(group, 'Central Plant · metal door seams', steel, x + 0.115, floor + h, door.z_m, 0.02, 0.018, wide - 0.1);
    for (const side of [-1, 1]) box(group, 'Central Plant · concrete pier', concrete, x + 0.2, floor + 3.35, door.z_m + side * (wide / 2 + 0.42), 0.5, 7.1, 0.82);
    box(group, 'Central Plant · concrete door header', concrete, x + 0.16, floor + high + 0.3, door.z_m, 0.4, 0.6, wide + 0.04);
    box(group, 'Central Plant · cornice', concrete, x + 0.2, floor + high + 0.75, door.z_m, 0.62, 0.24, wide + 1.66);
  }
  const canes = [], leaves = [], pose = new THREE.Object3D();
  spec.recesses_z_m.forEach(([from, to], n) => {
    const ground = (z) => terrain.heightAt(x - 0.6, z) - base;
    for (let i = 0; i < 18; i++) {
      const f = (i * 0.618 + n * 0.3) % 1, g = (i * 0.377 + 0.2) % 1, z = from + 0.7 + (to - from - 1.4) * f, px = back + 2.4 + (x - back - 2.8) * g, tall = 6.6 + 2.4 * ((i * 0.27) % 1), lean = (f - 0.5) * 0.16;
      pose.position.set(px, ground(z) + tall / 2, z); pose.rotation.set(lean, 0, 0.05 - g * 0.12); pose.scale.set(0.05, tall, 0.05); pose.updateMatrix(); canes.push(pose.matrix.clone());
      for (let k = 0; k < 4; k++) {
        pose.position.set(px + 0.35 * Math.sin(i * 2 + k * 1.9), ground(z) + tall * (0.42 + 0.17 * k), z + lean * tall * 0.4 + 0.4 * Math.cos(i * 3 + k * 2.3));
        pose.rotation.set(0.3 * k, i, 0.2); pose.scale.set(0.62, 0.8, 0.62); pose.updateMatrix(); leaves.push(pose.matrix.clone());
      }
    }
    for (let z = from + 0.6; z < to - 0.4; z += 0.85) {
      const bush = new THREE.Mesh(blob, shrub);
      bush.name = 'Central Plant · low shrubs at the bamboo';
      bush.position.set(x - 0.35, ground(z) + 0.38, z); bush.scale.set(0.55, 0.45, 0.55);
      group.add(bush);
    }
  });
  for (const [name, shape, material, list] of [['Central Plant · bamboo canes', cube, bamboo, canes], ['Central Plant · bamboo leaves', blob, leaf, leaves]]) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length);
    mesh.name = name;
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

const blob = new THREE.IcosahedronGeometry(1, 0);
