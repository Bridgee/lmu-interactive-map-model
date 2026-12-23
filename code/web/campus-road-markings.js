import * as THREE from './vendor/three/three.module.min.js';
import { signLettering } from './campus-sign-lettering.js';

// Lane lines, stop lines, STOP words, arrows and speed-cushion triangles listed in data/registry/road_markings.json.
// road_markings.py has placed them on the model roads. Paint only: no walking support, no collision.
const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: .95, side: THREE.DoubleSide });
const box = (u0, v0, u1, v1) => [[[u0, v0], [u1, v0], [u1, v1]], [[u0, v0], [u1, v1], [u0, v1]]];

// Shapes in lane units: u to the right (one unit is half the symbol width), v ahead (half its length)
const straight = [...box(-.13, -1, .13, .3), [[-.6, .3], [.6, .3], [0, 1]]];
const turn = (s) => [...box(-.13, -1, .13, .52), ...box(Math.min(0, -s * .5), .26, Math.max(0, -s * .5), .52),
  [[-s * .5, .02], [-s * .5, .78], [-s * 1.1, .39]]].map((f) => f.map(([u, v]) => [u + s * .3, v]));
const skew = (faces, k) => faces.map((f) => f.map(([u, v]) => [u + k * v, v]));
const ring = (outer, inner) => outer.flatMap((a, i) => {
  const j = (i + 1) % outer.length;
  return [[a, outer[j], inner[j]], [a, inner[j], inner[i]]];
});
const shapes = {
  straight, left: turn(1), right: turn(-1),
  left_right: [...box(-.13, -1, .13, .2), ...box(-.5, .02, .5, .28), [[-.5, -.2], [-.5, .5], [-1.1, .15]], [[.5, -.2], [.5, .5], [1.1, .15]]],
  merge_left: skew(straight, -.45),
  cushion: ring([[-1, -1], [1, -1], [0, 1]], [[-.6, -.8], [.6, -.8], [0, .4]]),
  pads: [...box(-.9, -1, -.35, -.45), ...box(.35, -1, .9, -.45), ...box(-.9, .45, -.35, 1), ...box(.35, .45, .9, 1)],
};

const wheel = Array.from({ length: 14 }, (_, i) => [Math.cos((.75 + i / 13 * 1.35) * Math.PI), Math.sin((.75 + i / 13 * 1.35) * Math.PI)]);
const wheelchair = [
  ...wheel.slice(1).flatMap(([c, s], i) => {
    const [a, b] = wheel[i], at = (x, y, r) => [-.08 + x * r, -.24 + y * r];
    return [[at(a, b, .5), at(c, s, .5), at(c, s, .36)], [at(a, b, .5), at(c, s, .36), at(a, b, .36)]];
  }),
  ...box(-.2, -.1, -.02, .5), ...box(-.22, .56, 0, .78), ...box(-.05, .2, .32, .32), ...box(-.05, -.12, .42, .02), ...box(.3, -.52, .44, .02), ...box(.4, -.62, .66, -.5),
];

export function buildRoadMarkings(parent, terrain, layout) {
  const finishes = { yellow: paint(0xd6ab55), white: paint(0xf3eddd), blue: paint(0x4a7fb5), red: paint(0xb5493f) }, groups = new Map();
  const add = (name, color, faces) => {
    const key = name + color;
    if (!groups.has(key)) groups.set(key, { name, color, positions: [], ids: new Set() });
    const { positions } = groups.get(key);
    for (let [a, b, c] of faces) {   // faces look up
      if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) [b, c] = [c, b];
      if (terrain.drapeTriangle?.(positions, a, b, c)) continue;
      for (const [x, lift, z] of [a, b, c]) positions.push(x, terrain.heightAt(x, z) + lift, z);
    }
    return groups.get(key).ids;
  };
  for (const { id, name, color, width_m: width, path_xz_lift_m: path } of layout.lines) {
    // Mitred corners, so a stripe stays whole through a bend
    const edge = path.map(([x, z, lift], i) => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[1] - a[1]) / n * width / 2, v = -(b[0] - a[0]) / n * width / 2;
      return [[x + u, lift, z + v], [x - u, lift, z - v]];
    });
    add(name, color, edge.slice(1).flatMap(([c, d], i) => [[edge[i][0], edge[i][1], c], [c, edge[i][1], d]])).add(id);
  }
  for (const mark of layout.symbols) {
    const { id, name, kind, at: [x, z], heading_xz: [hx, hz], width_m: width, depth_m: depth, lift_m: lift } = mark;
    const place = (u, v) => [x + hx * v * depth / 2 - hz * u * width / 2, lift, z + hz * v * depth / 2 + hx * u * width / 2];
    if (kind === 'access') {   // blue field, white wheelchair seen by a driver who pulls in
      const lifted = (d) => ([u, v]) => { const [a, y, b] = place(u, v); return [a, y + d, b]; };
      add(name, 'blue', box(-1, -1, 1, 1).map((f) => f.map(lifted(0)))).add(id);
      add(name, 'white', wheelchair.map((f) => f.map(lifted(.004)))).add(id);
      continue;
    }
    if (kind !== 'word') { add(name, 'white', shapes[mark.shape ?? kind].map((f) => f.map(([u, v]) => place(u, v)))).add(id); continue; }
    if (typeof document === 'undefined') continue;
    const word = signLettering(mark.text, width, depth, { color: '#efe9da' }), positions = [], uv = [], rows = 5, columns = 5;
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
      const at = (p, q) => [(i + p) / columns, (j + q) / rows];
      for (const [s, t] of [at(0, 0), at(1, 0), at(0, 1), at(0, 1), at(1, 0), at(1, 1)]) {
        const [a, y, b] = place(2 * s - 1, 2 * t - 1);
        positions.push(a, terrain.heightAt(a, b) + y + .006, b); uv.push(s, t);
      }
    }
    word.geometry.dispose();
    word.geometry = new THREE.BufferGeometry();
    word.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    word.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    word.geometry.computeVertexNormals();
    word.material.side = THREE.DoubleSide;
    word.name = name; word.receiveShadow = true; word.userData.markingIds = [id];
    parent.add(word);
  }
  for (const { name, color, positions, ids } of groups.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, finishes[color]);
    mesh.name = name; mesh.receiveShadow = true; mesh.userData.markingIds = [...ids];
    parent.add(mesh);
  }
}
