import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial } from './campus-ground-material.js';

// Entrances, courts and fences seen in street pictures, recorded in westchester_landmark_sites.json > recorded_entrances
const cube = new THREE.BoxGeometry(1, 1, 1);
const paint = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const frame = paint(0x9ba09a, 0.6), glass = paint(0x465655, 0.4), leafMetal = paint(0x6d7f78, 0.7), sill = paint(0x7f837d), wall = paint(0xc3bdae);
glass.userData.windowLight = 'residential';
const white = paint(0xeeece4), hedge = paint(0x50693a);
const paving = groundMaterial('concrete', 0xc3bbaa);
const colors = new Map();
const colored = (hex) => colors.get(hex) ?? colors.set(hex, paint(hex)).get(hex);

function box(group, name, material, x, y, z, w, h, d, yaw, flags) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  Object.assign(mesh.userData, flags);
  group.add(mesh);
  return mesh;
}

/** A row of boxes along a line, each following the ground. */
function row(group, name, material, line, terrain, { height, thick, lift = 0, step = 2 }, flags) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], run = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(run / step)), yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      box(group, name, material, x, terrain.heightAt(x, z) + lift + (height - 0.15) / 2, z, run / n + (n > 1 ? 0.02 : 0), height + 0.15, thick, yaw, flags);
    }
  }
}

function entrance(group, spec, terrain) {
  const [a, b] = spec.wall_xz_m, run = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / run, uz = (b[1] - a[1]) / run, yaw = -Math.atan2(uz, ux);
  const nx = -uz * spec.outward, nz = ux * spec.outward;
  const at = (s, out) => [a[0] + ux * s + nx * out, a[1] + uz * s + nz * out];
  const [gx, gz] = at((spec.from_m + spec.to_m) / 2, 0.9), grade = terrain.heightAt(gx, gz) + 0.13;
  const part = (what, material, s, y, out, w, h, d, flags) => { const [x, z] = at(s, out); return box(group, `${spec.label} · ${what}`, material, x, grade + y, z, w, h, d, yaw, flags); };
  const middle = (spec.from_m + spec.to_m) / 2, width = spec.to_m - spec.from_m, high = spec.height_m, base = spec.base_m ?? (spec.bay ? 0.2 : 0.02);
  if (spec.bay) {
    const { from_m, to_m, color, window_heights_m, top_m } = spec.bay, wide = to_m - from_m;
    part('brick facade', colored(color), (from_m + to_m) / 2, top_m / 2 - 0.2, 0.12, wide, top_m + 0.4, 0.26);
    for (const y of window_heights_m) {
      part('stair window', glass, (from_m + to_m) / 2, y, 0.26, wide - 1.5, 1.75, 0.06);
      for (const f of [-0.5, -0.32, 0.32, 0.5]) part('window frame', frame, (from_m + to_m) / 2 + f * (wide - 1.5), y, 0.3, 0.07, 1.82, 0.06);
      part('window hood', sill, (from_m + to_m) / 2, y + 1.02, 0.42, wide - 1.1, 0.12, 0.5);
    }
  }
  if (spec.style === 'metal') part('metal door', leafMetal, middle, high / 2, base + 0.05, width, high, 0.09);
  else {
    part('glazed entrance doors', glass, middle, high / 2, base + 0.06, width, high, 0.08);
    for (let i = 0; i <= spec.panes; i++) part('door frame', frame, spec.from_m + width * i / spec.panes, high / 2, base + 0.12, 0.06, high, 0.06);
  }
  part('door head', frame, middle, high, base + 0.12, width + 0.1, 0.08, 0.08);
  part('threshold', wall, middle, -0.05, base + 0.4, width + 0.2, 0.08, 0.9, { walkSurface: true });
  if (spec.hood) part('entrance hood', colored(spec.hood.color), (spec.hood.from_m + spec.hood.to_m) / 2, spec.hood.height_m, base + spec.hood.depth_m / 2, spec.hood.to_m - spec.hood.from_m, spec.hood.thick_m, spec.hood.depth_m);
  if (spec.canopy) {
    const { ring_xz_m: ring, under_m, thick_m, color, column_xz_m: column } = spec.canopy;
    const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thick_m, bevelEnabled: false }).rotateX(-Math.PI / 2), colored(color));
    roof.name = `${spec.label} · entrance canopy`;
    roof.position.y = grade + under_m;
    roof.castShadow = roof.receiveShadow = true;
    group.add(roof);
    if (column) box(group, `${spec.label} · canopy column`, colored(0x8d3f45), column[0], grade + under_m / 2, column[1], 0.4, under_m, 0.4, yaw, { walkBlocker: true });
  }
}

export function buildRecordedEntrances(records, terrain) {
  const group = new THREE.Group();
  group.name = 'Entrances and courts from street pictures';
  for (const spec of records ?? []) {
    for (const ring of spec.court_rings_xz_m ?? []) {
      const court = tintRing(ring, [], terrain, 0.105, paving, `${spec.label} · paved entrance court`);
      court.userData.walkSurface = true;
      group.add(court);
    }
    for (const { line_xz_m, height_m } of spec.low_walls ?? []) row(group, `${spec.label} · low planter wall`, wall, line_xz_m, terrain, { height: height_m, thick: 0.3 }, { walkBlocker: true });
    const pickets = [], pose = new THREE.Object3D();
    for (const line of spec.picket_fences_xz_m ?? []) {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]], run = Math.hypot(b[0] - a[0], b[1] - a[1]);
        pose.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
        for (let s = 0.07; s < run; s += 0.17) {
          const x = a[0] + (b[0] - a[0]) * s / run, z = a[1] + (b[1] - a[1]) * s / run;
          pose.position.set(x, terrain.heightAt(x, z) + 0.52, z); pose.scale.set(0.09, 1.05, 0.03); pose.updateMatrix(); pickets.push(pose.matrix.clone());
        }
        for (const h of [0.35, 0.85]) row(group, `${spec.label} · picket fence rail`, white, [a, b], terrain, { height: 0.075, thick: 0.07, lift: h });
        row(group, `${spec.label} · closed picket fence`, white, [a, b], terrain, { height: 1.0, thick: 0.05 }, { walkBlocker: true });
      }
    }
    group.children.filter(({ name }) => name.endsWith('closed picket fence')).forEach((mesh) => { mesh.visible = false; });
    if (pickets.length) {
      const mesh = new THREE.InstancedMesh(cube, white, pickets.length);
      mesh.name = `${spec.label} · white picket fence`;
      pickets.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.castShadow = true;
      group.add(mesh);
    }
    for (const { line_xz_m, height_m, thick_m } of spec.hedges ?? []) row(group, `${spec.label} · clipped hedge`, hedge, line_xz_m, terrain, { height: height_m, thick: thick_m }, { walkBlocker: true });
    for (const door of spec.doors ?? []) entrance(group, { label: spec.label, ...door }, terrain);
  }
  return group;
}
