import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { addTrees } from './landscape.js?v=chapel-garden-seats';

const unitBox = new THREE.BoxGeometry();
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
const foliage = new THREE.IcosahedronGeometry(1, 1);
const finish = (color, roughness = .83, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const post = finish(0x474847, .66, .23);
const boards = finish(0x514a43, .91);
const joints = finish(0x797c7b);
const planterWall = finish(0xcfd0c8, .91);
const mulch = groundMaterial('soil', 0x524235);
const table = finish(0xdedfd8);
const tableMetal = finish(0x899390, .53, .36);
const seating = finish(0x7b9498, .75);
const fabric = new THREE.MeshStandardMaterial({ color: 0xa29e94, roughness: .97, side: THREE.DoubleSide });
const shrub = finish(0x62714c, .93);
const bulb = new THREE.MeshStandardMaterial({ color: 0xe3d9c9, emissive: 0xffe4b8, emissiveIntensity: 0 });
bulb.userData.nightGlow = 'evening';

export function applyLairPatioAccess(data, patio) {
  if (!patio || !data.route_endpoints?.walk) return;
  const { old_patio_paths: oldPaths, public_approach: approach } = patio;
  data.highways = data.highways.filter(({ id }) => !oldPaths.includes(id));
  for (const way of data.highways) {
    if (way.id !== approach.way) continue;
    const end = way.osm_node_ids.indexOf(approach.retained_node);
    if (end < 1) continue;
    // Preserve the public crossing and its short apron outside the fence.
    way.osm_node_ids = [approach.endpoint.node, ...way.osm_node_ids.slice(end)];
    way.centerline_xz_m = [approach.end_xz_m, ...way.centerline_xz_m.slice(end)];
  }
  const outside=patio.west_screen_path;
  const western=outside && data.highways.find(({id})=>id===outside.way);
  const start=western?.osm_node_ids.indexOf(outside.first_retained_node);
  if (start>0) {
    western.osm_node_ids=western.osm_node_ids.slice(start);
    western.centerline_xz_m=[outside.terminal_xz_m,...western.centerline_xz_m.slice(start+1)];
    western.width=outside.clear_width_m;
    western.surface=outside.finish;
  }
  const connected = data.highways.some(({ id, osm_node_ids: nodes }) =>
    id === approach.way && nodes.includes(approach.endpoint.node));
  if (connected && !data.route_endpoints.walk.some(({ id }) => id === approach.endpoint.id)) {
    data.route_endpoints.walk.push(approach.endpoint);
  }
}

export function buildMaloneLairPatio(terrain, patio) {
  const group = new THREE.Group();
  group.name = 'The Lair · renovated dining patio';
  const [west, north, east, south] = patio.bounds_xz_m;
  const lift = patio.pavement_lift_m;
  const height = (x, z) => terrain.heightAt(x, z) + lift;
  const cols=22, rows=18;
  const pavement = new THREE.PlaneGeometry(east - west, south - north, cols, rows)
    .rotateX(-Math.PI / 2).translate((west + east) / 2, 0, (north + south) / 2);
  const positions = pavement.attributes.position;
  for (let i = 0; i < positions.count; i++) positions.setY(i, height(positions.getX(i), positions.getZ(i)));
  pavement.computeVertexNormals();
  setGroundUV(pavement);
  const deck = new THREE.Mesh(pavement, groundMaterial('concrete', 0xadb0ad));
  deck.name = 'Lair patio · jointed cool gray concrete';
  deck.receiveShadow = true;
  group.add(deck);

  // Match the actual deck edge vertices to the sill and side returns.
  // This landing is inside the dining enclosure, never a public connector.
  const door=patio.terrace_return;
  const [lo,hi]=door.opening_z_m;
  const sill=terrain.heightAt(door.wall_x_m,door.door_z_m)+door.threshold_lift_m;
  const seam=[lo,hi];
  for(let i=0;i<positions.count;i++) {
    const z=positions.getZ(i);
    if(Math.abs(positions.getX(i)-east)<.001 && z>lo && z<hi) seam.push(z);
  }
  seam.sort((a,b)=>a-b);
  const edge=z=>{
    const t=rows*(z-north)/(south-north), i=Math.floor(t);
    return [east,THREE.MathUtils.lerp(positions.getY(i*(cols+1)+cols),positions.getY((i+1)*(cols+1)+cols),t-i),z];
  };
  const apron=[];
  for(let i=1;i<seam.length;i++) {
    const a=edge(seam[i-1]),b=edge(seam[i]);
    const c=[door.wall_x_m,sill-.006,seam[i-1]],d=[door.wall_x_m,sill-.006,seam[i]];
    apron.push(...a,...b,...c,...c,...b,...d);
  }
  const landing=new THREE.BufferGeometry();
  landing.setAttribute('position',new THREE.Float32BufferAttribute(apron,3));
  landing.computeVertexNormals();
  setGroundUV(landing);
  const pad=new THREE.Mesh(landing,deck.material);
  pad.name='Lair patio · private threshold apron';
  pad.receiveShadow=true;
  group.add(pad);

  const scoring = [];
  for (let x = west + 2.45; x < east - .02; x += 2.45) {
    drapedStrip(scoring, [x, north], [x, south], .014, terrain, lift + .009);
  }
  for (let z = north + 2.62; z < south - .02; z += 2.62) {
    drapedStrip(scoring, [west, z], [east, z], .014, terrain, lift + .009);
  }
  const jointsGeometry = new THREE.BufferGeometry();
  jointsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(scoring, 3));
  jointsGeometry.computeVertexNormals();
  const lines = new THREE.Mesh(jointsGeometry, joints);
  lines.name = 'Lair patio · concrete control joints';
  lines.receiveShadow = true;
  group.add(lines);

  const batches = new Map();
  const dummy = new THREE.Object3D();
  function part(name, material, form, at, size, yaw = 0) {
    if (!batches.has(name)) batches.set(name, { material, form, matrices: [] });
    dummy.position.set(...at);
    dummy.scale.set(...size);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    batches.get(name).matrices.push(dummy.matrix.clone());
  }
  const box = (name, material, at, size, yaw) => part(name, material, unitBox, at, size, yaw);
  const cylinder = (name, material, at, size) => part(name, material, unitCylinder, at, size);
  for (const [a, b] of patio.fence_runs_xz_m) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const count = Math.ceil(length / 1.92);
    const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count;
      const x = THREE.MathUtils.lerp(a[0], b[0], t);
      const z = THREE.MathUtils.lerp(a[1], b[1], t);
      const y = height(x, z);
      for (let row = 0; row < 5; row++) {
        box('Lair patio · horizontal dark screen boards', boards, [x, y + .17 + row * .18, z],
          [length / count - .041, .168, .05], yaw);
      }
      box('Lair patio · top and bottom screen rail', post, [x, y + 1.01, z], [length / count + .018, .051, .073], yaw);
      box('Lair patio · top and bottom screen rail', post, [x, y + .052, z], [length / count + .018, .046, .065], yaw);
      const px = THREE.MathUtils.lerp(a[0], b[0], i / count);
      const pz = THREE.MathUtils.lerp(a[1], b[1], i / count);
      box('Lair patio · square metal screen posts', post, [px, height(px, pz) + .524, pz], [.083, 1.069, .082]);
    }
  }

  // Cap free ends too. Shared corners already have a post on the next run.
  for (const [,end] of patio.fence_runs_xz_m) {
    if (patio.fence_runs_xz_m.some(([start])=>Math.hypot(start[0]-end[0],start[1]-end[1])<.04)) continue;
    const [x,z]=end;
    box('Lair patio · square metal screen posts',post,[x,height(x,z)+.524,z],[.083,1.069,.082]);
  }

  const trees = [];
  for (const [x, z, width, depth, treeHeight, treeRadius] of patio.planters) {
    const y = height(x, z);
    box('Lair patio · white raised planters', planterWall, [x, y + .22, z], [width, .45, depth]);
    box('Lair patio · bark mulch inside planter', mulch,
      [x, y + .44, z], [width - .23, .027, depth - .23]);
    trees.push({ form: 'broadleaf', xz_m: [x, z], ground_m: y + .45, height_m: treeHeight,
      radius_m: treeRadius, bark_color: 0x6c6355 });
    for (let i = 0; i < 7; i++) {
      const theta = i * 2.31 + x;
      const px = x + Math.cos(theta) * width * .34;
      const pz = z + Math.sin(theta) * depth * .34;
      part('Lair patio · planter understory', shrub, foliage, [px, y + .53 + (i % 3) * .025, pz], [.25, .17, .23]);
    }
  }
  addTrees(group, trees, finish(0x5e754b, .97));

  const canopyTriangles = [];
  function parasol(x, y, z) {
    cylinder('Lair patio · slim umbrella poles', tableMetal, [x, y + 1.19, z], [.034, 2.38, .034]);
    const central = [x, y + 2.55, z], radius = 1.72;
    for (let k = 0; k < 8; k++) {
      const corner = (i) => [x + radius * Math.cos(i * Math.PI / 4), y + 2.24, z + radius * Math.sin(i * Math.PI / 4)];
      const a = corner(k), b = corner(k + 1);
      const mid = [(a[0] + b[0]) / 2, y + 2.285, (a[2] + b[2]) / 2];
      canopyTriangles.push(...central, ...a, ...mid, ...central, ...mid, ...b);
    }
  }

  for (const [x, z, high, shade, rotation] of patio.table_positions) {
    const y = height(x, z), rise = high ? 1.03 : .74;
    box('Lair patio · square off-white tabletops', table, [x, y + rise, z], [.78, .044, .78], rotation);
    cylinder('Lair patio · brushed metal pedestal bases', tableMetal, [x, y + .024, z], [.245, .044, .245]);
    cylinder('Lair patio · brushed metal table supports', tableMetal, [x, y + rise / 2, z], [.037, rise, .037]);
    if (shade) parasol(x, y, z);
    const chairCount = high ? 2 : 4;
    for (let k = 0; k < chairCount; k++) {
      const yaw = rotation + k * (2 * Math.PI / chairCount) + .05;
      const h = high ? .67 : .43;
      const local = (dx, dy, dz) => [
        x + dx * Math.cos(yaw) + (dz + .75) * Math.sin(yaw),
        y + dy,
        z - dx * Math.sin(yaw) + (dz + .75) * Math.cos(yaw),
      ];
      box('Lair patio · muted blue-gray chair seats', seating, local(0, h, 0), [.34, .036, .35], yaw);
      box('Lair patio · muted blue-gray chair backs', seating, local(0, h + .23, .165), [.32, .17, .034], yaw);
      for (const xx of [-.146, .146]) {
        box('Lair patio · tapered chair frames', seating, local(xx, h / 2, -.13), [.032, h, .037], yaw);
        box('Lair patio · tapered chair frames', seating, local(xx, (h + .29) / 2, .148), [.032, h + .29, .038], yaw);
      }
      if (high) box('Lair patio · high-chair foot bars', seating, local(0, .21, -.136), [.29, .027, .029], yaw);
    }
  }

  const umbrellas = new THREE.BufferGeometry();
  umbrellas.setAttribute('position', new THREE.Float32BufferAttribute(canopyTriangles, 3));
  umbrellas.computeVertexNormals();
  const shades = new THREE.Mesh(umbrellas, fabric);
  shades.name = 'Lair patio · light gray octagonal parasols';
  shades.castShadow = shades.receiveShadow = true;
  group.add(shades);

  const wires = [];
  for (const [a, b] of patio.light_runs_xz_m) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const points = Math.ceil(length / .58);
    const cableY = Math.max(height(...a), height(...b)) + 3.93;
    const location = (t) => [THREE.MathUtils.lerp(a[0], b[0], t),
      cableY - .30 * 4 * t * (1 - t), THREE.MathUtils.lerp(a[1], b[1], t)];
    for (const [x, z] of [a, b]) {
      const h = cableY - height(x, z);
      cylinder('Lair patio · thin string-light support poles', post, [x, height(x, z) + h / 2, z], [.033, h, .033]);
    }
    for (let i = 0; i < points; i++) {
      const [x, y, z] = location(i / points);
      wires.push(x, y, z, ...location((i + 1) / points));
      if (i % 2 === 1) cylinder('Lair patio · hanging string-light capsules', bulb, [x, y - .081, z], [.018, .11, .018]);
    }
  }
  const cable = new THREE.BufferGeometry();
  cable.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  const strands = new THREE.LineSegments(cable, new THREE.LineBasicMaterial({ color: 0x424342 }));
  strands.name = 'Lair patio · sagging string-light cables';
  group.add(strands);

  for (const [name, { material, form, matrices }] of batches) {
    const mesh = new THREE.InstancedMesh(form, material, matrices.length);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    group.add(mesh);
  }
  return group;
}
