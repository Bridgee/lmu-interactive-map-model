// Daum Hall from the lidar of 2023 and street pictures of May 2024: a two-storey hall with a hipped roof, a lower ring of
// rooms with lean-to roofs on three sides, and the open gallery over a solid wall on the Lot G side.
import * as THREE from './vendor/three/three.module.min.js';

const cube = new THREE.BoxGeometry();
const paint = (color, roughness = .9) => new THREE.MeshStandardMaterial({ color, roughness });
const plaster = paint(0xd6cebd), trim = paint(0xc6bdab), concrete = paint(0xbdb7a9), rail = paint(0x99a09d, .6);
const glass = paint(0x34474a, .45), sash = paint(0x20282a, .7), shade = paint(0x4c4a44);
glass.userData.windowLight = true;

function box(group, name, material, x0, x1, y0, y1, z0, z1, flags) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = `Daum Hall · ${name}`;
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.scale.set(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  mesh.castShadow = y1 - y0 > .16; mesh.receiveShadow = true;
  Object.assign(mesh.userData, flags);
  group.add(mesh);
  return mesh;
}

/** A plane of the roof: corners [x, height, z] in order round the edge. */
function planes(group, material, faces) {
  const values = faces.flatMap((f) => f.slice(2).flatMap((c, i) => [f[0], f[i + 1], c].flat()));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Daum Hall · tiled roof planes';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

/** A window with its bars on a wall that faces east (side 'x') or north (side 'z'). */
function pane(group, side, wall, at, sill, width, height) {
  const put = (name, material, out, a, b, y0, y1) => side === 'x'
    ? box(group, name, material, wall - .05, wall + out, y0, y1, a, b) : box(group, name, material, a, b, y0, y1, wall - out, wall + .05);
  put('dark divided window', glass, .03, at - width / 2, at + width / 2, sill, sill + height);
  for (const t of [0, 1 / 3, 2 / 3, 1]) put('window bar', sash, .06, at - width / 2 + t * width - .025, at - width / 2 + t * width + .025, sill, sill + height);
  for (const t of [0, .5, 1]) put('window bar', sash, .055, at - width / 2, at + width / 2, sill + t * height - .025, sill + t * height + .025);
}

export function buildDaumHall(group, spec, elevation, ground, roof) {
  const { hall, skirt, bay, north, east } = spec, [x0, z0, x1, z1] = hall.walls_xz_m, y = elevation;
  // Main roof
  const [a, b, c, d] = hall.roof_xz_m, eave = y(hall.eaves_m), peak = y(hall.peak_m), [r0, r1] = hall.ridge_z_m, m = (a + c) / 2;
  const e = [m, peak, r0], f = [m, peak, r1];
  planes(group, roof, [[[a, eave, b], e, [c, eave, b]], [[c, eave, b], e, f, [c, eave, d]], [[c, eave, d], f, [a, eave, d]], [[a, eave, d], f, e, [a, eave, b]]]);
  box(group, 'main eave', trim, a + .05, c - .05, eave - .2, eave - .01, b + .05, d - .05);
  // Lean-to roofs over the lower rooms, west, north and east
  const [w, n, o] = skirt.roof_xzx_m, low = y(skirt.eaves_m), high = y(skirt.top_m), west = skirt.west_to_z_m, stop = bay.walls_xz_m[1];
  planes(group, roof, [[[w, low, n], [x0, high, z0], [x1, high, z0], [o, low, n]], [[o, low, n], [x1, high, z0], [x1, high, stop], [o, low, stop]],
    [[w, low, west], [x0, high, west], [x0, high, z0], [w, low, n]], [[w, low, west], [x0, low, west], [x0, high, west]]]);
  box(group, 'lower eave', trim, w + .05, o - .05, low - .17, low - .01, n + .04, z0 + .3);
  box(group, 'lower eave', trim, x1 - .3, o - .05, low - .17, low - .01, z0, stop);
  // The band under the upper windows
  const band = y(hall.band_m);
  box(group, 'plaster band', trim, x1, x1 + .06, band - .14, band, z0, z1);
  for (const z of east.upper_window_z_m) pane(group, 'x', x1, z, band + .06, 1.45, 1.25);
  for (const x of north.upper_window_x_m) pane(group, 'z', z0, x, band + .06, 1.4, 1.25);
  const [lx0, lz0, lx1] = skirt.walls_xzx_m;
  for (const z of east.lower_window_z_m) pane(group, 'x', lx1, z, ground(lx1 + .8, z) + .98, 1.2, 1.55);
  for (const x of north.lower_window_x_m) pane(group, 'z', lz0, x, ground(x, lz0 - .8) + .98, 1.4, 1.55);
  gallery(group, spec, y, ground, roof);
  northDoor(group, north, lz0, low, ground);
  return peak;
}

function gallery(group, { hall, bay, east }, y, ground, roof) {
  const [x0, z0, x1, z1] = bay.walls_xz_m, top = y(bay.wall_top_m), floor = y(bay.floor_m), under = y(bay.eaves_m), arch = bay.arch, foot = Math.min(ground(x1, z0), ground(x1, z1)) - .7;
  const t = .24, spring = y(arch.top_m) - .45;
  // Solid wall to the ground with an arched opening at its north end
  box(group, 'gallery wall', plaster, x1 - t, x1, foot, top, arch.to_z_m, z1);
  box(group, 'gallery wall', plaster, x1 - t, x1, foot, top, z0, arch.from_z_m);
  const half = (arch.to_z_m - arch.from_z_m) / 2, mid = (arch.to_z_m + arch.from_z_m) / 2;
  const shape = new THREE.Shape([[-half, spring], ...Array.from({ length: 11 }, (_, i) => { const q = -1 + i / 5; return [q * half, spring + .45 * Math.sqrt(1 - q * q)]; }), [half, spring], [half, top], [-half, top]].map(([u, v]) => new THREE.Vector2(u, v)));
  const head = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).rotateY(Math.PI / 2), plaster);
  head.name = 'Daum Hall · arch over the lower entrance'; head.position.set(x1 - t, 0, mid); head.castShadow = head.receiveShadow = true;
  head.scale.z = -1; group.add(head);
  box(group, 'gallery south wall', plaster, x0, x1, foot, top, z1 - t, z1);
  box(group, 'gallery north wall', plaster, x0, x1, foot, top, z0, z0 + t);
  // Dark porch behind the arch and the door in it
  box(group, 'porch behind the arch', shade, x0 + .02, x0 + .08, foot, floor, z0 + t, z1 - t);
  box(group, 'porch side', shade, x0, x1 - t, foot, floor - .2, z0 + t, z0 + t + .05);
  box(group, 'porch side', shade, x0, x1 - t, foot, floor - .2, arch.to_z_m + .55, arch.to_z_m + .6);
  const sill = ground(x1 + .5, mid) + .2;
  box(group, 'lower entrance door', sash, x0 + .08, x0 + .14, sill, sill + 2.1, mid - .5, mid + .5);
  box(group, 'gallery floor', concrete, x0, x1, floor - .2, floor, z0, z1);
  box(group, 'gallery sill', trim, x1 - t, x1 + .05, top - .12, top, z0, z1 + .05);
  box(group, 'gallery sill', trim, x0, x1, top - .12, top, z1 - t, z1 + .05);
  for (const z of bay.pier_z_m) box(group, 'gallery pier', plaster, x1 - .5, x1 - .02, top, under, z - .24, z + .24);
  // The main roof runs on over the gallery
  const [, , c] = hall.roof_xz_m, eave = y(hall.eaves_m);
  planes(group, roof, [[[c, eave, z0 - .5], [x1 + .5, under, z0 - .5], [x1 + .5, under, z1 + .5], [c, eave, z1 + .5]]]);
  box(group, 'gallery ceiling', trim, x0, x1 + .45, under - .2, under - .02, z0 - .45, z1 + .45);
  // Steps and walk between the building and the wall along the fire lane
  const { steps, walk } = east, [sx0, sx1] = walk.x_m;
  const from = Math.max(y(steps.top_m), ground((sx0 + sx1) / 2, steps.from_z_m) + .17), to = ground((sx0 + sx1) / 2, steps.to_z_m) + .17, count = steps.count, run = (steps.to_z_m - steps.from_z_m) / (count - 1);
  for (let i = 0; i < count - 1; i++) {
    const z = steps.from_z_m + run * i, h = from + (to - from) * (i + 1) / count;
    box(group, 'step to the lower entrance', concrete, sx0, sx1, h - .45, Math.max(h, ground((sx0 + sx1) / 2, z + run / 2) + .1), z + run - .01, z, { walkSurface: true, walkStair: true });
  }
  for (const x of [sx0 + .08]) for (let i = 0; i < 4; i++) {
    const z = steps.from_z_m + (steps.to_z_m - steps.from_z_m) * i / 3, h = from + (to - from) * i / 3;
    box(group, 'handrail post', rail, x - .02, x + .02, h, h + .9, z - .02, z + .02);
    if (i) { const p = steps.from_z_m + (steps.to_z_m - steps.from_z_m) * (i - .5) / 3, q = box(group, 'handrail', rail, x - .025, x + .025, from + (to - from) * (i - .5) / 3 + .88, from + (to - from) * (i - .5) / 3 + .93, p - Math.hypot(steps.to_z_m - steps.from_z_m, from - to) / 6, p + Math.hypot(steps.to_z_m - steps.from_z_m, from - to) / 6); q.rotation.x = -Math.atan2(from - to, Math.abs(steps.to_z_m - steps.from_z_m)); q.castShadow = true; }
  }
  strip(group, 'walk along the lower rooms', sx0, sx1, walk.to_z_m, steps.to_z_m, ground, .17);
  strip(group, 'walk from the fire lane', sx0 - .1, walk.lane_x_m, steps.from_z_m, walk.from_z_m, ground, .19);
  // The wall that keeps the fire lane above the sunken walk
  const wall = east.lane_wall;
  const foot2 = Math.min(ground(wall.x_m - .3, wall.from_z_m), ground(wall.x_m - .3, wall.to_z_m)) - .5;
  const side = [[wall.from_z_m, foot2], [wall.to_z_m, foot2], [wall.to_z_m, y(wall.to_top_m)], [wall.from_z_m, y(wall.from_top_m)]];
  const slope = new THREE.ExtrudeGeometry(new THREE.Shape(side.map(([z, h]) => new THREE.Vector2(-z, h))), { depth: .3, bevelEnabled: false }).rotateY(Math.PI / 2);
  const long = new THREE.Mesh(slope, plaster);
  long.name = 'Daum Hall · wall along the fire lane'; long.position.x = wall.x_m - .15;
  long.castShadow = long.receiveShadow = long.userData.walkBlocker = true; group.add(long);
  // White-walled yard with the cooling units
  const [u0, v0, u1, v1] = east.yard_xz_m, crest = y(east.yard_top_m), dirt = ground(u1, v0) - .3;
  box(group, 'equipment yard wall', plaster, u0, u1, dirt, crest, v0, v0 + .2, { walkBlocker: true });
  box(group, 'equipment yard wall', plaster, u1 - .2, u1, dirt, crest, v0, v1, { walkBlocker: true });
  box(group, 'equipment yard gate', trim, u0, u1 - .2, dirt, crest - .25, v1 - .08, v1, { walkBlocker: true });
  box(group, 'cooling unit', shade, u0 + .5, u1 - .9, dirt, crest - .6, v0 + .7, v1 - .7);
}

function strip(group, name, x0, x1, z0, z1, ground, lift) {
  const values = [], n = Math.max(1, Math.ceil(Math.abs(z1 - z0)));
  const p = (x, z) => [x, ground(x, z) + lift, z];
  for (let i = 0; i < n; i++) {
    const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n;
    values.push(...p(x0, a), ...p(x0, b), ...p(x1, a), ...p(x1, a), ...p(x0, b), ...p(x1, b));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, stripFinish);
  mesh.name = `Daum Hall · ${name}`;
  mesh.receiveShadow = mesh.userData.walkSurface = true;
  group.add(mesh);
}
const stripFinish = new THREE.MeshStandardMaterial({ color: 0xbdb7a9, roughness: .92, side: THREE.DoubleSide });

/** The recessed entrance under the lower roof on the north side, with a low wall and piers beside the door. */
function northDoor(group, { recess_x_m: [a, b], recess_m, door_x_m: door }, wall, low, ground) {
  const floor = ground((a + b) / 2, wall - .6) + .2;
  box(group, 'north porch floor', concrete, a, b, floor - .5, floor, wall - .1, wall + recess_m, { walkSurface: true });
  for (let x = a + .2, end = door - 1.2; x < end + .1; x += (end - a - .2) / 3) box(group, 'north porch pier', plaster, x - .17, x + .17, floor, low - .1, wall, wall + .32);
  box(group, 'north porch low wall', plaster, a, door - 1.05, floor, floor + .85, wall + .04, wall + .26, { walkBlocker: true });
  box(group, 'north entrance door', glass, door - .55, door + .55, floor, floor + 2.12, wall + recess_m - .08, wall + recess_m);
  for (const x of [door - .55, door, door + .55]) box(group, 'north door frame', sash, x - .035, x + .035, floor, floor + 2.16, wall + recess_m - .13, wall + recess_m - .06);
  box(group, 'north door frame', sash, door - .58, door + .58, floor + 2.1, floor + 2.18, wall + recess_m - .13, wall + recess_m - .06);
}
