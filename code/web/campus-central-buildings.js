import * as THREE from './vendor/three/three.module.min.js';
import { buildFoleyExterior } from './foley-exterior.js?v=b8a';
import { buildingShift, mergeBuildingSolids } from './building-geometry.js';
import { signLettering } from './campus-sign-lettering.js';
import { buildFitzpatrickScreen } from './fitzpatrick-screen.js?v=covered-arts-link';
import { dressFitzpatrickCore, dressFitzpatrickGallery } from './fitzpatrick-frontages.js?v=b8a';
import { finishEastHall } from './east-hall-exterior.js?v=b8a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';

const box = new THREE.BoxGeometry(1, 1, 1);
const standard = (color, roughness = 0.88, side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, side });
const plaster = standard(0xece6dc);
const trim = standard(0xe2d9cb);
const glass = standard(0x5c6b73, 0.36);
glass.userData.windowLight = true;
const frame = standard(0x8d938e, 0.62);
const tile = standard(0xa8684e, 0.88, THREE.DoubleSide);
const foil = standard(0xd7ddd9, 0.54, THREE.DoubleSide);

function birdNestRoofMaterial() {
  const material = standard(0x52585c, .93, THREE.DoubleSide);
  if (typeof document === 'undefined') return material;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (let row = 0; row < 8; row++) {
    for (let tile = -1; tile < 4; tile++) {
      const u = tile * 32 + (row % 2) * 16;
      const v = row * 16;
      const shade = 188 + ((tile + 4) * 13 + row * 19) % 42;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(u, v, 32, 16);
      ctx.fillStyle = '#818485';
      ctx.fillRect(u, v + 15, 32, 1);
      ctx.fillRect(u, v, 1, 15);
    }
  }
  material.map = new THREE.CanvasTexture(canvas);
  material.map.wrapS = material.map.wrapT = THREE.RepeatWrapping;
  material.map.colorSpace = THREE.SRGBColorSpace;
  material.map.anisotropy = 4;
  return material;
}

function rectangle([west, north, east, south]) {
  return [[west, north], [east, north], [east, south], [west, south], [west, north]];
}

function addBox(group, finish, x, y, z, w, h, depth) {
  const mesh = new THREE.Mesh(box, finish);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, depth);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function windowOnNorth(group, x, y, z, width, height, bars = 2) {
  addBox(group, frame, x, y, z, width + 0.15, height + 0.14, 0.15);
  addBox(group, glass, x, y, z - 0.09, width, height, 0.042).name = 'North-facing exterior glazing';
  addBox(group, trim, x, y - height / 2 - 0.08, z - 0.11, width + 0.22, 0.13, 0.23);
  for (let i = 1; i < bars; i++) addBox(group, frame, x + width * (i / bars - 0.5), y, z - 0.12, 0.05, height, 0.04);
}

function stRobertsSouthWindow(group,x,y,z,groundFloor) {
  const width=groundFloor?1.31:1.44, height=groundFloor?1.66:1.80;
  const mullion=trim;
  addBox(group,trim,x,y,z,width+.19,height+.17,.17).name='St. Robert’s south · raised window casing';
  addBox(group,glass,x,y,z+.102,width,height,.061).name='St. Robert’s south · inset sash glazing';
  for(const [offset,rise] of [[-.33,height],[0,height],[.33,height]]) {
    addBox(group,mullion,x+offset*width,y,z+.147,.042,rise,.045).name='St. Robert’s south · vertical sash division';
  }
  for(const offset of [-1/3,0,1/3]) {
    addBox(group,mullion,x,y+height*offset,z+.148,width,.037,.044).name='St. Robert’s south · horizontal glazing bar';
  }
  addBox(group,plaster,x,y-height/2-.066,z+.109,width+.29,.129,.31).name='St. Robert’s south · projecting sill';
}

export const MALONE_WEST_APRON_LIFT = .235;

export function setMaloneWestEntrance(data, entry) {
  const path = entry?.approach;
  if (!path || !data.route_endpoints?.walk) return;
  if (data.highways.some(({ id }) => id === path.id)) return;
  const connected = data.highways.some(({ id, pedestrian_candidate, osm_node_ids: nodes }) =>
    id !== path.replaces_way && pedestrian_candidate && nodes.includes(path.anchor));
  if (!connected) return;
  data.highways = data.highways.filter(({ id }) => id !== path.replaces_way);
  const { id, width_m: width, xz_m: line, nodes, stop } = path;
  data.highways.push({
    id, highway: 'footway', surface: 'concrete', width: String(width),
    pedestrian_candidate: true, vehicle_candidate: false, authored_pavement: true,
    centerline_xz_m: line, osm_node_ids: nodes, reference_alignment: entry.source_ids,
  });
  const index = data.route_endpoints.walk.findIndex(({ id }) => id === stop.id);
  if (index < 0) data.route_endpoints.walk.push(stop);
  else data.route_endpoints.walk[index] = stop;
}

export function addStRobertsSouthApproach(data, entry) {
  const stop=entry?.outdoor_stop;
  if (!stop || data.route_endpoints.walk.some(({id})=>id===stop.id)) return;
  const containsStop=data.highways.some(({pedestrian_candidate,osm_node_ids})=>pedestrian_candidate&&osm_node_ids.includes(stop.node));
  if (containsStop) data.route_endpoints.walk.push(stop);
}

export function addStRobertsEastApproach(data, entry) {
  const path = entry?.approach;
  if (!path || data.route_endpoints.walk.some(({id}) => id === path.end.id)) return;
  if (!data.highways.some(({osm_node_ids,pedestrian_candidate}) => pedestrian_candidate && osm_node_ids.includes(path.nodes[0]))) return;
  data.highways.push({ id:path.id, highway:'footway', pedestrian_candidate:true, vehicle_candidate:false,
    centerline_xz_m:path.points_xz_m, osm_node_ids:path.nodes, width:String(path.width_m), surface:'concrete',
    authored_pavement:true, reference_alignment:entry.source_ids });
  data.route_endpoints.walk.push(path.end);
}

function stRobertsEastEntry(group, entry, terrain, base, eave) {
  const [x,z] = entry.xz_m;
  const grade = terrain.heightAt(x+.82,z)-base;
  const sill = grade+entry.threshold_lift_m;
  const height = eave-sill;
  const doorFinish = standard(0x4c4034,.73);
  const lightStone = standard(0xe8dfcc,.79);
  const bronze = standard(0x70654f,.53);
  const width = entry.width_m;
  const at = (finish, offset, y, across, depth, h, w, name) => {
    const mesh = addBox(group,finish,x+offset,sill+y,z+across,depth,h,w);
    if (name) mesh.name = 'St. Robert’s · '+name;
    return mesh;
  };
  at(doorFinish,.166,1.27,0,.121,2.53,width,'east entrance doors');
  at(trim,.26,2.66,0,.475,.318,2.72,'east entry lintel');
  at(lightStone,.188,.016,0,.78,.028,width+.32,'east door threshold').userData.walkSurface = true;
  at(lightStone,.506,-.089,0,.51,.171,width+.38,'east entrance step').userData.walkSurface = true;
  at(trim,.305,1.28,0,.04,2.45,.045);
  for (const side of [-1,1]) {
    at(doorFinish,.272,1.07,side*.17,.116,.33,.038);
    at(plaster,.34,height*.48,side*1.55,.44,height*.94,.65,'east entrance pilaster');
    at(lightStone,.445,2.65,side*1.55,.52,.132,.82,'pilaster capital');
    at(bronze,.685,2.19,side*1.70,.19,.316,.156,'east door lantern bracket');
    at(glass,.714,2.22,side*1.70,.143,.14,.105,'east entry lantern');
    at(bronze,.727,2.366,side*1.70,.177,.062,.179);
    at(trim,.17,4.25,side*4.22,.46,.184,3.90,'east window band ledge');
    at(lightStone,.31,4.49,side*4.22,.46,.105,3.90);
    at(plaster,.13,height*.64,side*5.85,.34,height*.65,.44);
    for (const [y,w,h,columns,rows] of [[2.04,1.22,2.47,2,5],[height*.48,2.31,2.42,4,4],[height*.77,2.42,2.16,4,4]]) {
      const across = side*4.13;
      at(lightStone,.128,y,across,.27,h+.235,w+.28,'east stucco window frame');
      at(glass,.292,y,across,.066,h,w,'east divided exterior window');
      for (let i=1;i<columns;i++) at(trim,.342,y,across+w*(i/columns-.5),.054,h,.051);
      for (let i=1;i<rows;i++) at(trim,.34,y+h*(i/rows-.5),across,.052,.041,w);
      at(trim,.344,y-h/2-.09,across,.34,.118,w+.30,'east window sill');
    }
  }
  at(plaster,.225,height*.52,0,.33,1.46,2.48,'cast name panel over east entrance');
  at(trim,.289,height*.70,0,.36,.163,2.895);
  for (let row=0;row<3;row++) {
    for (let col=0;col<6;col++) at(bronze,.272,height*.86+row*.14,(col-2.5)*.225,.041,.086,.125,'east upper grille opening');
  }
  at(trim,.158,height-.015,0,.48,.22,18.82,'east roof cornice');
  if (entry.approach) {
    const path = entry.approach;
    const trail = [...path.points_xz_m,[x+.22,z]];
    const positions = [];
    // Overlap the two strips across the inside of the dogleg. Otherwise the
    // ray at the vertex can fall between the two flat ends to bare terrain.
    for (let i=1;i<trail.length;i++) {
      const a=trail[i-1], b=trail[i], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length<.01) continue;
      const before=a.map((v,j)=>v-(b[j]-v)*.06/length);
      const after=b.map((v,j)=>v+(v-a[j])*.06/length);
      drapedStrip(positions,before,after,path.width_m,terrain,.19);
    }
    for (let i=1;i<positions.length;i+=3) positions[i]-=base;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const paving = new THREE.Mesh(geometry,groundMaterial('concrete',0xcac2b2));
    paving.name = 'St. Robert’s · east entry forecourt paving';
    paving.userData.walkSurface = true;
    paving.receiveShadow = true;
    group.add(paving);
  }

  if (typeof document !== 'undefined') {
    const name = signLettering(['ST. ROBERT’S','HALL'],1.88,.58,{color:'#686659',serif:true});
    name.name = 'St. Robert’s · east hall name';
    name.position.set(x+.410,sill+height*.52,z);
    name.rotation.y = Math.PI/2;
    group.add(name);
  }
}

function stRobertsLawnEntry(group, spec, terrain, base) {
  const [x,z] = spec.xz_m;
  const w = spec.width_m;
  const grade = terrain.heightAt(x, z + 1.25) - base;
  const rise = spec.approximate_step_rise_m;
  const sill = grade + rise;
  addBox(group, plaster, x, sill + 1.43, z + .102, w + .32, 2.86, .23).name = 'St. Robert’s · south entrance casing';
  addBox(group, glass, x, sill + 1.32, z + .236, w, 2.64, .07).name = 'St. Robert’s · south double doors and transom';
  for (const offset of [-w/2,0,w/2]) {
    addBox(group, frame, x + offset, sill+1.32,z+.285,.038,2.65,.059);
  }
  addBox(group, frame,x,sill+2.13,z+.284,w,.062,.064);
  for (const side of [-1,1]) {
    addBox(group, frame,x+side*.18,sill+1.03,z+.313,.035,.33,.051);
  }
  const landing = addBox(group, trim, x, sill - .104, z + .67, w + .65, .208, 1.34);
  landing.name = 'St. Robert’s · south entrance landing';
  landing.userData.walkSurface = true;
  const tread = addBox(group, trim, x, grade + rise * .25,z + 1.47,w+.65,rise*.50,.32);
  tread.name = 'St. Robert’s · lawn-side threshold step';
  tread.userData.walkSurface = true;
}

function designCenterServiceSide(group, layout, terrain, base, low, ridgedMetal, joints) {
  const equipment = standard(0x4c4d49, .76);
  const doorFinish = standard(0xa9ada7,.71);
  const bumper = standard(0xd8bc73,.81);
  const [,b,,d] = layout.main_bounds_xz_m;
  const xAt = (z) => THREE.MathUtils.lerp(44.786,45.008,(z-b)/(d-b));
  const wall = layout.lot_f_wall;
  const z = wall.service_z_m, x = xAt(z);
  const grade = terrain.heightAt(x+.32,z)-base;
  const w = wall.service_width_m;
  addBox(group, frame,x+.052,grade+1.08,z,.143,2.16,w+.13).name = 'Design Center · Lot F service door frame';
  addBox(group, doorFinish,x+.144,grade+1.04,z,.055,2.07,w).name = 'Design Center · Lot F service door';
  addBox(group, equipment,x+.178,grade+1.03,z+.19,.04,2.05,.033);
  addBox(group, frame,x+.202,grade+.99,z-.018,.05,.16,.12);
  for (const side of [-1,1]) {
    addBox(group, bumper,x+.74,grade+.46,z+side*(w*.5+.24),.116,.92,.116).name = 'Design Center · service door protection bollard';
  }
  for (const bay of wall.equipment_z_m) {
    const line = xAt(bay);
    const y=terrain.heightAt(line+.47,bay)-base;
    addBox(group, trim,line+.49,y+.082,bay,1.10,.164,2.72);
    for (const offset of [-.58,.58]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(.54,.56,1.39,12),equipment);
      housing.name = 'Design Center · cylindrical Lot F equipment';
      housing.position.set(line+.52,y+.85,bay+offset);
      housing.castShadow = housing.receiveShadow = true;
      group.add(housing);
    }
  }

  const { bounds_xz_m:[west,north,east,south], cap_rise_m:rise, door_x_m:doorX } = layout.vented_shop;
  const roof = low + rise;
  const centerX = (west+east)/2;
  const shade = standard(0x5e625b,.8);
  const metal = standard(0xd2d2c6,.78);
  const profile = new THREE.Shape().moveTo(west-.34,roof).lineTo(centerX,roof+.42)
    .lineTo(east+.22,roof-.02).lineTo(east+.22,roof-.11)
    .lineTo(centerX,roof+.33).lineTo(west-.34,roof-.09).closePath();
  const cap = new THREE.Mesh(new THREE.ExtrudeGeometry(profile,{depth:south-north+.52,bevelEnabled:false}),ridgedMetal);
  cap.name = 'Design Center · raised sheet-metal workshop cover';
  cap.position.z = north-.25;
  cap.castShadow = cap.receiveShadow = true;
  group.add(cap);
  for (const [xx,zz,w,d] of [
    [west+.105,(north+south)*.5,.045,south-north],
    [centerX,south-.055,east-west,.045],
  ]) {
    addBox(group,shade,xx,low+rise*.47,zz,w,rise*.91,d).name = 'Design Center · recessed upper workshop vent screen';
    for (let index=1;index<=8;index++) {
      const y=low+rise*index/10;
      addBox(group,joints,xx,y,zz,w+.035,.009,d+.035).name = 'Design Center · vent grille horizontal wire';
    }
  }
  for (const xx of [west+.17,centerX,east-.24]) {
    addBox(group,metal,xx,low+rise*.52,south-.11,.116,rise*1.04,.116).name = 'Design Center · exposed canopy post';
  }
  for (let zz=north+.27;zz<south;zz+=.38) {
    const y=terrain.heightAt(west-.1,zz)-base;
    addBox(group,joints,west-.021,(low+y)*.5,zz,.035,low-y,.022);
  }
  const doorGrade=terrain.heightAt(doorX,south+.25)-base;
  addBox(group,frame,doorX,doorGrade+1.13,south+.042,1.97,2.26,.124).name = 'Design Center · south workshop doorway casing';
  addBox(group,metal,doorX,doorGrade+1.09,south+.119,1.81,2.17,.053).name = 'Design Center · south workshop double door';
  addBox(group,joints,doorX,doorGrade+1.09,south+.15,.032,2.16,.026);
  addBox(group,frame,doorX+.12,doorGrade+1.01,south+.17,.10,.035,.052);
  const threshold=addBox(group,trim,doorX,doorGrade+.061,south+.54,2.30,.13,1.1);
  threshold.name = 'Design Center · concrete workshop threshold';
  threshold.userData.walkSurface=true;
}

function hipRoof(group, bounds, eave, ridge, platform) {
  const [left, north, right, south] = bounds;
  const outer = [[left - 0.28, eave, north - 0.32], [right + 0.28, eave, north - 0.32],
    [right + 0.28, eave, south + 0.32], [left - 0.28, eave, south + 0.32]];
  const [pWest, pNorth, pEast, pSouth] = platform;
  const inner = [[pWest, ridge, pNorth], [pEast, ridge, pNorth], [pEast, ridge, pSouth], [pWest, ridge, pSouth]];
  const positions = [], seams = [];
  for (const [i, a] of outer.entries()) {
    const next = (i + 1) % outer.length;
    const b = outer[next], c = inner[i], d = inner[next];
    positions.push(...a, ...c, ...b, ...b, ...c, ...d);
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.27);
    for (let j = 1; j < count; j++) {
      const t = j / count;
      const xz = (p, q, offset) => [THREE.MathUtils.lerp(p[0], q[0], t), p[1] + offset, THREE.MathUtils.lerp(p[2], q[2], t)];
      seams.push(...xz(a, b, 0.022), ...xz(c, d, 0.022));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const roof = new THREE.Mesh(geometry, tile);
  roof.name = 'St. Robert’s · four terracotta roof slopes';
  roof.castShadow = roof.receiveShadow = true;
  group.add(roof);
  const grooves = new THREE.BufferGeometry();
  grooves.setAttribute('position', new THREE.Float32BufferAttribute(seams, 3));
  group.add(new THREE.LineSegments(grooves, new THREE.LineBasicMaterial({ color: 0x744e42, opacity: 0.33, transparent: true })));
  const deck = standard(0xc9ceca, 0.93);
  const w = pEast - pWest, d = pSouth - pNorth, z = (pNorth + pSouth) / 2;
  addBox(group, deck, (pWest + pEast) / 2, ridge - 0.04, z, w, 0.11, d).name = 'St. Robert’s · flat ridge platform';
  for (const zz of [pNorth, pSouth]) addBox(group, trim, (pWest + pEast) / 2, ridge + 0.04, zz, w, 0.105, 0.09);
  for (const [x, zz] of [[pWest + 2.3, z + 0.55], [pWest + 22.0, z - 0.65], [pEast - 1.6, z + 0.48]]) {
    addBox(group, frame, x, ridge + 0.18, zz, 0.65, 0.36, 0.73);
  }
}

function foleyNorthArcade(group, spec, roof, terrain, base) {
  const [west, east] = spec.span_x_m;
  const [tip, wall] = spec.edge_and_wall_z_m;
  const white = standard(0xdfded6);
  const openings = standard(0x707e83);
  openings.userData.windowLight = true;
  addBox(group, white, (west + east) / 2, roof - .13, tip + .09, east - west, .26, .22).name = 'Foley north · open roof fascia';
  const ribs = [];
  const glazing = [];
  for (let x = west + .15; x < east; x += .53) {
    ribs.push([x, roof - .14, tip + .54, .246, .279, 1.01]);
  }
  const [left, right] = [west + .1, east - .45];
  const bayWidth = (right - left) / spec.bays;
  const spring = roof - 3.43;
  for (let i = 0; i <= spec.bays; i++) {
    const x = left + i * bayWidth;
    const z = tip + .43;
    const bottom = terrain.heightAt(x, z) - base + .15;
    ribs.push([x, (spring + bottom) / 2, z, .15, spring - bottom, .16]);
    if (i === spec.bays) continue;
    for (const side of [-1, 1]) {
      const start = x + (side > 0 ? bayWidth : 0);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(start, spring, z),
        new THREE.Vector3(start - bayWidth * .19 * side, roof - .85, z),
        new THREE.Vector3(x + bayWidth / 2, roof - .51, z));
      const arch = new THREE.Mesh(new THREE.TubeGeometry(curve, 11, .08, 7, false), white);
      arch.name = 'Foley north · pointed arcade rib';
      arch.castShadow = arch.receiveShadow = true;
      group.add(arch);
    }
    const c = x + bayWidth * .51;
    for (const y of [roof - 1.38, roof - 4.60, roof - 7.45]) {
      const height = y < roof - 6 ? 1.68 : 1.14;
      for (const offset of [-.64, -.31, .02, .35]) {
        const x = c + offset;
        if (x > spec.wall_start_x_m + .10) glazing.push([x, y, wall - .115, .18, height, .043]);
      }
    }
  }
  for (let x = spec.wall_start_x_m + .21; x < east - .10; x += .33) {
    const bottom = terrain.heightAt(x, wall - .12) - base + .22;
    ribs.push([x, (roof + bottom) / 2 - .18, wall - .057, .105, roof - bottom - .36, .109]);
  }
  for (const [label, profiles, finish] of [
    ['Foley north · slender roof rafters, columns and wall flutes', ribs, white],
    ['Foley north · recessed slit-window groups', glazing, openings],
  ]) {
    const mesh = new THREE.InstancedMesh(box, finish, profiles.length);
    const pose = new THREE.Object3D();
    profiles.forEach(([x, y, z, width, height, depth], i) => {
      pose.position.set(x, y, z);
      pose.scale.set(width, height, depth);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.name = label;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function buildCentralBuilding(feature, layout, terrain, base, foundation, extrudeFootprint) {
  const group = new THREE.Group();
  group.name = `${feature.name} · reference-derived exterior`;
  const roof = layout.roof_elevation_m - terrain.referenceElevation - base;
  const local = (elevation) => elevation - terrain.referenceElevation - base;
  const outline = feature.footprint_xz_m;
  const holes = feature.inner_rings_xz_m ?? [];
  const bounds = [
    Math.min(...outline.map(([x]) => x)), Math.min(...outline.map(([, z]) => z)),
    Math.max(...outline.map(([x]) => x)), Math.max(...outline.map(([, z]) => z)),
  ];
  const [west, north, east, south] = bounds;
  const floor = -foundation;
  const section = (bounds, start, end) => extrudeFootprint(rectangle(bounds), [], end - start).translate(0, start, 0);
  const shell = (top) => extrudeFootprint(outline, holes, top - floor).translate(0, floor, 0);
  const solids = [];
  let color = 0xe8e2d8;
  let top = roof;

  if (layout.kind === 'st-roberts') {
    const annex = local(layout.annex_roof_elevation_m);
    const eave = local(layout.eave_elevation_m);
    const main = layout.main_bounds_xz_m;
    const [left, front, right, back] = main;
    solids.push(shell(annex), section(main, annex, eave));
    hipRoof(group, main, eave, roof, layout.ridge_platform_xz_m);
    top = roof + 0.36;
    for (const edge of [front - 0.11, back + 0.06]) {
      for (const rise of [eave - 0.30, eave * 0.38]) {
        addBox(group, trim, (left + right) / 2, rise, edge, right - left + 0.10, 0.20, 0.23);
      }
      for (let i = 0; i < 17; i++) {
        const x = left + 1.9 + i * (right - left - 4.0) / 16;
        if (i % 4 === 0) addBox(group, plaster, x - 1.1, eave * 0.53, edge - 0.08, 0.27, eave - 0.50, 0.26);
        for (const ratio of [0.18, 0.47, 0.75]) {
          if (ratio < .2 && ((edge < front && i === 10)
            || (edge > back && layout.lawn_entry && Math.abs(x - layout.lawn_entry.xz_m[0]) < 1.75))) continue;
          const y = eave * ratio;
          if (edge < front) windowOnNorth(group, x, y, edge - 0.03, 1.19, 1.78);
          else stRobertsSouthWindow(group,x,y,edge+.018,ratio<.20);
        }
      }
    }
    if (layout.east_entry) stRobertsEastEntry(group,layout.east_entry,terrain,base,eave);
    if (layout.lawn_entry) stRobertsLawnEntry(group, layout.lawn_entry, terrain, base);
    const entrance = left + 1.9 + (right - left - 4.0) * 10 / 16;
    windowOnNorth(group, entrance, 1.53, front - 0.18, 1.95, 2.89);
    addBox(group, trim, entrance, 3.21, front - 0.35, 2.45, 0.22, 0.43);
    for (const side of [-1, 1]) addBox(group, trim, entrance + side * 1.11, 1.53, front - 0.29, 0.20, 3.09, 0.30);
    for (const sideZ of [front, back]) addBox(group, tile, (left + right) / 2, eave - 0.02, sideZ, right - left + 0.76, 0.115, 0.28);
    if (layout.west_annex) {
      const roofFinish = standard(0xd7cbb8);
      const sash = standard(0xded8c9, .65);
      const wingGlass = standard(0x65716d, .46);
      wingGlass.userData.windowLight = true;
      const [start, end] = layout.west_annex.facing_span_z_m;
      const wingWall = Math.min(...feature.footprint_xz_m.map(([x]) => x)), wingX = () => wingWall;
      addBox(group, roofFinish, wingX((start + end) / 2) - .045, annex + .12, (start + end) / 2,
        .30, .37, end - start + .30).name = 'St. Robert’s west wing · parapet cap';
      for (const z of layout.west_annex.window_centres_z_m) {
        const x = wingX(z), y = terrain.heightAt(x, z) - base + 2.11;
        addBox(group, trim, x - .075, y, z, .24, 2.41, 2.37).name = 'West wing · recessed window surround';
        addBox(group, wingGlass, x - .212, y, z, .032, 2.16, 2.12).name = 'West wing · paired windows';
        for (const offset of [-.77, -.38, 0, .38, .77]) addBox(group, sash, x - .235, y, z + offset, .045, 2.16, .043);
        for (const offset of [-.57, 0, .57]) addBox(group, sash, x - .235, y + offset, z, .042, .036, 2.12);
        addBox(group, roofFinish, x - .17, y - 1.16, z, .42, .12, 2.44).name = 'West wing · projecting sill';
      }
      const planting = standard(0x66734d);
      for (const [z, length] of [[-168.4, 5.05], [-156.2, 13.5]]) {
        const x = wingX(z) - .60;
        const y = terrain.heightAt(x, z) - base;
        addBox(group, plaster, x, y + .14, z, .83, .32, length).name = 'West wing · low white planter edge';
        for (let offset = .42; offset < length; offset += .79) {
          addBox(group, planting, x + .14, y + .38, z - length / 2 + offset,
            .49, .31, .62).name = 'West wing · foundation planting';
        }
      }
      for (const [x, z, w, d, h] of layout.west_annex.roof_equipment) {
        addBox(group, roofFinish, x, annex + h / 2, z, w, h, d).name = 'West wing · rooftop service enclosure';
        addBox(group, frame, x, annex + h + .06, z, w + .16, .12, d + .16).name = 'West wing · service enclosure cap';
      }
    }
    color = 0xf1ede3;
  } else if (layout.kind === 'malone') {
    const low = local(layout.low_roof_elevation_m);
    const main = local(layout.main_roof_elevation_m);
    if (layout.low_roof_planes) {
      // Construct each survey plane directly from its clipped footprint.
      const membrane = groundMaterial('asphalt', 0xe4d9c4);
      for (const { label, elevation_m: elevation, parts_xz_m: parts } of layout.low_roof_planes) {
        const deck = local(elevation);
        for (const [outer, ...holes] of parts) {
          solids.push(extrudeFootprint(outer, holes, deck - floor).translate(0, floor, 0));
          const skin = extrudeFootprint(outer, holes, .044).translate(0, deck, 0);
          setGroundUV(skin);
          const cap = new THREE.Mesh(skin, membrane);
          cap.name = 'Malone roof · ' + label;
          cap.receiveShadow = true;
          group.add(cap);
        }
      }
    } else {
      solids.push(shell(low));
    }
    solids.push(section(layout.north_wing_xz_m, low, main),
      section(layout.center_roof_xz_m, low, main - 0.11), section(layout.tower_xz_m, low, roof));
    const [sx, sz] = buildingShift(feature);
    const front = -177.30 + sz;
    const left = -173.0 + sx, right = -148.0 + sx;
    const rise = 3.24;
    const grade = terrain.heightAt((left + right) / 2, front - 2.3) - base;
    const soffit = standard(0xd7cdc0);
    const metal = standard(0x3c423d, 0.57);
    const reflective = standard(0x4b5b61, 0.32);
    reflective.userData.windowLight = true;
    function mullionedGlass(parent, name, x, y, z, width, height, columns, rows) {
      addBox(parent, metal, x, y, z, width + 0.13, height + 0.13, 0.15).name = name + ' · frame';
      addBox(parent, reflective, x, y, z - 0.086, width, height, 0.038).name = name + ' · glazing';
      for (let k = 1; k < columns; k++) addBox(parent, metal, x + width * (k / columns - 0.5), y, z - 0.118, 0.055, height, 0.041);
      for (let k = 1; k < rows; k++) addBox(parent, metal, x, y + height * (k / rows - 0.5), z - 0.118, width, 0.054, 0.041);
    }
    if (layout.west_front) {
      const west = layout.west_front;
      const x = west.face_x_m, z = west.center_z_m;
      const forecourt = terrain.heightAt(x - 2.23, z) - base + MALONE_WEST_APRON_LIFT;
      const frontEntry = new THREE.Group();
      frontEntry.name = 'Malone Student Center · historic west entrance';
      frontEntry.position.set(x, 0, z);
      frontEntry.rotation.y = Math.PI / 2;
      group.add(frontEntry);
      const highWall = x - west.upper_face_x_m;
      const stairRise = .63, sill = forecourt + stairRise;
      const namePlate = standard(0xb9ae98);
      const cornice = standard(0xe1d7c4);
      mullionedGlass(frontEntry, 'Malone west · large gridded window', .32, main - 2.23, -highWall - .12, 3.12, 3.11, 5, 5);
      addBox(frontEntry, cornice, .32, main - 3.88, -highWall - .20, 3.48, .115, .35).name = 'Malone west · upper window sill';
      addBox(frontEntry, cornice, .02, main - .21, -highWall - .23, 8.30, .35, .67).name = 'Malone west · continuous roof cornice';
      mullionedGlass(frontEntry, 'Malone west · glazed front doors', 0, sill + 1.24, -.088, 1.76, 2.44, 2, 3);
      for (const dx of [-1.24,1.24]) {
        addBox(frontEntry, plaster, dx, sill + 1.42,-.29,.28,2.83,.58).name = 'Malone west · portal pilaster';
        addBox(frontEntry, cornice, dx, sill + 2.87,-.31,.43,.17,.65).name = 'Malone west · portal pilaster capital';
      }
      addBox(frontEntry, cornice, 0, sill+3.03,-.39,3.02,.28,.88).name = 'Malone west · entrance entablature';
      addBox(frontEntry, plaster, 0, sill+3.35,-.15,2.78,.46,.34).name = 'Malone west · historic inscription panel';
      if (typeof document !== 'undefined') {
        const letters = signLettering('LORENZO M. MALONE', 2.0, .32, {color:'#665e51',serif:true});
        letters.name = 'Malone west · Lorenzo M. Malone inscription';
        letters.rotation.y = Math.PI;
        letters.position.set(0,sill+3.35,-.331);
        frontEntry.add(letters);
      }
      const medallion = new THREE.Mesh(new THREE.CylinderGeometry(.63,.63,.094,36),namePlate);
      medallion.rotation.x = Math.PI / 2;
      medallion.position.set(2.67,main-3.03,-highWall-.073);
      medallion.name = 'Malone west · stone seal relief';
      medallion.castShadow = medallion.receiveShadow = true;
      frontEntry.add(medallion);
      const border = new THREE.Mesh(new THREE.TorusGeometry(.49,.023,6,33),cornice);
      border.position.set(2.67,main-3.03,-highWall-.128);
      frontEntry.add(border);
      for (let i=0;i<4;i++) {
        const height=stairRise*(i+1)/4;
        const tread=addBox(frontEntry, cornice,0,forecourt+height/2,-2.06+i*.40,3.60,height,.403);
        tread.name='Malone west · front stair tread';
        tread.userData.walkSurface=true;
      }
      const landing=addBox(frontEntry, cornice,0,sill-.115,-.34,3.60,.23,.65);
      landing.name='Malone west · door landing';
      landing.userData.walkSurface=true;
      for (const side of [-1, 1]) {
        const x=side*1.58;
        const bottom=new THREE.Vector3(x,forecourt+.98,-2.21);
        const top=new THREE.Vector3(x,sill+.89,-.60);
        const axis=top.clone().sub(bottom);
        const rail=addBox(frontEntry,metal,...bottom.clone().lerp(top,.5).toArray(),.046,.047,axis.length());
        rail.name='Malone west · inclined stair handrail';
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis.normalize());
        for (const [offset,rise] of [[-2.12,stairRise/4],[-.71,stairRise]]) {
          const post=addBox(frontEntry,metal,x,forecourt+rise+.44,offset,.044,.88,.047);
          post.name='Malone west · exterior handrail post';
        }
      }
      for (const dx of [-2.74,2.74]) {
        addBox(frontEntry, plaster,dx,forecourt+.23,-1.12,1.54,.46,2.20).name='Malone west · raised planter wall';
        addBox(frontEntry, standard(0x675942),dx,forecourt+.478,-1.12,1.29,.041,1.97).name='Malone west · planted soil';
      }
    }
    if (layout.south_outer) {
      const spec = layout.south_outer;
      for (const [face,centers,yOffsets,width] of [
        [spec.face_z_m,spec.upper_bays_x_m,[main-2.31,main-5.41],2.90],
        [spec.service_face_z_m,spec.low_bays_x_m,[grade+2.13],1.66],
      ]) {
        const south = new THREE.Group();
        south.name = 'Malone · continuous south elevation';
        south.position.set(0,0,face);
        south.rotation.y = Math.PI;
        group.add(south);
        const first=centers[0], last=centers.at(-1);
        for (const level of yOffsets) {
          addBox(south,trim,-(first+last)/2,level-1.01,-.162,last-first+width+.5,.125,.36).name='Malone south · continuous sill course';
          for (const x of centers) {
            const h=width>2 ? 1.64 : 1.36;
            mullionedGlass(south,'Malone south · divided window',-x,level,-.109,width,h,width>2?4:2,2);
          }
        }
        for (let k=0;k<centers.length-1;k++) {
          const x=(centers[k]+centers[k+1])/2;
          const wallHeight=yOffsets[0]+1.05-grade;
          addBox(south,plaster,-x,grade+wallHeight/2,-.090,.29,wallHeight,.26).name='Malone south · shallow wall pier';
        }
      }
    }
    addBox(group, soffit, (left + right) / 2, grade + rise, front - 1.49, right - left, 0.42, 3.14).name = 'Malone west north wing · arcade soffit';
    addBox(group, trim, (left + right) / 2, grade + rise + 0.38, front - 0.82, right - left + .44, .44, 1.78).name = 'Malone · courtyard fascia';
    const bays = [left, ...[-168.85, -163.5, -158.0, -152.65].map((x) => x + sx), right];
    for (const x of bays) {
      const pillarHeight = rise - 0.16;
      addBox(group, plaster, x, grade + pillarHeight / 2, front - 2.82, 0.61, pillarHeight, 0.56).name = 'Malone west north wing · pier';
      addBox(group, trim, x, (grade + rise + main) / 2, front - 0.105, .44, main - grade - rise, .30).name = 'Malone · upper pilaster';
    }
    for (let k = 1; k < bays.length; k++) {
      const x = (bays[k] + bays[k - 1]) / 2;
      const width = bays[k] - bays[k - 1];
      mullionedGlass(group, 'Malone · courtyard upper window', x, Math.min(main - 1.45, grade + 5.35), front - 0.12,
        k === 1 ? 1.42 : width - 1.14, 2.31, k === 1 ? 2 : 4, 3);
      mullionedGlass(group, 'Malone · top-storey window', x, Math.min(main - 1.40, grade + 9.01), front - 0.12,
        width - 1.25, 1.80, 3, 2);
      if (k > 1) mullionedGlass(group, 'Malone west north wing · glazed bay', x, grade + 1.28, front - 0.12, k === 3 ? 2.43 : 2.03, 2.39, k === 3 ? 4 : 3, 2);
    }
    addBox(group, trim, (left + right) / 2, grade + 7.11, front - .22, right - left + .42, .16, .49).name = 'Malone · mid-storey projecting cornice';
    addBox(group, soffit, (left + right) / 2, main - .25, front - .36, right - left + .65, .31, .77).name = 'Malone · deep upper cornice';
    addBox(group, plaster, (left + right) / 2, main - .055, front - .44, right - left + .77, .12, .92).name = 'Malone · upper cornice coping';


    if (layout.north_east_wing) {
      const { face_z_m: face, x_span_m: [a, b], bay_centers_x_m: centers } = layout.north_east_wing;
      const wingGrade = terrain.heightAt((a + b) / 2, face - 1.8) - base;
      const canopyY = wingGrade + 2.63;
      addBox(group, soffit, (a + b) / 2, canopyY, face - .77, b - a, .24, 1.62).name = 'Malone · northeast arcade soffit';
      addBox(group, trim, (a + b) / 2, low - .12, face - .105, b - a + .20, .20, .33).name = 'Malone · northeast wing eave';
      for (const x of centers) {
        mullionedGlass(group, 'Malone · northeast upper window', x, Math.min(low - .98, wingGrade + 4.19),
          face - .096, 2.18, 1.52, 2, 2);
        mullionedGlass(group, 'Malone · northeast glazed doorway', x, wingGrade + 1.20, face - .103, 1.69, 2.30, 2, 2);
        addBox(group, plaster, x + 1.77, wingGrade + 1.28, face - 1.51, .56, 2.57, .44).name = 'Malone · northeast arcade pier';
      }
    }
    for (const [faceX, z0, z1, vents] of layout.east_service_faces ?? []) {
      const z = (z0 + z1) / 2;
      const serviceGrade = terrain.heightAt(faceX + .4, z) - base;
      addBox(group, trim, faceX + .09, low - .105, z, .39, .21, z1 - z0 + .16).name = 'Malone · east service parapet';
      addBox(group, trim, faceX + .115, serviceGrade + 2.31, z, .24, .13, z1 - z0).name = 'Malone · east service stringcourse';
      for (let seam = z0 + 2.55; seam < z1 - .2; seam += 4.74) {
        addBox(group, frame, faceX + .044, (serviceGrade + low) / 2, seam, .033, low - serviceGrade - .07, .024).name = 'Malone · service wall control joint';
      }
      for (const vent of vents) {
        const y = serviceGrade + (vent < -165 ? 3.62 : 2.76);
        const h = vent < -165 ? 2.16 : 1.17;
        addBox(group, metal, faceX + .075, y, vent, .12, h + .13, 1.34).name = 'Malone · east service louver recess';
        for (let blade = -.5; blade <= .51; blade += .09) {
          addBox(group, frame, faceX + .16, y + h * blade, vent, .093, .040, 1.28).name = 'Malone · aluminum louver blade';
        }
      }
    }
    for (const [x, z, width, depth, height, type] of layout.roof_equipment ?? []) {
      const support = low + .044;
      addBox(group, soffit, x, support + .12, z, width + .22, .25, depth + .22).name = 'Malone · rooftop equipment curb';
      const finish = type === 'daylight' ? reflective : foil;
      const name = type === 'daylight' ? 'Malone · raised roof light' : 'Malone · rooftop mechanical unit';
      addBox(group, finish, x, support + .24 + height / 2, z, width, height, depth).name = name;
      addBox(group, frame, x, support + .23 + height, z, width + .13, .09, .057).name = name + ' · upper seam';
    }
    const court=layout.north_court;
    if (court) {
      const z=court.face_z_m, from=court.bays_x_m[0], to=court.bays_x_m.at(-1);
      const y=terrain.heightAt(court.door_x_m,z-3)-base+.16;
      const ceiling=y+3.07;
      addBox(group,soffit,(to+from)/2,ceiling,z-1.47,to-from,.34,3.05).name='Lion’s Den · actual courtyard soffit';
      addBox(group,trim,(to+from)/2,ceiling+.22,z-2.93,to-from,.32,.28).name='Lion’s Den · arcade fascia';
      for(const x of court.bays_x_m) {
        addBox(group,plaster,x,y+1.43,z-2.82,.57,2.86,.63).name='Lion’s Den · plaster arcade pier';
        addBox(group,trim,x,ceiling+2.47,z-.15,.34,4.82,.22).name='Lion’s Den · upper pilaster';
      }
      for(let i=1;i<court.bays_x_m.length;i++){
        const a=court.bays_x_m[i-1], b=court.bays_x_m[i], x=(a+b)/2;
        const width=b-a;
        mullionedGlass(group,'Lion’s Den · observed upper window',x,y+5.09,z-.11,width*.78,2.38,4,4);
        mullionedGlass(group,'Lion’s Den · upper clerestory',x,y+8.47,z-.11,width*.74,1.64,3,2);
        if(i>=2) mullionedGlass(group,'Lion’s Den · courtyard glazed bay',x,y+1.17,z-.12,width*.52,2.25,3,2);
      }
      for (const dx of [-.16,.16]) addBox(group,metal,court.door_x_m+dx,y+1.08,z-.27,.037,.34,.046).name='Lion’s Den · courtyard door handle';
      if (typeof document !== 'undefined') {
        const sign=signLettering('lion’s den',1.38,.26,{color:'#393733'});
        sign.position.set(court.door_x_m,y+2.56,z-.27);
        sign.rotation.y=Math.PI;
        group.add(sign);
      }
    }

    // The Palm Walk glazing remains distinct from the dedicated dining patio.
    // The 2026 interior photos confirm the window pattern but do not locate the door or rooflight dimensions.
    for (const [leftX, rightX, faceZ, bays, roofLevel] of [
      [-151.45, -136.0, -141.23, 3, 47.78],
      [-134.5, -116.0, -124.20, 5, 48.19],
      [-115.5, -87.0, -119.97, 6, layout.low_roof_elevation_m],
    ].map(([a, b, z, ...rest]) => [a + sx, b + sx, z + sz, ...rest])) {
      const facade = new THREE.Group();
      facade.position.set((leftX + rightX) / 2, 0, faceZ);
      facade.rotation.y = Math.PI;
      group.add(facade);
      const span = rightX - leftX;
      const eave = local(roofLevel);
      addBox(facade, trim, 0, eave - .10, -.13, span + .19, .17, .31).name = 'Malone · Palm Walk eave';
      for (let k = 0; k < bays; k++) {
        const x = span * ((k + .5) / bays - .5);
        const ground = terrain.heightAt(facade.position.x - x, faceZ) - base;
        const height = Math.min(1.83, eave - ground - 1.19);
        addBox(facade, plaster, x - span / bays / 2, (ground + eave) / 2, -.082, .235, eave - ground, .23);
        if (height > .35) mullionedGlass(facade, 'Malone · Palm Walk glazed bay', x, ground + .79 + height / 2,
          -.065, Math.min(3.35, span / bays - .75), height, 3, 2);
      }
    }
    if (layout.lair_patio) {
      const face = new THREE.Group();
      face.name = 'Malone · west-facing Lair patio return';
      const {wall_x_m:wallX,door_z_m:doorZ,threshold_lift_m:lift,threshold_depth_m:depth}=layout.lair_patio.terrace_return;
      const centerZ = -132.59 + sz;
      const eave = local(48.19);
      face.position.set(wallX, 0, centerZ);
      face.rotation.y = Math.PI / 2;
      group.add(face);
      addBox(face, trim, 0, eave - .10, -.13, 16.1, .16, .33).name = 'Lair patio return · shallow concrete eave';
      for (const [z, width, columns] of [[-138.25 + sz, 3.23, 3], [-129.25 + sz, 4.14, 4]]) {
        const x = centerZ - z, y = terrain.heightAt(wallX, z) - base;
        mullionedGlass(face, 'Lair patio return · aluminum-framed window', x, y + 1.65, -.079, width, 1.55, columns, 2);
        addBox(face, trim, x, y + .85, -.166, width + .19, .077, .24).name = 'Lair patio return · glazing sill';
      }
      const doorX = centerZ - doorZ;
      const sill = terrain.heightAt(wallX, doorZ) - base + lift;
      mullionedGlass(face, 'Lair patio return · terrace glazing and doors', doorX, sill + 1.19, -.10, 2.29, 2.34, 3, 2);
      addBox(face, trim, doorX, sill - .07, -depth/2, 2.46, .14, depth).name = 'Lair patio return · door threshold';
      for (const x of [-.29, .28]) {
        addBox(face, metal, doorX + x, sill + 1.0, -.246, .039, .273, .053).name = 'Lair patio return · door pull';
      }
    }
    for (const z of [-152.3, -149.4, -146.5, -143.5]) {
      addBox(group, glass, -159.0 + sx, roof * 0.62, z + sz, 0.087, roof * 0.69, 1.04);
    }
    color = 0xe2d8c7;
  } else if (layout.kind === 'foley') {
    const left = layout.hall_face_x_m;
    const well = layout.roof_well;
    const upperBase = well ? local(well.floor_elevation_m) : roof - 0.28;
    const wellRing = well ? [rectangle(well.bbox_xz_m)] : [];
    const northArcade = layout.north_arcade;
    const wall = northArcade?.edge_and_wall_z_m[1] ?? north;
    const [eastWall,southWall] = layout.open_arcade_shell_edges_xz_m ?? [east,south];
    const mainBounds = [left, wall, eastWall, southWall];
    solids.push(section(mainBounds, floor, upperBase),
      extrudeFootprint(rectangle(mainBounds), wellRing, roof - 0.28 - upperBase)
        .translate(0, upperBase, 0));
    const capRing = northArcade ? rectangle([left - .37, northArcade.edge_and_wall_z_m[0] + 1.02, eastWall+.37, southWall+.36]) : outline;
    solids.push(extrudeFootprint(capRing, [...holes, ...wellRing], 0.28).translate(0, roof - 0.28, 0));
    if (northArcade) {
      foleyNorthArcade(group, northArcade, roof, terrain, base);
    }
    for (const unit of layout.roof_equipment ?? []) {
      const [x, z] = unit.xz_m, [w, d] = unit.size_m, cap = local(unit.top_elevation_m);
      addBox(group, frame, x, (roof + cap) / 2, z, w, cap - roof, d).name = 'Foley roof equipment enclosure';
      top = Math.max(top, cap);
    }
    if (layout.perimeter_arcades) group.add(buildFoleyExterior(terrain,base,roof,layout.perimeter_arcades));
    color = northArcade ? 0xe3e2d9 : 0xd9d2c3;
  } else if (layout.kind === 'engineering-hall') {
    const low = local(layout.lower_roof_elevation_m), eave = local(layout.eave_elevation_m);
    const [a, b, c, d] = layout.main_bounds_xz_m;
    solids.push(shell(low), section(layout.main_bounds_xz_m, low, eave));
    const ridgedMetal = standard(feature.id === 'way/420829708' ? 0xc2bbaa : 0xc5c7c1, 0.76, THREE.DoubleSide);
    const joints = standard(0xaaa9a0, 0.84);
    const profile = new THREE.Shape().moveTo(a - 0.15, eave).lineTo((a + c) / 2, roof)
      .lineTo(c + 0.15, eave).closePath();
    const shellRoof = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: d - b + 0.29, bevelEnabled: false }), ridgedMetal);
    shellRoof.position.z = b - 0.15;
    shellRoof.name = feature.name + ' · shallow gabled sheet-metal roof';
    shellRoof.castShadow = shellRoof.receiveShadow = true;
    group.add(shellRoof);
    for (let x = a + 0.3; x < c - 0.22; x += 0.38) {
      const fraction = 1 - 2 * Math.abs(x - (a + c) / 2) / (c - a);
      addBox(group, joints, x, THREE.MathUtils.lerp(eave, roof, fraction) + 0.027,
        (b + d) / 2, 0.033, 0.056, d - b + 0.21);
    }
    if (layout.frontages) finishEastHall(group,terrain,base,layout);
    if (layout.lot_f_wall && layout.vented_shop) {
      for (let z=b+.15;z<d-.15;z+=.53) {
        const x=THREE.MathUtils.lerp(44.786,45.008,(z-b)/(d-b));
        if (Math.abs(z-layout.lot_f_wall.service_z_m)<layout.lot_f_wall.service_width_m*.55) continue;
        const grade=terrain.heightAt(x+.18,z)-base;
        addBox(group,joints,x+.057,(eave+grade)/2,z,.092,Math.max(.10,eave-grade-.09),.034);
      }
      designCenterServiceSide(group,layout,terrain,base,low,ridgedMetal,joints);
    }
    color = 0xcecdc4;
  } else if (layout.kind === 'bird-nest') {
    const eave = local(layout.eave_elevation_m);
    solids.push(shell(eave));
    const roofMaterial = birdNestRoofMaterial();
    const pane = standard(0x435e65, 0.42, THREE.DoubleSide);
    pane.userData.windowLight = true;
    const wood = standard(0x7a5d4c, 0.85);
    const masonry = standard(0x945f4c, .94);
    const mortar = standard(0xa98474, .96);
    const threshold = standard(0xb8ab98, .92);
    const center = [-78.1, -396.6];
    const positions = [], roofUV = [], skylight = [];
    const outer = outline.slice(0, -1).map(([x, z]) => [x + (x - center[0]) * 0.083, eave, z + (z - center[1]) * 0.083]);
    const cap = outer.map(([x, , z]) => [center[0] + (x - center[0]) * 0.22, roof, center[1] + (z - center[1]) * 0.22]);
    const support = (a, b, w, paint) => {
      const start = new THREE.Vector3(...a), delta = new THREE.Vector3(...b).sub(start);
      const mesh = addBox(group, paint, ...(start.addScaledVector(delta, 0.5).toArray()), w, w, delta.length());
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), delta.normalize());
    };
    for (const [i, a] of outer.entries()) {
      const next = (i + 1) % outer.length;
      const b = outer[next], c = cap[i], d = cap[next];
      const [ax, az] = outline[i], [bx, bz] = outline[next];
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
      const nx = -dz / length, nz = dx / length;
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
      const slope = Math.hypot(c[0]-a[0], c[1]-a[1], c[2]-a[2]) / 1.46;
      const run = Math.hypot(b[0]-a[0],b[2]-a[2]) / 1.30;
      roofUV.push(0,0, run*.39,slope, run,0, run,0, run*.39,slope, run*.61,slope);
      support(a, b, 0.23, wood);
      support(a, c, 0.086, frame);
      const floor = terrain.heightAt((ax + bx) / 2, (az + bz) / 2) - base + 0.24;
      const yaw = -Math.atan2(dz, dx);
      const height = eave - floor - 0.42;
      const publicSide = i === 1 || i === 3;
      if (publicSide) {
        const at = (t, outward) => [ax + dx * t + nx * outward, az + dz * t + nz * outward];
        const brickWidth = 1.02;
        for (const t of [brickWidth/(2*length), 1-brickWidth/(2*length)]) {
          const [x,z] = at(t,.122);
          addBox(group, masonry, x, floor+height*.53, z, brickWidth, height + .2, .162).rotation.y = yaw;
          const [j,k] = at(t,.207);
          for (let course = .09; course < height; course += .083) {
            addBox(group,mortar,j,floor+course,k,brickWidth,.008,.012).rotation.y = yaw;
          }
        }
        const panelSpan = (length-2*brickWidth)/4;
        const casing = at(.5,.122);
        addBox(group,wood,casing[0],floor+.115,casing[1],4*panelSpan,.16,.153).rotation.y = yaw;
        addBox(group,threshold,casing[0],floor+.023,casing[1],4*panelSpan,.075,.32).rotation.y = yaw;
        for (let j = 0; j < 4; j++) {
          const t = (brickWidth + (j+.5)*panelSpan)/length;
          const [x,z] = at(t,.158);
          const door = addBox(group,pane,x,floor+height*.48,z,panelSpan-.095,height-.21,.09);
          door.rotation.y = yaw;
          door.name = 'Mbongi Spot · glazed exterior bay';
          const [mx,mz] = at(t-panelSpan/(2*length),.206);
          addBox(group,wood,mx,floor+height*.51,mz,.092,height,.15).rotation.y = yaw;
          addBox(group,wood,x,floor+height*.78,z,panelSpan,.073,.136).rotation.y = yaw;
        }
        continue;
      }
      const count = Math.max(2, Math.ceil(length / 1.7));
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        const x = ax + dx * t + nx * 0.09, z = az + dz * t + nz * 0.09;
        addBox(group, wood, x, floor + height * 0.53, z, length / count * 0.96, height + 0.19, 0.13).rotation.y = yaw;
        addBox(group, pane, x + nx * 0.09, floor + height * 0.54, z + nz * 0.09,
          length / count * 0.84, height - 0.062, 0.063).rotation.y = yaw;
      }
      if (i === 6) {
        const lerp = (a, b, t) => a.map((n, i) => THREE.MathUtils.lerp(n, b[i], t));
        const plane = (u, v) => {
          const pt = lerp(lerp(a, b, u), lerp(c, d, u), v);
          pt[1] += 0.05;
          return pt;
        };
        skylight.push(...plane(0.13, 0.08), ...plane(0.87, 0.08), ...plane(0.13, 0.46),
          ...plane(0.13, 0.46), ...plane(0.87, 0.08), ...plane(0.87, 0.46));
        for (const u of [0.13, 0.25, 0.38, 0.50, 0.62, 0.75, 0.87]) {
          support(plane(u, 0.08), plane(u, 0.46), 0.055, frame);
        }
      }
    }
    const plaza = outline.map(([x, z]) => [center[0] + (x - center[0]) * 1.21, center[1] + (z - center[1]) * 1.21]);
    const deck = new THREE.Mesh(extrudeFootprint(plaza, [], 0.16).translate(0, 0.035, 0), plaster);
    deck.name = 'Bird Nest · paved perimeter';
    deck.receiveShadow = true;
    group.add(deck);
    for (const [name, values, finish] of [['Bird Nest · faceted charcoal roof', positions, roofMaterial],
      ['Bird Nest · pitched glazing', skylight, pane]]) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
      if (values === positions) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(roofUV, 2));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, finish);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    top = local(layout.highest_elevation_m);
    addBox(group, plaster, center[0], roof - 0.054, center[1], 2.48, 0.21, 2.65);
    addBox(group, roofMaterial, center[0] - 0.51, (top + roof) / 2, center[1], 0.86, top - roof, 1.75);
    addBox(group, trim, center[0] + 0.54, (top + roof) / 2 - 0.07, center[1], 0.85, top - roof - 0.14, 1.30);
    color = 0x8d6757;
  } else if (layout.kind === 'fitzpatrick') {
    const [inner, screen] = layout.gallery_x_m;
    const [passageNorth, passageSouth] = layout.entry_passage_z_m;
    const openingTop = roof * .248;
    const slitNorth = south - 3.60, slitSouth = south - 1.15;
    // Vertical slices keep the solid roofs and passage separate during collision.
    // Stacking flush solids would leave opposing cap normals inside the core.
    solids.push(section([west,north,inner+.10,passageNorth],floor,roof),
      section([west,passageNorth,inner+.10,passageSouth],openingTop,roof),
      section([west,passageSouth,inner+.10,slitNorth],floor,roof),
      section([west+1.71,slitNorth,inner+.10,slitSouth],floor,roof),
      section([west,slitNorth,west+1.71,slitSouth],roof*.695,roof),
      section([west,slitSouth,inner+.10,south],floor,roof),
      section([inner+.10,north,screen,south],roof-.32,roof));
    dressFitzpatrickCore(group, { west, north, south, roof, inner, openingTop, passageNorth, passageSouth, slitNorth, slitSouth });
    dressFitzpatrickGallery(group, { north, south, roof, inner, screen, terrain, base });
    const run = south - north;
    const deck = standard(0xa9a69d, 0.61);
    const lining = standard(0xf6f1e4, 0.65);
    const mullion = standard(0x444b51, 0.48);
    const warm = standard(0xa58259, 0.84);
    const yellow = standard(0xefbd38, 0.62);
    const clear = new THREE.MeshPhysicalMaterial({
      color: 0xb7d7e0, side: THREE.DoubleSide, roughness: 0.19, opacity: 0.21, transparent: true, depthWrite: false,
    });
    for (const height of [0.16, roof * 0.245, roof * 0.491, roof * 0.738]) {
      const span = screen - inner;
      const limits = height > .2 ? [[north,north+1.99],[north+9.07,south]] : [[north,passageNorth],[passageSouth,south]];
      for (const [start,end] of limits) {
        const slab = addBox(group, deck, (inner + screen) / 2, height, (start + end) / 2, span + .12, .24, end - start);
        slab.name = 'Fitzpatrick · open gallery slab';
        slab.userData.walkSurface = true;
        slab.userData.walkSolid = true;
        addBox(group, lining, (inner + screen) / 2, height - .16, (start + end) / 2, span - .12, .08, end - start - .04);
      }
      const guardStart = Math.abs(height-roof*.245) < .003 ? north+2.09 : north+.31;
      addBox(group, mullion, screen - 0.39, height + 0.97, (guardStart + south-.32) / 2, 0.045, 0.055, south-.32-guardStart);
      const glazing = addBox(group, clear, screen - 0.39, height + 0.55, (guardStart + south-.32) / 2, 0.025, 0.80, south-.32-guardStart);
      glazing.name = 'Fitzpatrick · transparent balustrade';
      if (height > .2) glazing.userData.walkBlocker = true;
      for (let z = guardStart + .7; z < south - 1; z += 2.15) {
        addBox(group, mullion, screen - 0.403, height + 0.49, z, 0.034, 0.92, 0.045);
      }
      for (const z of [-23.7, -9.8, -0.7]) {
        addBox(group, warm, inner + 1.41, height + 0.41, z, 0.68, 0.073, 1.64);
        for (const offset of [-0.62, 0.62]) {
          addBox(group, mullion, inner + 1.42, height + 0.245, z + offset, 0.41, 0.35, 0.058);
        }
        addBox(group, yellow, screen - 1.62, height + 0.4, z + 1.48, 0.54, 0.08, 0.46);
        addBox(group, yellow, screen - 1.85, height + 0.66, z + 1.48, 0.07, 0.45, 0.47);
      }
    }
    for (let z = north + 0.8; z < south; z += 5.80) {
      addBox(group, deck, screen - 0.67, roof * 0.46, z, 0.27, roof * 0.92, 0.29);
      for (const floorFraction of [0.10, 0.34, 0.59, 0.84]) {
        if (floorFraction < .2 && z + 3.6 > passageNorth && z + .2 < passageSouth) continue;
        const y = floorFraction * roof;
        addBox(group, mullion, inner + 0.11, y, z + 1.9, 0.16, roof * 0.22, 3.35);
        addBox(group, glass, inner + 0.222, y, z + 1.9, 0.07, roof * 0.191, 3.17);
        for (const offset of [-1.05, 0, 1.05]) {
          addBox(group, mullion, inner + 0.283, y, z + 1.9 + offset, 0.045, roof * 0.193, 0.048);
        }
      }
    }
    group.add(buildFitzpatrickScreen(screen + .015, north, south, roof, layout.screen));
    const opening = layout.screen.break_z_m;
    const soffit = standard(0x928c7e, .86);
    addBox(group, soffit, (inner + screen) / 2, roof * layout.screen.lower_fraction - .09,
      (north + opening) / 2, screen - inner, .12, opening - north).name = 'Fitzpatrick · shaded entry soffit';
    const entry = (inner + screen) / 2;
    for (const x of [entry - 1.03, entry + .82]) {
      for (let z = opening - .80; z > opening - 6.7; z -= 1.38) {
        addBox(group, mullion, x, roof * layout.screen.lower_fraction - .24, z, .075, .19, .075).name = 'Fitzpatrick · undercroft downlight';
      }
    }
    top = roof + layout.screen.extension_m;
    color = 0xe5e6e0;
  } else {
    solids.push(shell(roof));
    const cinemaMetal = standard(0xb5c0c5, 0.52);
    const metalJoint = standard(0x96a3a9, .56);
    for (const [x, z] of [[west + 1.1, north + 2.2], [east - 1.2, south - 2.5]]) {
      addBox(group, trim, x, roof + 0.12, z, 1.12, 0.23, 3.52);
      addBox(group, standard(0x8e9470), x, roof + 0.259, z, 0.92, 0.10, 3.16);
    }
    const entrance = west+3.0;
    const grade = terrain.heightAt(entrance,north-.39)-base;
    const head = 2.64;
    const surround = standard(0x7e898f,.56);
    const light = standard(0xc4c9ca,.45);
    light.emissive.setHex(0xe6e9f6);
    light.userData.nightGlow = 'evening';
    addBox(group,surround,entrance,grade+head*.5,north-.064,3.42,head+.23,.218).name = 'Broccoli Theater · north entry casing';
    addBox(group,glass,entrance,grade+head*.5,north-.211,3.13,head-.12,.082);
    for (const lateral of [-1.55,-.73,0,.73,1.55]) {
      addBox(group,surround,entrance+lateral,grade+head*.5,north-.269,.053,head-.09,.041);
    }
    for (const side of [-1,1]) addBox(group,cinemaMetal,entrance+side*.14,grade+1.04,north-.31,.036,.36,.048);
    addBox(group,cinemaMetal,entrance,grade+head+.17,north-.67,4.28,.22,1.45).name = 'Broccoli Theater · entry canopy in matte silver';
    for(let i=0;i<5;i++) addBox(group,light,entrance+(i-2)*.72,grade+head+.055,north-.76,.11,.025,.11);
    if (typeof document !== 'undefined') {
      const lettering = signLettering('BROCCOLI THEATER',3.96,.355,{color:'#61696f'});
      lettering.name = 'Broccoli Theater · north fascia lettering';
      lettering.position.set(entrance,grade+head+.45,north-.089);
      lettering.rotation.y = Math.PI;
      group.add(lettering);
    }
    const terraceGlass = new THREE.MeshPhysicalMaterial({ color:0xbcdae4,roughness:.23,opacity:.28,
      transparent:true,depthWrite:false,side:THREE.DoubleSide });
    for (const [x,z,w,d] of [[west+.16,(north+south)/2,.032,south-north-.31],
      [east-.16,(north+south)/2,.032,south-north-.31],[(west+east)/2,north+.17,east-west-.30,.032],
      [(west+east)/2,south-.17,east-west-.30,.032]]) {
      addBox(group,terraceGlass,x,roof+.56,z,w,1.07,d).name = 'Broccoli Theater · planted terrace glass guard';
      addBox(group,surround,x,roof+1.10,z,w+.011,.042,d+.011);
    }
    for (const [a, b] of outline.slice(1).map((end, i) => [outline[i], end])) {
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      const panels = Math.max(1, Math.round(length / 1.16));
      for (let i = 0; i < panels; i++) {
        const t = (i + 0.5) / panels;
        const yaw = -Math.atan2(dz, dx);
        addBox(group, cinemaMetal, a[0] + t * dx, roof * 0.58, a[1] + t * dz,
          length / panels - 0.029, roof * 0.78, 0.081).rotation.y = yaw;
        if (i > 0) {
          for (const side of [-1, 1]) {
            addBox(group, metalJoint, a[0] + dx * i / panels - side * dz / length * .046,
              roof * .51, a[1] + dz * i / panels + side * dx / length * .046,
              .015, roof * .96, .021).rotation.y = yaw;
          }
        }
      }
    }
    color = 0xb5bec1;
  }

  return { geometry: mergeBuildingSolids(solids), group, top, color };
}
