import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { signLettering } from './campus-sign-lettering.js';

const unit = new THREE.BoxGeometry();
const material = (color, roughness = .85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const concrete = material(0xd2cab9);
const brick = material(0xb8a183);
const lintel = material(0xe1dcd0);
const recess = material(0x394349);
const glass = material(0x3d535a, .46, .06);
glass.userData.windowLight = true;
const sidelight = material(0x324348, .50, .04);
const doorFrame = material(0xbcc2bf, .41, .35);
const loadingDoor = material(0x5c686e, .66, .18);
const shutterRib = material(0x758088, .70, .15);
const paint = material(0xc7a265, .96);
const joint = material(0xa69f91, .94);

function box(group, name, finish, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(unit, finish);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildCommunicationArtsEntries(group, layout, terrain, base) {
  const { east, north } = layout;
  const [x, z] = east.xz_m;
  const floor = terrain.heightAt(x + .32, z) - base + .216;
  const entryWidth = east.width_m;
  const header = east.glazing_height_m;
  box(group, 'Communication Arts · entrance recess', recess, x + .047, floor + header / 2, z, .10, header, entryWidth);
  for (const side of [-1, 1]) {
    const jambZ = z + side * (entryWidth / 2 + .16);
    box(group, 'Communication Arts · brick entrance jamb', brick, x + .09, floor + 2.66, jambZ, .38, 5.32, .39);
    box(group, 'Communication Arts · glass sidelight', sidelight, x + .114, floor + header / 2,
      z + side * (entryWidth / 4 + .44), .055, header - .10, entryWidth / 2 - .88);
    box(group, 'Communication Arts · sidelight mullion', doorFrame, x + .158, floor + header / 2,
      z + side * (entryWidth / 4 + .57), .041, header, .042);
    box(group, 'Communication Arts · glazed double entrance door', glass, x + .124, floor + 1.11,
      z + side * .447, .06, 2.18, .85);
    for (const offset of [-.413, .413]) {
      box(group, 'Communication Arts · door stile', doorFrame, x + .173, floor + 1.12,
        z + side * .447 + offset, .057, 2.25, .063);
    }
    box(group, 'Communication Arts · door pull', doorFrame, x + .231, floor + 1.01,
      z + side * .097, .054, .24, .031);
  }
  box(group, 'Communication Arts · glazed transom', glass, x + .112, floor + (header + 2.27) / 2,
    z, .06, header - 2.27, 1.78);
  for (const level of [.045, 1.97, 2.26, header]) {
    const fullWidth = level !== 2.26;
    box(group, 'Communication Arts · horizontal door and sidelight framing', doorFrame, x + .163,
      floor + level, z, .055, .047, fullWidth ? entryWidth : 1.77);
  }
  box(group, 'Communication Arts · pale panel over entrance', lintel, x + .043,
    floor + (header + 5.78) / 2, z, .17, 5.78 - header, entryWidth + .22);
  if (typeof document !== 'undefined') {
    const name = signLettering(['WIL AND MARY JANE', 'VON DER AHE COMMUNICATION ARTS'],
      entryWidth * .81, .49, { color: '#616159' });
    name.name = 'Communication Arts · entrance lettering';
    name.position.set(x + .137, floor + header + .54, z);
    name.rotation.y = Math.PI / 2;
    group.add(name);
  }

  const [nx, nz] = north.xz_m;
  const loadingFloor = terrain.heightAt(nx, nz - .24) - base + .137;
  const roof = north.eave_m - terrain.referenceElevation - base;
  const opening = roof - loadingFloor - .57;
  const width = north.width_m;
  box(group, 'Communication Arts · north service facade', brick, nx - .35, (roof + loadingFloor) / 2,
    nz - .027, north.face_width_m, roof - loadingFloor, .12);
  box(group, 'Communication Arts · north pale service lintel', lintel, nx - .35, roof - .26,
    nz - .105, north.face_width_m + .11, .53, .23);
  box(group, 'Communication Arts · north roller loading door', loadingDoor, nx, loadingFloor + opening / 2,
    nz - .123, width, opening, .085);
  for (let offset = .11; offset < opening; offset += .133) {
    box(group, 'Communication Arts · loading door horizontal slat', shutterRib, nx,
      loadingFloor + offset, nz - .178, width - .085, .014, .029);
  }
  for (const side of [-1,1]) {
    box(group, 'Communication Arts · loading door steel guide', recess, nx + side * (width / 2 + .025),
      loadingFloor + opening / 2, nz - .192, .079, opening, .096);
  }
  const serviceX = nx + width / 2 - .47;
  box(group, 'Communication Arts · personnel leaf in loading door', recess, serviceX, loadingFloor + 1.03,
    nz - .206, .91, 2.06, .071);
  box(group, 'Communication Arts · personnel leaf face', loadingDoor, serviceX, loadingFloor + 1.02,
    nz - .25, .82, 1.95, .03);
  box(group, 'Communication Arts · service wall sconce', recess, nx + width / 2 + 1.45, loadingFloor + 2.56,
    nz - .16, .13, .23, .14);
}

export function buildCommunicationArtsGround(group, layout, terrain) {
  const strip = (name, material, start, end, width, lift) => {
    const vertices=[];
    drapedStrip(vertices, start, end, width, terrain, lift);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const [x,z] = layout.east.xz_m;
  const apron = groundMaterial('concrete', 0xd4cdc0);
  strip('Communication Arts · approach to double doors', apron, [x + .02,z], [x + 2.02,z], 6.75, .212);
  strip('Communication Arts · concrete threshold joint', joint, [x+.65,z-3.375], [x+.65,z+3.375], .026, .217);

  const [nx,nz] = layout.north.xz_m;
  const asphalt = groundMaterial('asphalt', 0x706a60);
  strip('Communication Arts · asphalt loading apron', asphalt, [nx-.45,nz-.06], [nx-.45,nz-5.18],
    layout.north.face_width_m + .3, .139);
  for (const offset of [-3.75,-2.59,-1.43,-.27,.89,2.05]) {
    strip('Communication Arts · aged loading apron stripe', paint,
      [nx+offset,nz-2.83], [nx+offset+.82,nz-3.97], .066, .173);
  }
}

export function addCommunicationArtsEntranceRoute(data, layout) {
  const route = layout?.east.route;
  if (!route || data.highways.some(({id}) => id === route.id)) return;
  const passage = data.highways.find(({id}) => id === 'lmu/path/sftv-covered-walk');
  const junction = passage?.osm_node_ids.indexOf(route.junction_node) ?? -1;
  if (junction < 0) return;
  data.highways.push({
    id: route.id, highway: 'footway', pedestrian_candidate: true, vehicle_candidate: false,
    centerline_xz_m: [passage.centerline_xz_m[junction], route.end_xz_m],
    osm_node_ids: [route.junction_node, route.endpoint.node], width: '2.15', surface: 'concrete',
    authored_pavement: true, reference_alignment: ['COM-ENTRY-LMU','FP-TOUR-02'],
  });
  data.route_endpoints.walk.push(route.endpoint);
}
