import * as THREE from './vendor/three/three.module.min.js';

// The floors of a parking garage, lifted out above the building and spread apart. A schematic: how many spaces a floor has
// and where cars go in come from sources, the single spaces, aisles, ramps and lifts are assumed (garage_interiors.json).
// Nothing here is part of the walkable model or of the map's height data.
const colour = { slab: 0xe9e5da, edge: 0xb9b2a2, space: 0xfbfaf6, line: 0x8d877a, ramp: 0xe0b96a, lift: 0x742942, stairs: 0x9b6a7b, closed: 0xbab4a6, entrance: 0x237976, picked: 0xf0b429, aisle: 0x9aa7ae };
const CLEAR = 24;      // metres above the highest roof, over lamps and trees
const material = (hex, extra) => new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, toneMapped: false, ...extra });
const shape = (ring) => new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));

function block(ring, height, hex, y = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape(ring), { depth: height, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, [material(hex), material(new THREE.Color(hex).multiplyScalar(.82).getHex())]);
  mesh.position.y = y;
  return mesh;
}

function words(text, metres, dark = true) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), font = '600 64px -apple-system, "Segoe UI", sans-serif';
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 48; canvas.height = 96;
  c.font = font; c.textBaseline = 'middle';
  c.fillStyle = dark ? '#282725' : '#fcfbf8'; c.beginPath(); c.roundRect(0, 0, canvas.width, canvas.height, 20); c.fill();
  c.fillStyle = dark ? '#fcfbf8' : '#282725'; c.fillText(text, 24, 50);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false }));
  sprite.scale.set(metres * canvas.width / canvas.height, metres, 1);
  sprite.renderOrder = 30;
  return sprite;
}

function floorGroup(floor, garage, [wide, deep], size) {
  const group = new THREE.Group();
  group.name = floor.id;
  group.add(block(garage.outline, .5, colour.slab, -.5));
  const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(garage.outline.map(([x, z]) => new THREE.Vector3(x, .1, z))), new THREE.LineBasicMaterial({ color: colour.line, toneMapped: false }));
  group.add(rim);
  const flat = new THREE.PlaneGeometry(wide - .16, deep - .16).rotateX(-Math.PI / 2);
  const spaces = new THREE.InstancedMesh(flat, material(0xffffff), floor.spaces.length), at = new THREE.Object3D(), lines = [];
  floor.spaces.forEach(([, x, z, heading], n) => {
    const a = THREE.MathUtils.degToRad(heading), f = [Math.sin(a), -Math.cos(a)], s = [-f[1], f[0]];
    at.position.set(x, .12, z); at.rotation.y = -a; at.updateMatrix();
    spaces.setMatrixAt(n, at.matrix); spaces.setColorAt(n, new THREE.Color(colour.space));
    const corner = (i, j) => [x + f[0] * i * deep / 2 + s[0] * j * wide / 2, .2, z + f[1] * i * deep / 2 + s[1] * j * wide / 2];
    for (const j of [-1, 1]) lines.push(...corner(-1, j), ...corner(1, j));
    lines.push(...corner(1, -1), ...corner(1, 1));
  });
  spaces.userData.floor = floor;
  group.add(spaces);
  const marks = new THREE.BufferGeometry();
  marks.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(marks, new THREE.LineBasicMaterial({ color: colour.line, toneMapped: false })));
  const dashes = new THREE.BufferGeometry().setFromPoints(floor.aisles.flat().map(([x, z]) => new THREE.Vector3(x, .15, z)));
  const aisles = new THREE.LineSegments(dashes, new THREE.LineDashedMaterial({ color: colour.aisle, dashSize: 3, gapSize: 2, toneMapped: false }));
  aisles.computeLineDistances();
  group.add(aisles);
  for (const { ring } of floor.closed) group.add(block(ring, 1.2, colour.closed));
  for (const { ring } of floor.ramps) group.add(block(ring, .6, colour.ramp));
  for (const { ring, kind } of floor.cores) group.add(block(ring, 3, colour[kind]));
  const [ex, ez] = floor.entrance.xz, middle = garage.outline.reduce(([a, b], [x, z]) => [a + x / garage.outline.length, b + z / garage.outline.length], [0, 0]);
  const reach = Math.hypot(middle[0] - ex, middle[1] - ez), way = [(middle[0] - ex) / reach, (middle[1] - ez) / reach], side = [-way[1], way[0]], tip = 7;
  const point = (along, across) => [ex + way[0] * along + side[0] * across, ez + way[1] * along + side[1] * across];
  if (floor.entrance.here) group.add(block([point(-tip, -1.6), point(0, -1.6), point(0, -4), point(tip, 0), point(0, 4), point(0, 1.6), point(-tip, 1.6)], .5, colour.entrance, .3));
  const label = words(floor.name.replace(' parking floor', ''), size * .034);
  // the corner that is lowest on the screen in the default view
  const [lx, lz] = garage.outline.reduce((best, p) => p[0] + p[1] > best[0] + best[1] ? p : best);
  label.position.set(lx, 1, lz);
  group.add(label);
  return { group, spaces, floor };
}

export function createGarageLevels({ scene, data, topOf }) {
  const root = new THREE.Group(), veil = new THREE.Mesh(new THREE.CircleGeometry(2600, 48).rotateX(-Math.PI / 2), material(0xf6f4ef, { transparent: true, opacity: .8, depthWrite: false }));
  root.name = 'Garage floors'; root.visible = false;
  root.userData.mapLayerId = 'garage-levels';
  scene.add(root);
  const built = new Map();
  let current = null, spread = 1, only = null, picked = null;

  function build(garage) {
    const xs = garage.outline.map(([x]) => x), zs = garage.outline.map(([, z]) => z), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    const centre = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...zs) + Math.min(...zs)) / 2], group = new THREE.Group();
    const floors = garage.floors.map((floor) => floorGroup(floor, garage, data.space_m, size));
    group.add(...floors.map((f) => f.group));
    const posts = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: colour.line, dashSize: 4, gapSize: 3, toneMapped: false }));
    group.add(posts);
    return { garage, group, floors, posts, centre, size, base: topOf(garage.outline) + CLEAR };
  }
  function place() {
    const { floors, posts, base, size, garage } = current, step = 5 + spread * size * .42, count = floors.length;
    floors.forEach((f, n) => { f.group.position.y = base + (count - 1 - n) * step; f.group.visible = !only || f.floor.id === only; });
    posts.geometry.setFromPoints(garage.outline.flatMap(([x, z]) => [new THREE.Vector3(x, base - CLEAR, z), new THREE.Vector3(x, base + (count - 1) * step, z)]));
    posts.computeLineDistances();
    posts.visible = !only;
    veil.position.y = base - 2;
  }
  function mark(next) {
    if (picked) { picked.mesh.setColorAt(picked.n, new THREE.Color(colour.space)); picked.mesh.instanceColor.needsUpdate = true; }
    picked = next;
    if (picked) { picked.mesh.setColorAt(picked.n, new THREE.Color(colour.picked)); picked.mesh.instanceColor.needsUpdate = true; }
  }
  return {
    root,
    get active() { return root.visible; },
    get garage() { return current?.garage; },
    open(id) {
      const garage = data.garages.find((g) => g.id === id);
      if (!garage) return false;
      if (!built.has(id)) built.set(id, build(garage));
      mark(null); root.clear(); current = built.get(id); only = null;
      root.add(veil, current.group); root.visible = true; place();
      return true;
    },
    close() { mark(null); root.visible = false; root.clear(); current = only = null; },
    setSpread(value) { spread = value; if (current) place(); },
    showFloor(id) { only = id; mark(null); if (current) place(); },
    // middle and corners of what is shown, so that the camera can frame it
    frame() {
      const ys = current.floors.filter((f) => f.group.visible).map((f) => f.group.position.y), ring = [...current.garage.outline, current.garage.floors[0].entrance.xz];
      return { x: current.centre[0], y: (Math.min(...ys) + Math.max(...ys)) / 2, z: current.centre[1], corners: ring.flatMap(([x, z]) => ys.map((y) => new THREE.Vector3(x, y, z))) };
    },
    pick(raycaster) {
      const [hit] = raycaster.intersectObjects(current.floors.filter((f) => f.group.visible).map((f) => f.spaces), false);
      mark(hit ? { mesh: hit.object, n: hit.instanceId } : null);
      if (!hit) return null;
      const { floor } = hit.object.userData, [id, , , , drive, walk, section] = floor.spaces[hit.instanceId];
      return { id: `garage-space/${current.garage.id}/${floor.name.replaceAll(' ', '-').toLowerCase()}/${id}`, number: id, floor: floor.name, drive, walk, section, here: floor.entrance.here };
    },
  };
}
