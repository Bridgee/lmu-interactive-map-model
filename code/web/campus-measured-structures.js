// Plain structures measured in the 2023 lidar: rows of seats, dugouts, training halls and yard sheds. The shapes come from the records
// "measured_structures" in westchester_landmark_sites.json: rings in campus metres, heights in metres above the ground datum of each record.
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

const colors = {
  aluminum: [0xb9bdba, .5], concrete: [0xc9c4b6, .9], roof: [0xe4e3dc, .7], wall: [0xd3cfc2, .85], blue: [0x3f6f9e, .6], dark: [0x3c4448, .8], steel: [0x8d9391, .6],
};
const finishes = {};
const finish = (name) => (finishes[name] ??= new THREE.MeshStandardMaterial({ color: colors[name][0], roughness: colors[name][1], side: THREE.DoubleSide }));

// Collects prisms by finish, so that a whole structure is a few meshes
function shaper() {
  const parts = {};
  // ring: corners in order; top and bottom: a height, or one for each corner
  const prism = (name, ring, bottom, top) => {
    const out = (parts[name] ??= []), n = ring.length, at = (level, i) => (Array.isArray(level) ? level[i] : level);
    const P = ring.map(([x, z], i) => [x, at(bottom, i), z]), Q = ring.map(([x, z], i) => [x, at(top, i), z]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      out.push(...P[i], ...P[j], ...Q[i], ...Q[i], ...P[j], ...Q[j]);
      if (i && i < n - 1) out.push(...Q[0], ...Q[i], ...Q[i + 1], ...P[0], ...P[i + 1], ...P[i]);
    }
  };
  const meshes = (group, label) => {
    for (const [name, positions] of Object.entries(parts)) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, finish(name));
      mesh.name = label;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  };
  return { prism, meshes };
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// What a walker cannot pass: an unseen block over the outline
function block(group, ring, bottom, top, label) {
  const { prism, meshes } = shaper(), hidden = new THREE.Group();
  prism('dark', ring, bottom, top);
  meshes(hidden, `${label} · collision body`);
  const [mesh] = hidden.children;
  mesh.visible = mesh.castShadow = false;
  mesh.userData.walkSolid = mesh.userData.walkBlocker = true;
  group.add(mesh);
}

// Rows of seats between a front line and a back line with the same number of points
function seats(group, { label, datum_m: datum, front_xz_m: front, back_xz_m: back, rows, front_top_m: low, back_top_m: high }) {
  const { prism, meshes } = shaper();
  for (let i = 1; i < front.length; i++) {
    for (let r = 0; r < rows; r++) {
      const [s, t] = [r / rows, (r + 1) / rows], top = datum + low + (high - low) * r / (rows - 1), seat = s + (t - s) * .55;
      const quad = (a, b) => [mix(front[i - 1], back[i - 1], a), mix(front[i], back[i], a), mix(front[i], back[i], b), mix(front[i - 1], back[i - 1], b)];
      prism('concrete', quad(s, t), datum - .6, top - .38);
      prism('aluminum', quad(seat, t), top - .09, top);          // the bench on its step
    }
    // guard rails along the back
    const rail = (y) => prism('steel', [mix(front[i - 1], back[i - 1], .985), mix(front[i], back[i], .985), back[i], back[i - 1]], y, y + .06);
    rail(datum + high + .35); rail(datum + high + .85);
    prism('steel', [back[i - 1], mix(back[i - 1], back[i], .03), mix(front[i - 1], back[i - 1], .985)], datum + high - .4, datum + high + .9);
  }
  meshes(group, label);
  block(group, [...front, ...[...back].reverse()], datum - .5, datum + high + .9, label);
}

// A long low shelter: back and end walls, a bench, a thin roof with a blue edge. The first side of the ring faces the field
function dugout(group, { label, datum_m: datum, ring_xz_m: ring, roof_m: roof }) {
  const { prism, meshes } = shaper(), [a, b, c, d] = ring, top = datum + roof;
  prism('wall', [mix(d, a, .06), mix(c, b, .06), c, d], datum - .4, top - .2);
  for (const [p, q, u, v] of [[a, b, c, d], [b, a, d, c]]) prism('wall', [p, mix(p, q, .008), mix(v, u, .008), v], datum - .4, top - .2);
  prism('steel', [mix(d, a, .1), mix(c, b, .1), mix(c, b, .26), mix(d, a, .26)], datum + .38, datum + .46);
  const posts = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.2);
  for (let i = 1; i < posts; i++) {
    const p = mix(a, b, i / posts);
    prism('steel', [[p[0] - .05, p[1] - .05], [p[0] + .05, p[1] - .05], [p[0] + .05, p[1] + .05], [p[0] - .05, p[1] + .05]], datum - .3, top - .2);
  }
  prism('roof', ring, top - .16, top);
  prism('blue', [a, b, mix(b, c, .04), mix(a, d, .04)], top - .34, top + .03);
  meshes(group, label);
  block(group, ring, datum - .4, top, label);
}

// A hall with a sloping roof. top_m gives the roof at each corner, open_sides the numbers of the sides with a net in place of a wall
function hall(group, { label, datum_m: datum, ring_xz_m: ring, top_m: tops, open_sides: open = [], floor_m: floor = 0, doors = [] }) {
  const { prism, meshes } = shaper(), n = ring.length, level = tops.map((v) => datum + v), base = datum + floor - .5;
  const cx = ring.reduce((s, p) => s + p[0], 0) / n, cz = ring.reduce((s, p) => s + p[1], 0) / n;
  const inward = (p, metres) => { const l = Math.hypot(cx - p[0], cz - p[1]); return mix(p, [cx, cz], metres / l); };
  ring.forEach((p, i) => {
    const j = (i + 1) % n, q = ring[j], strip = [p, q, inward(q, .2), inward(p, .2)], up = [level[i], level[j], level[j], level[i]].map((v) => v - .12);
    if (!open.includes(i)) prism('wall', strip, base, up);
    else {
      prism('wall', strip, up.map((v) => v - .55), up);
      const bays = Math.max(2, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4.6));
      for (let k = 0; k <= bays; k++) {
        const c = mix(mix(p, q, k / bays), [cx, cz], .012);
        prism('steel', [[c[0] - .1, c[1] - .1], [c[0] + .1, c[1] - .1], [c[0] + .1, c[1] + .1], [c[0] - .1, c[1] + .1]], base, level[i] + (level[j] - level[i]) * k / bays - .15);
      }
      prism('dark', [inward(p, .5), inward(q, .5), inward(q, .54), inward(p, .54)], base, up.map((v) => v - .6));
    }
  });
  prism('roof', ring.map((p) => inward(p, -.25)), level.map((v) => v - .14), level);
  for (const { side, at, width, height } of doors) {
    const p = ring[side], q = ring[(side + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = mix(p, q, at - width / 2 / l), b = mix(p, q, at + width / 2 / l);
    const out = (r) => { const v = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], s = v[0] * (cx - r[0]) + v[1] * (cz - r[1]) > 0 ? -.05 : .05; return [r[0] + v[0] * s, r[1] + v[1] * s]; };
    prism('dark', [a, b, out(b), out(a)], datum + floor, datum + floor + height);
  }
  meshes(group, label);
  block(group, ring, base, Math.max(...level), label);
}

const kinds = { seats, dugout, hall };
export function buildMeasuredStructures(terrain, records) {
  const group = new THREE.Group();
  group.name = 'Structures measured in the lidar';
  for (const record of records) {
    if (record.kind === 'pavement') {
      const mesh = tintRing(record.ring_xz_m, [], terrain, .204, record.finish === 'concrete' ? groundMaterial('concrete', 0xc9c4b6) : groundMaterial('asphalt', 0x817b70), record.label);
      setGroundUV(mesh.geometry);
      group.add(mesh);
    } else kinds[record.kind](group, record);
  }
  return group;
}
