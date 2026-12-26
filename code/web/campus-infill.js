import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b6a';
import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { signLettering } from './campus-sign-lettering.js';
import { finishFacilitiesBuilding, finishPereiraAnnex } from './campus-facilities.js?v=b6a';
import { buildHiltonPassage } from './hilton-passage.js?v=b6a';
import { buildJesuitInfill } from './jesuit-community.js?v=b6a';
import { finishSouthHallFrontage } from './campus-eastern-aisle.js?v=b6a';

const cube = new THREE.BoxGeometry(1, 1, 1);
const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.91 });
const plaster = paint(0xddd3c1);
const glass = paint(0x35454b);
glass.userData.windowLight = true;
const sash = paint(0x55554d);
const concrete = paint(0xbab4a6);
const rollup = paint(0x918f81);
const lawn = new THREE.MeshStandardMaterial({ color: 0x6c804f, roughness: 1, side: THREE.DoubleSide });
const hedge = paint(0x435834);
const asphalt = groundMaterial('asphalt', 0x878075);
const brickRed = new THREE.MeshStandardMaterial({ color: 0xad5146, roughness: 1, side: THREE.DoubleSide });
const stripes = new THREE.MeshStandardMaterial({ color: 0xe8e4d6, roughness: 1, side: THREE.DoubleSide });

function box(group, name, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.castShadow = height > 0.16;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function polygonMesh(group, points, material, name) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function hipRoof(group, record, roof, elevation, lowered) {
  const [x0, z0, x1, z1] = record.bounds_xz_m;
  const middle = (x0 + x1) / 2;
  const eave = elevation(record.eave_m ?? lowered.eaves_m);
  const apex = elevation(record.ridge_m ?? lowered.peak_m);
  const [first, last] = record.ridge_z_range_m;
  const a = [x0, eave, z0], b = [x1, eave, z0], c = [x1, eave, z1], d = [x0, eave, z1];
  const e = [middle, apex, first], f = [middle, apex, last];
  polygonMesh(group, [a, e, b, b, e, f, b, f, c, c, f, d, d, f, e, d, e, a], roof, 'Daum Hall · tiled roof planes');
  return apex;
}

function fitDaum(group, profile, elevation, roof, ground, north) {
  for (const part of profile.hips) hipRoof(group, part, roof, elevation, profile);
  const eaves = elevation(profile.eaves_m);
  for (const [x, start, end] of [[47.77, -184.5, -139.75]]) {
    for (let z = start + 1.15; z < end - 0.4; z += 2.95) {
      if (z < -152.7 && z > -159.0) continue;
      const center = eaves - 1.22;
      box(group, 'Daum Hall · dark divided window', glass, x + 0.04, center, z, 0.12, 1.19, 1.43);
      box(group, 'Daum Hall · window sash', sash, x + 0.109, center, z, 0.022, 1.19, 0.045);
      box(group, 'Daum Hall · horizontal mullion', sash, x + 0.109, center + 0.105, z, 0.025, 0.04, 1.43);
      const sill = ground(x, z) + 0.95;
      if (sill + 0.94 < center - 0.54) {
        const lower = z < -161.7 ? 50.46 : x;
        box(group, 'Daum Hall · lower pane', glass, lower + 0.035, sill + 0.43, z, 0.11, 0.86, 1.26);
        box(group, 'Daum Hall · lower sash', sash, lower + 0.10, sill + 0.43, z, 0.025, 0.86, 0.045);
      }
    }
    box(group, 'Daum Hall · cream eave', plaster, x + 0.04, eaves - 0.095, (start + end) / 2,
      0.29, 0.19, end - start + 0.45);
  }
  const entry = elevation(45.39);
  const [front, top] = [49.86, eaves - 0.08];
  box(group, 'Daum Hall · open loggia roof', plaster, front, top, -155.9, 4.0, 0.19, 6.4);
  box(group, 'Daum Hall · loggia sill', plaster, front, entry, -155.9, 4.0, 0.19, 6.3);
  box(group, 'Daum Hall · loggia low wall', plaster, front + 1.91, entry + 0.49, -155.9, 0.19, 0.91, 6.3);
  for (const z of [-158.85, -155.88, -152.95]) {
    box(group, 'Daum Hall · covered exterior landing pier', plaster, front + 1.78, (entry + top) / 2, z,
      0.38, top - entry, 0.41);
  }
  if (north) fitDaumNorth(group, north, elevation, ground, eaves);
  return Math.max(elevation(profile.peak_m), top);
}

function fitDaumNorth(group, spec, elevation, ground, eaves) {
  const { wall_z_m:z, upper_window_x_m:upper, lower_window_x_m:lower } = spec;
  for (const [positions,high] of [[upper,true],[lower,false]]) {
    for (const x of positions) {
      const y = high ? eaves - 1.23 : ground(x,z) + 1.51;
      box(group, 'Daum north · divided window', glass, x,y,z-.06,1.38,1.26,.1);
      for (const dx of [-.69,0,.69]) box(group,'Daum north · window mullion',sash,x+dx,y,z-.121,.045,1.28,.049);
      box(group,'Daum north · window crossbar',sash,x,y+.08,z-.123,1.42,.046,.043);
      box(group,'Daum north · pale sill',plaster,x,y-.65,z-.14,1.53,.083,.27);
    }
  }
  const [west,east]=spec.canopy_x_m;
  const front=z-spec.projection_m;
  const landing=elevation(spec.landing_elevation_m), height=landing+2.36;
  box(group,'Daum north · low projecting canopy',plaster,(west+east)/2,height,(z+front)/2,east-west,.25,z-front+.12);
  box(group,'Daum north · concrete landing',concrete,(west+east)/2,landing-.095,(z+front)/2,east-west,.19,z-front+.18);
  const wallEnd = east - 1.76;
  box(group, 'Daum north · low plaster arcade wall', plaster,
    (west + wallEnd) / 2, landing + .43, front + .16, wallEnd - west, .86, .24);
  for (let x = west + .22; x < east - 1.1; x += 1.64) {
    box(group, 'Daum north · window-like arcade opening pier', plaster,
      x, (height + landing + .86) / 2, front + .15, .24, height - landing - .86, .24);
  }
  const door = east - .80;
  box(group, 'Daum north · recessed glazed entrance door', glass, door, landing + 1.05, z - .077, 1.15, 2.10, .095);
  for (const side of [-1, 1]) {
    box(group, 'Daum north · painted door jamb', sash, door + side * .59, landing + 1.06, z - .147, .066, 2.12, .071);
  }
  for (const y of [landing + .095, landing + 1.77, landing + 2.13]) {
    box(group, 'Daum north · door cross rail', sash, door, y, z - .15, 1.21, .045, .061);
  }
  box(group, 'Daum north · door pull', sash, door + .38, landing + 1.04, z - .192, .034, .21, .053);
  const threshold = box(group, 'Daum north · concrete entrance threshold', concrete,
    door, landing - .03, z - .26, 1.40, .060, .54);
  threshold.userData.walkSurface = true;
  for (const x of [36.37, 44.96, 47.66]) {
    const y = ground(x, z - .12);
    box(group, 'Daum north · pale vertical downpipe', plaster, x, (y + height) / 2,
      z - .14, .077, height - y, .086);
  }
  box(group, 'Daum north · gutter over lower windows', plaster,
    (east + 49.9) / 2, height, z - .17, 49.9 - east, .115, .24);
}

function slopedRoof(group, footprint, top, slope, roof) {
  const open = footprint.slice(0, -1);
  const middle = open.reduce((sum, [x]) => sum + x, 0) / open.length;
  const points = open.map(([x, z]) => new THREE.Vector2(x, -z));
  const y = (x) => top + (x - middle) * slope;
  const position = (i) => [open[i][0], y(open[i][0]), open[i][1]];
  const triangles = THREE.ShapeUtils.triangulateShape(points, []).map(([a, b, c]) => [position(a), position(b), position(c)]);
  const fascia = [];
  for (let a = 0; a < open.length; a++) {
    const b = (a + 1) % open.length;
    const one = position(a), two = position(b);
    fascia.push(one, [one[0], top - 0.65, one[2]], two,
      two, [one[0], top - 0.65, one[2]], [two[0], top - 0.65, two[2]]);
  }
  polygonMesh(group, [...triangles.flat(), ...fascia], roof, 'Baseball Lion Cage · sloping blue roof');
  return Math.max(...open.map(([x]) => y(x)));
}

function fitCageFrontage(group, ring, wallHeight, ground) {
  const accent = paint(0x3275a1);
  const translucent = new THREE.MeshStandardMaterial({ color: 0x859995, roughness: .58 });
  const trim = paint(0xbfc2b7);
  const [, ne, nw] = ring;
  const dx = ne[0] - nw[0], dz = ne[1] - nw[1];
  const angle = -Math.atan2(dz,dx);
  const span = Math.hypot(dx,dz);
  const x = (nw[0]+ne[0])/2, z = (nw[1]+ne[1])/2;
  const fasciaHeight = wallHeight - .73;
  box(group, 'Lions Cage · blue field-facing sign fascia', accent, x,fasciaHeight,z-.12,span-.38,1.53,.39)
    .rotation.y = angle;
  if (typeof document !== 'undefined') {
    const mark = signLettering(['CRESENCIO AND NARCISA CRUZ','LIONS CAGE'],9.2,1.20,{ color:'#f3f2e6' });
    mark.name = 'Lions Cage · north name and donor lettering';
    mark.position.set(x-5.8,fasciaHeight,z-.46);
    mark.rotation.y = angle + Math.PI;
    group.add(mark);
  }
  const [se, , , sw] = ring;
  for (const [north,south,direction] of [[nw,sw,-1],[ne,se,1]]) {
    for (const t of [.16,.37,.58,.79]) {
      const cz = THREE.MathUtils.lerp(north[1],south[1],t);
      const cx = THREE.MathUtils.lerp(north[0],south[0],t) + direction * .18;
      const grade = ground(cx,cz);
      box(group, 'Lions Cage · translucent roll-up panel', translucent,
        cx, grade+1.91, cz, .22,3.42,3.62);
      for (const y of [.72,1.41,2.10,2.79,3.41]) {
        box(group, 'Lions Cage · panel divider', trim, cx+direction*.13,grade+y,cz,.042,.07,3.64);
      }
    }
  }
}

function workshopRoof(group, profile, roof, elevation) {
  if (profile.equipment_xz_m) {
    const [x, z, width, depth] = profile.equipment_xz_m;
    const top = elevation(profile.equipment_top_m);
    box(group, 'Facilities Management · inset rooftop equipment', roof, x, top - 0.77, z, width, 1.54, depth);
    return top;
  }
  const [x0, z0, x1, z1] = profile.bounds_xz_m;
  const middle = (z0 + z1) / 2;
  const top = elevation(profile.peak_m), low = elevation(profile.eaves_m);
  const a = [x0, low, z0], b = [x1, low, z0], c = [x1, low, z1], d = [x0, low, z1];
  const e = [x0, top, middle], f = [x1, top, middle];
  polygonMesh(group, [a, e, b, b, e, f, d, c, e, c, f, e, a, d, e, b, f, c],
    roof, 'Craft Shops · shallow pitched roof');
  return top;
}

// Leavey Gate. Local +Z faces down the hill, +X faces the inbound lanes.
// The two long elevations have different sills and different glass lines.
function finishLeaveyGate(group, ring, top, roof, detail) {
  const [a,b,c] = ring;
  const half = Math.hypot(b[0]-a[0],b[1]-a[1])/2;
  const end = Math.hypot(c[0]-b[0],c[1]-b[1])/2;
  const frame = new THREE.Group();
  frame.name = 'Leavey Gate · Public Safety';
  frame.position.set((a[0]+c[0])/2,0,(a[1]+c[1])/2);
  frame.rotation.y = -Math.atan2(b[1]-a[1],b[0]-a[0]);
  group.add(frame);
  const stone=paint(detail.stone), trim=paint(0xb9bdb9), gasket=paint(0x303e40);
  // Small high-frequency aggregate, mipmapped so the stone reads as grey
  // when looking downhill from University Hall.
  const grain=new Uint8Array(192*192*4);
  for(let i=0;i<grain.length;i+=4){
    const value=128+Math.floor(127*((Math.imul(i+17,1103515245) ^ Math.imul(i*i,12345))>>>0)/4294967296);
    grain[i]=grain[i+1]=grain[i+2]=value;
    grain[i+3]=255;
  }
  stone.map=new THREE.DataTexture(grain,192,192);
  stone.map.generateMipmaps=true;
  stone.map.minFilter=THREE.LinearMipmapLinearFilter;
  stone.map.needsUpdate=true;
  const pane=new THREE.MeshStandardMaterial({color:0x4f7377,roughness:.21,metalness:.14,
    transparent:true,opacity:.45,side:THREE.DoubleSide,depthWrite:false});
  const head=top-detail.fascia_m, front=end-detail.front_setback_m;
  const back=-end+.37, left=.79, right=1.27;
  // Describe each rectangular part by its extents in the booth frame.
  function part(label,mat,x1,x2,z1,z2,lo,hi) {
    return box(frame,'Leavey Gate · '+label,mat,(x1+x2)/2,(hi+lo)/2,(z1+z2)/2,x2-x1,hi-lo,z2-z1);
  }
  function label(text,w,h,x,y,z,angle,style){
    const face=signLettering(text,w,h,style);
    face.position.set(x,y,z);
    face.rotation.y=angle;
    face.renderOrder=3;
    frame.add(face);
  }
  part('front plinth',stone,-half,half,front,end,.06,left);
  part('reveal',sash,-.76,.76,end,end+.014,.27,.61);
  part('inset tablet',plaster,-.74,.74,end+.014,end+.027,.28,.59);
  label('LEAVEY GATE',1.32,.17,0,.44,end+.034,0,{serif:true});
  part('outbound sill',stone,-half,-half+.19,back,front,.06,left);
  part('rear sill',stone,-half,-.04,-end,back,.06,left);
  part('inbound counter',stone,half-.26,half,back,.31,.06,right);
  part('rear pier',stone,-.04,half,-end,back,.06,top+detail.pier_rise_m);
  part('service hatch',rollup,.29,1.04,-end-.09,-end,.32,1.23);
  part('condenser',trim,-.96,-.14,-end-.25,-end,.09,.65);
  const fan=new THREE.Mesh(new THREE.CylinderGeometry(.226,.226,.028,24),gasket);
  fan.rotation.x=Math.PI/2;
  fan.position.set(-.55,.37,-end-.26);
  frame.add(fan);
  for(let j=-3;j<=3;j++){
    const r=Math.sqrt(.214**2-(j*.055)**2);
    part('louvre',rollup,-.55-r,-.55+r,-end-.28,-end-.275,.365+j*.055,.375+j*.055);
  }
  // The window returns around the downhill corner to a recessed glazed door.
  const x=half-.058, jamb=.35;
  function windowBand(x1,z1,x2,z2,sill,posts) {
    const long=x1===x2;
    function run(name,mat,width,lo,hi) {
      const t=long?width/2:0, s=long?0:width/2;
      return part(name,mat,x1-t,x2+t,z1-s,z2+s,lo,hi);
    }
    run('glazing',pane,.022,sill,head).castShadow=false;
    run('sill rail',trim,.095,sill,sill+.055);
    run('head rail',gasket,.08,head-.05,head);
    for(const t of posts){
      const u=x1+(x2-x1)*t,v=z1+(z2-z1)*t;
      part('mullion',trim,u-.032,u+.032,v-.032,v+.032,sill,head);
    }
  }
  windowBand(-x,-end+.07,-x,front,left,[0,.51,1]);
  windowBand(-x,front,jamb,front,left,[1]);
  windowBand(-x,-end+.07,-.04,-end+.07,left,[1]);
  windowBand(x,back,x,.30,right,[0,1]);
  windowBand(jamb,.30,jamb,front,.08,[0]);
  windowBand(jamb,.30,x,.30,.08,[1]);
  part('door jamb',trim,x-.046,x+.046,.29,.36,.08,head);
  part('handle',trim,x-.13,x-.098,.42,.458,.98,1.32);
  for(const y of [.98,1.30])part('handle return',trim,x-.13,x-.098,.30,.458,y,y+.022);
  part('worktop',concrete,-.92,.13,-1.75,1.17,.85,.925);
  part('cabinet',sash,-.83,.04,-1.58,-.45,.08,.85);
  part('desk',rollup,.12,x,back,-.36,.91,1.01);
  part('soffit',trim,-half-.12,half+.22,back-.16,end+.06,head-.023,head);
  part('flat canopy',roof,-half-.15,half+.25,back-.18,end+.12,head,top);
  for(const side of [-1,1]){
    const u=side<0?-half-.15:half+.25;
    for(const v of [-.59,.84])part('fascia joint',rollup,u-.006,u+.006,v,v+.013,head,top);
  }
  const lettering={color:'#f8f7ed',luminous:true};
  label('Public Safety',.81,.14,x+.018,1.85,-.79,Math.PI/2,lettering);
  label(['Loyola Marymount','University','Public Safety'],.81,.245,-.44,1.87,front+.019,0,{...lettering,crest:true});
  return top+detail.pier_rise_m;
}

function finishGatehouse(group, ring, top, roof) {
  const [a,b,c,d] = ring;
  const span = (p,q) => Math.hypot(q[0]-p[0], q[1]-p[1]);
  const width = span(a,d), depth = span(a,b);
  const frame = new THREE.Group();
  frame.name = 'Loyola Boulevard · median booth';
  frame.position.set((a[0]+c[0])/2,0,(a[1]+c[1])/2);
  frame.rotation.y = Math.atan2(b[0]-a[0],b[1]-a[1]);
  const sill = 1.25, head = top-.32;
  for (const side of [-1,1]) {
    box(frame,'Gatehouse · side glass',glass,side*(width/2+.022),(sill+head)/2,0,
      .05,head-sill,depth-.1);
    box(frame,'Gatehouse · end glass',glass,0,(sill+head)/2,side*(depth/2+.022),
      width-.1,head-sill,.05);
    for (const at of [-1,0,1]) {
      box(frame,'Gatehouse · mullion',plaster,side*width/2,(sill+head)/2,at*(depth/2-.04),
        .13,head-sill+.06,.12);
    }
  }
  box(frame,'Gatehouse · sill',concrete,0,sill-.06,0,width+.15,.12,depth+.15);
  box(frame,'Gatehouse · canopy',roof,0,top-.15,0,width+.68,.30,depth+.67);
  group.add(frame);
}

// A hipped hall that rises from the middle of a lower roof, with a raised bay on one side
function upperRoof(group, { bounds_xz_m: [a, b, c, d], eaves_m, peak_m, hip_m: hip, bay }, y, from, roof) {
  const low = y(eaves_m), high = y(peak_m), m = (b + d) / 2, o = .25;
  box(group, 'Workshop · upper wall', concrete, (a + c) / 2, (from + low) / 2, m, c - a, low - from, d - b);
  if (bay) box(group, 'Workshop · raised bay', roof, (bay.bounds_xz_m[0] + bay.bounds_xz_m[2]) / 2, (from + y(bay.top_m)) / 2, (bay.bounds_xz_m[1] + bay.bounds_xz_m[3]) / 2,
    bay.bounds_xz_m[2] - bay.bounds_xz_m[0], y(bay.top_m) - from, bay.bounds_xz_m[3] - bay.bounds_xz_m[1]);
  const A = [a - o, low, b - o], B = [c + o, low, b - o], C = [c + o, low, d + o], E = [a - o, low, d + o], P = [a + hip, high, m], Q = [c - hip, high, m];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([A, P, Q, A, Q, B, B, Q, C, C, Q, P, C, P, E, E, P, A].flat(), 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, roof);
  mesh.name = 'Workshop · hipped roof';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

export function buildCampusInfill(feature, review, terrain, base, foundation, extrude) {
  if (review.jesuit) return buildJesuitInfill(feature, review, terrain, base, foundation, extrude);
  const group = new THREE.Group();
  group.name = 'Surveyed campus infill';
  const y = (elevation) => elevation - terrain.referenceElevation - base;
  const ground = (x, z) => terrain.heightAt(x, z) - base;
  const ring = feature.footprint_xz_m;
  const holes = feature.inner_rings_xz_m ?? [];
  const roof = new THREE.MeshStandardMaterial({ color: review.colors.roof, roughness: 0.88, side: THREE.DoubleSide });
  const median = review.roof_elevation_m ? y(review.roof_elevation_m) : feature.height_m;
  let top = Math.max(1.15, median);
  let wallHeight = top - 0.10;
  let walls;
  if (review.kind === 'leavey-gate') {
    wallHeight = .08;
    walls = extrude(ring,holes,wallHeight+foundation+.06).translate(0,-foundation-.06,0);
    // Retain the closed footprint for collisions. Windows and recessed
    // threshold alone do not define a navigable building interior.
    const solid = new THREE.Mesh(extrude(ring,holes,top+foundation+.2),concrete);
    solid.name = 'Leavey Gate · exterior envelope';
    solid.position.y = -foundation-.2;
    solid.userData.walkSolid = solid.userData.walkBlocker = true;
    solid.visible = false;
    group.add(solid);
    top = finishLeaveyGate(group,ring,top,roof,review.booth);
  } else if (review.kind === 'gatehouse') {
    wallHeight = top-.28;
    walls = extrude(ring, holes, wallHeight + foundation).translate(0, -foundation, 0);
    finishGatehouse(group,ring,top,roof);
  } else if (review.kind === 'daum') {
    wallHeight = y(review.roof_profile.eaves_m) - 0.085;
    top = fitDaum(group, review.roof_profile, y, roof, ground, review.north_front);
    walls = mergeBuildingSolids(review.wall_parts.map(({ ring_xz_m, top_elevation_m }) =>
      extrude(ring_xz_m, [], y(top_elevation_m) + foundation).translate(0, -foundation, 0)));
  } else if (review.kind === 'workshop' && review.roof_profile) {
    top = workshopRoof(group, review.roof_profile, roof, y);
    if (review.roof_profile.eaves_m) wallHeight = y(review.roof_profile.eaves_m) - 0.06;
  } else if (review.kind === 'shed') {
    wallHeight = top - 0.65;
    top = slopedRoof(group, ring, top, review.slope_m_per_m, roof);
    if (feature.id === 'way/420830771') fitCageFrontage(group, ring, wallHeight, ground);
    const [a, , , b] = ring;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const level of [1.54, 3.22]) {
      const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
      const band = box(group, 'Baseball Lion Cage · south wall band', concrete, x, ground(x, z) + level,
        z + 0.035, length, 0.14, 0.11);
      band.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
  } else if (review.kind === 'passage') {
    top = y(review.passage.crown_m);
    wallHeight = y(review.passage.spring_m);
    walls = buildHiltonPassage(group, review.passage, terrain, base, extrude);
  }
  if (review.kind === 'pereira-annex') finishPereiraAnnex(group, top, ground, review);
  if (review.upper_roof) upperRoof(group, review.upper_roof, y, wallHeight, roof);
  if (review.exterior_facades) finishFacilitiesBuilding(group, review.exterior_facades, ground, top);
  if (review.east_seam_front) finishSouthHallFrontage(group, review.east_seam_front, y, ground, top);
  if (!walls) {
    const cap = new THREE.Mesh(extrude(ring, holes, 0.11).translate(0, wallHeight, 0), roof);
    cap.name = `${review.name ?? 'Infill structure'} · roof finish`;
    cap.castShadow = cap.receiveShadow = true;
    group.add(cap);
    walls = extrude(ring, holes, wallHeight + foundation).translate(0, -foundation, 0);
  }
  return {
    geometry: walls,
    color: review.colors.wall, group, top: Math.max(top, wallHeight + 0.11),
  };
}

export function buildCageVerge(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Baseball Lion Cage · W 80th Street grass and hedge';
  group.add(tintRing(layout.lawn_xz_m, [], terrain, 0.085, lawn, 'Cage · sidewalk lawn'));
  const [[x0, z0], [x1, z1]] = layout.hedge_xz_m;
  for (let x = x0; x <= x1; x += 1.3) {
    const z = THREE.MathUtils.lerp(z0, z1, (x - x0) / (x1 - x0));
    const h = 1.27 + 0.08 * Math.cos(x * 1.7);
    box(group, 'Cage · clipped perimeter hedge', hedge, x, terrain.heightAt(x, z) + h / 2,
      z, 1.39, h, 1.03);
  }
  return group;
}

export function buildLotGDetails(terrain, layout, footprint) {
  const group = new THREE.Group();
  group.name = 'Lot G · Daum Hall parking aisle and fire curb';
  if (footprint) group.add(tintRing(footprint, [], terrain, 0.15, asphalt, 'Lot G · continuous asphalt'));
  const white = [], red = [], dividers = [];
  for (let z = layout.stall_begin_z_m; z <= layout.stall_end_z_m; z += layout.stall_spacing_m) {
    for (const line of [z, z + 0.22]) {
      drapedStrip(white, [layout.near_stalls_x_m, line], [layout.wheel_stops_x_m, line], 0.084, terrain, 0.185);
    }
    dividers.push([[layout.near_stalls_x_m, z + .11], [layout.wheel_stops_x_m, z + .11]]);
    const x = layout.wheel_stops_x_m - 0.22;
    box(group, 'Lot G · wheel stop', concrete, x, terrain.heightAt(x, z + 1.37) + 0.16, z + 1.37, 0.23, 0.14, 1.64);
  }
  const z = layout.stop_bar_z_m;
  drapedStrip(white, [layout.curb_x_m + 0.25, z], [layout.near_stalls_x_m - 0.12, z], 0.25, terrain, 0.258);
  for (let z = layout.curb_north_z_m; z < layout.curb_south_z_m; z += 2) {
    drapedStrip(red, [layout.curb_x_m, z], [layout.curb_x_m, Math.min(z + 2, layout.curb_south_z_m)], 0.21, terrain, 0.187);
  }
  const striping = polygonMesh(group, white, stripes, 'Lot G · white compact stalls and stop bar');
  indexParkingPaint(striping, 'way/1377087181', layout.source_ids, stallBands(dividers, 'row-1'), 'lot-g');
  polygonMesh(group, red, brickRed, 'Lot G · painted fire curb');
  const [rx, rz] = layout.retain_xz_m;
  const length = layout.retain_length_m;
  for (let z = rz; z < rz + length; z += 1.8) {
    const measured = Math.min(1.8, rz + length - z);
    box(group, 'Daum Hall · exterior stair retaining edge', concrete,
      rx, terrain.heightAt(rx, z) + 0.42, z + measured / 2, 0.15, 0.81, measured);
  }
  if (typeof document !== 'undefined') {
    const x = (layout.near_stalls_x_m + layout.curb_x_m) / 2;
    const name = signLettering(['STOP'], 2.1, 0.67, { color: '#e6e2d4' });
    const at = layout.stop_bar_z_m + 1.35;
    name.rotation.x = -Math.PI / 2;
    name.position.set(x, terrain.heightAt(x, at) + 0.266, at);
    name.name = 'Lot G · STOP pavement letters';
    group.add(name);
  }
  return group;
}
