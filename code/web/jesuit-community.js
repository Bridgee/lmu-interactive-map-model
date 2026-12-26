import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { signLettering } from './campus-sign-lettering.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=b6a';

const unit = new THREE.BoxGeometry(1, 1, 1);
const finish = (color, roughness = .91) => new THREE.MeshStandardMaterial({ color, roughness });
const stucco = finish(0xe8e4d8);
const cap = finish(0xd3cec0);
const frame = finish(0xc7c3ad, .67);
const glass = finish(0x455052, .49);
glass.userData.windowLight = true;
const amberGlass = finish(0x817352,.61);
amberGlass.userData.windowLight = 'evening';
const timber = finish(0x4b3933,.82);
const bronze = finish(0x84745a,.64);
const dark = finish(0x484239);
const roof = finish(0xb8b1a2);
const metal = finish(0x767b74, .72);

function box(group, name, material, [x, y, z], [w, h, d], yaw = 0) {
  const mesh = new THREE.Mesh(unit, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.rotation.y = yaw;
  mesh.castShadow = h > .17;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function frameAlong(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const width = Math.hypot(dx, dz);
  return {
    width, yaw: -Math.atan2(dz, dx),
    at: (t, y, out = 0) => [a[0] + dx * t - dz / width * out, y, a[1] + dz * t + dx / width * out],
  };
}

function parapet(group, ring, y, name) {
  for (let i = 1; i < ring.length; i++) {
    const edge = frameAlong(ring[i - 1], ring[i]);
    if (edge.width < .08) continue;
    box(group, name, stucco, edge.at(.5, y - .12), [edge.width + .12, .49, .22], edge.yaw);
    box(group, name + ' coping', cap, edge.at(.5, y + .147), [edge.width + .16, .045, .29], edge.yaw);
  }
}

function windowAt(group, edge, t, y, w, h, name) {
  box(group, name + ' surround', frame, edge.at(t, y, .053), [w + .16, h + .16, .13], edge.yaw);
  box(group, name + ' glass', glass, edge.at(t, y, .128), [w, h, .04], edge.yaw);
  box(group, name + ' sash', frame, edge.at(t, y - h * .24, .157), [w, .038, .037], edge.yaw);
  box(group, name + ' projecting sill', stucco, edge.at(t, y - h / 2 - .052, .156), [w + .24, .083, .28], edge.yaw);
}

function joinedWindow(group, edge, ratio, sill, width, height) {
  const center = sill + height / 2;
  box(group,'Ignatian Commons · grouped window surround',frame,
    edge.at(ratio,center,.085),[width+.14,height+.12,.19],edge.yaw);
  box(group,'Ignatian Commons · dark grouped glass',glass,
    edge.at(ratio,center,.188),[width,height,.037],edge.yaw);
  for(const offset of [-width/6,width/6]) {
    box(group,'Ignatian Commons · grouped sash mullion',frame,
      edge.at(ratio+offset/edge.width,center,.219),[.064,height,.079],edge.yaw);
  }
  box(group,'Ignatian Commons · grouped window low transom',frame,
    edge.at(ratio,sill+.51,.220),[width,.047,.081],edge.yaw);
  box(group,'Ignatian Commons · grouped window sill',stucco,
    edge.at(ratio,sill-.038,.185),[width+.18,.076,.24],edge.yaw);
}

function griddedVent(group,name,edge,ratio,height,width,rise,rows,columns) {
  box(group,name+' plaster border',cap,edge.at(ratio,height,.049),[width+.078,rise+.083,.103],edge.yaw);
  box(group,name+' shadowed cell recess',dark,edge.at(ratio,height,.108),[width,rise,.031],edge.yaw);
  for(let i=1;i<columns;i++) {
    box(group,name+' vertical divider',stucco,
      edge.at(ratio+(i/columns-.5)*width/edge.width,height,.136),[.035,rise,.092],edge.yaw);
  }
  for(let i=1;i<rows;i++) {
    box(group,name+' horizontal divider',stucco,
      edge.at(ratio,height+(i/rows-.5)*rise,.135),[width,.036,.093],edge.yaw);
  }
}

function commonsEntry(group, spec, elevation, ground, extrude) {
  const edge = frameAlong(...spec.front_face_xz_m);
  const [x, , z] = edge.at(spec.entry_fraction, 0, .09);
  const f = ground(x, z) + (spec.entry_details?.threshold_lift_m ?? 0);
  const entry = new THREE.Group();
  entry.name = 'Ignatian Commons · projecting arch tower';
  entry.position.set(x, f, z);
  entry.rotation.y = edge.yaw;
  group.add(entry);
  const opening = new THREE.Shape();
  opening.moveTo(-.86, .025).lineTo(.86, .025).lineTo(.86, 2.53);
  opening.absarc(0, 2.53, .86, 0, Math.PI, false);
  opening.closePath();
  const h = elevation(spec.entry_roof_elevation_m) - f;
  const perimeter = new THREE.Shape().moveTo(-1.43, 0).lineTo(1.43, 0)
    .lineTo(1.43, h).lineTo(-1.43, h).closePath();
  perimeter.holes.push(opening);
  const surround = new THREE.Mesh(new THREE.ExtrudeGeometry(perimeter, { depth: .52, bevelEnabled: false }), stucco);
  surround.name = 'Ignatian Commons · deep plaster arch';
  surround.castShadow = surround.receiveShadow = true;
  entry.add(surround);
  const recess = new THREE.Mesh(new THREE.ShapeGeometry(opening), dark);
  recess.position.z = .035;
  recess.name = 'Ignatian Commons · recessed door and arch transom';
  entry.add(recess);
  box(entry, 'Ignatian Commons · bronze transom rail', bronze, [0, 2.54, .112], [1.7, .082, .083]);
  box(entry, 'Ignatian Commons · transom cornice', frame, [0, 2.46, .132], [1.85, .071, .11]);
  const archLight = new THREE.Shape().moveTo(-.80,2.55).lineTo(.8,2.55);
  archLight.absarc(0,2.55,.80,0,Math.PI,false);
  archLight.closePath();
  const pane = new THREE.Mesh(new THREE.ShapeGeometry(archLight),amberGlass);
  pane.name = 'Ignatian Commons · high arched glass';
  pane.position.z = .075;
  entry.add(pane);
  for (const side of [-1,1]) {
    box(entry,'Ignatian Commons · timber entrance door',timber,[side*.426,1.27,.084],[.817,2.48,.073]);
    for (const y of [.32,1.06,2.35]) box(entry,'Ignatian Commons · timber panel rail',dark,[side*.426,y,.127],[.741,.053,.028]);
    box(entry,'Ignatian Commons · bronze door pull',bronze,[side*.128,1.10,.155],[.029,.26,.05]);
    box(entry,'Ignatian Commons · slim stone jamb',frame,[side*.835,1.29,.17],[.079,2.56,.17]);
    const jambX = side*1.072;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(.118,.127,2.50,16),frame);
    column.name = 'Ignatian Commons · engaged pale stone column';
    column.position.set(jambX,1.28,.47);
    column.castShadow = column.receiveShadow = true;
    entry.add(column);
    box(entry,'Ignatian Commons · engaged column plinth',cap,[jambX,.075,.45],[.32,.15,.24]);
    box(entry,'Ignatian Commons · engaged column neck',cap,[jambX,2.52,.45],[.30,.13,.26]);
    const grooves = Array.from({length:66},(_,i) => {
      const f = i/65, a=f*Math.PI*2*3.5;
      return new THREE.Vector3(jambX+Math.cos(a)*.119,.183+2.22*f,.472+Math.sin(a)*.119);
    });
    const cut = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(grooves),65,.011,6,false),cap);
    cut.name = 'Ignatian Commons · spiral column molding';
    entry.add(cut);
  }
  box(entry,'Ignatian Commons · entrance threshold',cap,[0,-.02,.30],
    [spec.entry_details?.nominal_width_m ?? 2.12,.056,.94]).userData.walkSurface = true;
  box(entry,'Ignatian Commons · small wall-mounted cross',bronze,[-1.66,1.21,.41],[.050,.54,.062]);
  box(entry,'Ignatian Commons · cross bar',bronze,[-1.66,1.30,.41],[.33,.048,.062]);
  box(entry, 'Ignatian Commons · brass inscription plaque', bronze, [-1.45,1.12,.495], [.23,.13,.033]);
  for (const x of [-.37,.32]) {
    const relief = new THREE.Mesh(new THREE.TorusGeometry(.115,.029,8,18),frame);
    relief.name = 'Ignatian Commons · paired oval crest relief';
    relief.position.set(x,h-.39,.521);
    relief.scale.y = 1.34;
    entry.add(relief);
  }
  box(entry, 'Ignatian Commons · arch tower coping', cap, [0, h - .07, .235], [3.00, .19, .70]);

  const bay = spec.curved_bay;
  const bayFloor = elevation(bay.roof_elevation_m);
  const lowerBay = Math.min(...bay.ring_xz_m.map(([x,z])=>ground(x,z))) - .38;
  group.add(Object.assign(new THREE.Mesh(extrude(bay.ring_xz_m, [], bayFloor-lowerBay+.02).translate(0,lowerBay,0), stucco),
    { name: 'Ignatian Commons · curved oratory bay', receiveShadow: true, castShadow: true }));
  parapet(group, bay.ring_xz_m, bayFloor, 'Ignatian Commons · curved bay roof edge');
  const curve = bay.ring_xz_m.slice(1, -1);
  for (let i = 1; i < curve.length - 1; i++) {
    const tangent = frameAlong(curve[i - 1], curve[i]);
    const [bx, , bz] = tangent.at(.5, 0);
    windowAt(group, tangent, .5, ground(bx,bz)+1.76, .43, 2.30, 'Ignatian Commons · oratory slit window');
    box(group,'Ignatian Commons · curved stucco control reglet',cap,
      tangent.at(.5,ground(bx,bz)+.78,.022),[tangent.width+.012,.023,.051],tangent.yaw);
  }
  const pipeEdge=frameAlong(curve.at(-2),curve.at(-1));
  const [pipeX,,pipeZ]=pipeEdge.at(.71,0,.073);
  const pipeBottom=ground(pipeX,pipeZ)+.03, pipeTop=bayFloor-.18;
  const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.046,.046,pipeTop-pipeBottom,10),frame);
  pipe.name='Ignatian Commons · curved bay rainwater downpipe';
  pipe.position.set(pipeX,(pipeTop+pipeBottom)/2,pipeZ);
  pipe.castShadow=pipe.receiveShadow=true;
  group.add(pipe);
  box(group,'Ignatian Commons · downpipe hopper',cap,pipeEdge.at(.71,pipeTop+.035,.084),[.21,.20,.17],pipeEdge.yaw);
  for(const {face_xz_m,position,sill_elevation_m,width_m,height_m} of spec.grouped_glazing ?? []) {
    joinedWindow(group,frameAlong(...face_xz_m),position,elevation(sill_elevation_m),width_m,height_m);
  }
}

function canisiusWestFrontage(group, layout, elevation, ground) {
  const guard=finish(0xa7a69b,.66);
  for (const { face_xz_m, position, width_m, door } of layout.openings) {
    const edge=frameAlong(...face_xz_m);
    const [x,,z]=edge.at(position,0,.28);
    const sill=ground(x,z)+.13;
    const y=sill+(door ? 1.25 : 1.41);
    const height=door ? 2.43 : 1.47;
    const label=door ? 'Canisius House · west terrace glazed doors' : 'Canisius House · west terrace picture window';
    windowAt(group,edge,position,y,width_m,height,label);
    for (const n of [-.33,0,.33]) {
      box(group,label+' upright',frame,edge.at(position+width_m*n/edge.width,y,.165),[.049,height,.053],edge.yaw);
    }
    if (door) {
      box(group,'Canisius House · terrace concrete door threshold',cap,
        edge.at(position,sill-.051,.28),[width_m+.24,.105,.54],edge.yaw);
    }
  }
  for(const {face_xz_m,width_m,elevation_m} of layout.balconies){
    const edge=frameAlong(...face_xz_m);
    const y=elevation(elevation_m);
    box(group,'Canisius House · projecting balcony fascia',stucco,edge.at(.5,y-.163,.76),[width_m,.326,1.57],edge.yaw);
    windowAt(group,edge,.5,y+1.27,width_m*.82,1.61,'Canisius House · west upper recessed glazing');
    box(group,'Canisius House · balcony guard cap',guard,edge.at(.5,y+1.00,1.52),[width_m+.02,.052,.065],edge.yaw);
    box(group,'Canisius House · balcony lower guard rail',guard,edge.at(.5,y+.24,1.52),[width_m,.038,.055],edge.yaw);
    for(let i=0;i<=Math.ceil(width_m/.38);i++){
      const t=(i/Math.ceil(width_m/.38)-.5)*width_m/edge.width+.5;
      box(group,'Canisius House · balcony railing upright',guard,edge.at(t,y+.52,1.5),[.028,.97,.035],edge.yaw);
    }
    for(const side of [-1,1]){
      box(group,'Canisius House · balcony side return',stucco,edge.at(.5+side*width_m/(2*edge.width),y+.51,.78),
        [.15,.94,1.56],edge.yaw);
    }
  }
  const [x,z]=layout.monitor.center_xz_m;
  const [length,width]=layout.monitor.size_m;
  const floor=elevation(layout.monitor.roof_m);
  const rise=layout.monitor.rise_m;
  box(group,'Canisius House · curved roof monitor curb',cap,[x,floor+.11,z],[length+.17,.24,width+.16]);
  const vertices=[];
  const profile=[];
  for(let i=0;i<=16;i++){
    const t=i/16;
    profile.push([floor+.23+rise*Math.sin(Math.PI*t),z+(t-.5)*width]);
  }
  for (const [i,[y,z0]] of profile.slice(0,-1).entries()) {
    const [v,z1]=profile[i+1];
    const s=x-length/2,e=x+length/2;
    vertices.push(s,y,z0,e,y,z0,s,v,z1,s,v,z1,e,y,z0,e,v,z1);
  }
  const glazing=finish(0x9aa6a7,.54);
  glazing.side=THREE.DoubleSide;
  surface(group,'Canisius House · curved roof monitor glazing',glazing,vertices).castShadow=true;
  for(const off of [-.43,-.23,0,.23,.43]){
    const rim=profile.map(([y,z])=>new THREE.Vector3(x+off*length,y+.022,z));
    const rib=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim),16,.026,5,false),metal);
    rib.name='Canisius House · curved roof monitor metal rib';
    group.add(rib);
  }
  for(const [x,z] of layout.ac_centers_xz_m){
    box(group,'Canisius House · roof equipment pad',cap,[x,floor+.067,z],[.88,.12,.94]);
    box(group,'Canisius House · roof condenser',metal,[x,floor+.34,z],[.68,.44,.72]);
    box(group,'Canisius House · condenser fan',dark,[x,floor+.574,z],[.43,.028,.42]);
  }
}

export function buildJesuitInfill(feature, review, terrain, base, foundation, extrude) {
  const group = new THREE.Group();
  const name = feature.name;
  const spec = review.jesuit;
  group.name = name + ' · roof and exterior';
  const elevation = (h) => h - terrain.referenceElevation - base;
  const ground = (x, z) => terrain.heightAt(x, z) - base;
  const low = elevation(review.roof_elevation_m);
  const outline = feature.footprint_xz_m;
  const solids = [extrude(outline, [], low + foundation).translate(0, -foundation, 0)];
  const allRoofs = [{ ring_xz_m: outline, roof_elevation_m: review.roof_elevation_m }, ...spec.roof_parts];
  for (const part of spec.roof_parts) {
    solids.push(extrude(part.ring_xz_m, [], elevation(part.roof_elevation_m) - low).translate(0, low, 0));
  }
  for (const part of allRoofs) {
    const h = elevation(part.roof_elevation_m);
    const deck = new THREE.Mesh(extrude(part.ring_xz_m, [], .05).translate(0, h, 0), roof);
    deck.name = name + ' · pale flat roof surface';
    deck.castShadow = deck.receiveShadow = true;
    group.add(deck);
    parapet(group, part.ring_xz_m, h, name + ' · low parapet');
  }
  if (feature.id === 'way/420830640') {
    for (let i=1;i<outline.length;i++) {
      const edge = frameAlong(outline[i-1],outline[i]);
      const [x,,z] = edge.at(.5,0);
      const floor = ground(x,z);
      box(group,name+' · plaster plinth',cap,edge.at(.5,floor+.12),[edge.width+.06,.24,.124],edge.yaw);
      box(group,name+' · near-roof reglet',cap,edge.at(.5,low-.42),[edge.width+.04,.045,.095],edge.yaw);
    }
  }
  for (const [x, z, elevation_m, w, d] of spec.vents ?? []) {
    const y = elevation(elevation_m);
    box(group, name + ' · roof equipment curb', cap, [x, y + .10, z], [w + .22, .17, d + .22]);
    box(group, name + ' · roof equipment housing', metal, [x, y + .32, z], [w, .30, d]);
  }
  for (const { face_xz_m, upper_face_xz_m, positions, sills_m, width_m, height_m } of spec.facades ?? []) {
    const edge = frameAlong(...face_xz_m);
    const upper = upper_face_xz_m ? frameAlong(...upper_face_xz_m) : edge;
    for (const t of positions) {
      for (const [index,sill] of sills_m.entries()) {
        windowAt(group, index ? upper : edge, t, elevation(sill) + height_m / 2, width_m, height_m, name + ' · window');
      }
    }
  }
  for (const screen of spec.wall_screens ?? []) {
    griddedVent(group,name+' · recessed exterior grille',frameAlong(...screen.face_xz_m),screen.position,
      elevation(screen.center_elevation_m),screen.width_m,screen.height_m,screen.rows,screen.columns);
  }
  if (spec.west_terrace) canisiusWestFrontage(group, spec.west_terrace, elevation, ground);
  if (spec.front_face_xz_m) commonsEntry(group, spec, elevation, ground, extrude);
  return {
    geometry: mergeBuildingSolids(solids), group, color: review.colors.wall,
    top: elevation(Math.max(...allRoofs.map((part) => part.roof_elevation_m), spec.entry_roof_elevation_m ?? 0)) + .18,
  };
}

export function addArrupeRoofDetails(group, parts, equipment, local) {
  for (const { rings_xz_m, roof_elevation_m } of parts) {
    parapet(group, rings_xz_m[0], local(roof_elevation_m), 'Arrupe House · low roof parapet');
  }
  for (const [x, z, h, width, depth] of equipment) {
    box(group, 'Arrupe House · plain rooftop vent cap', metal, [x, local(h) + .27, z], [width, .48, depth], Math.PI / 4);
  }
}

function surface(group, name, material, positions) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.geometry.computeVertexNormals();
  setGroundUV(mesh.geometry);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function addJesuitCommonsPath(data, layout) {
  for (const way of data.highways) if (layout?.walk_finish?.ways.includes(way.id)) way.surface = layout.walk_finish.surface;
  const path = layout?.door_path;
  if (!path || data.route_endpoints.walk.some(({ id }) => id === path.end.id)) return;
  const id = 'lmu/jesuit/commons-exterior-entry';
  const [start] = path.node_ids;
  if (!data.highways.some(({ osm_node_ids, pedestrian_candidate }) => pedestrian_candidate && osm_node_ids.includes(start))) return;
  data.highways.push({ id, highway:'footway', pedestrian_candidate:true, vehicle_candidate:false,
    osm_node_ids:path.node_ids, centerline_xz_m:path.points_xz_m, authored_pavement:true,
    surface:'paving_stones', width:String(path.width_m) });
  data.route_endpoints.walk.push(path.end);
}

function rearLane(group,terrain,layout,paving) {
  const gate = frameAlong(...layout.gate_ends_xz_m);
  for (const { ends_xz_m, height_m:height } of layout.walls_xz_m) {
    const edge=frameAlong(...ends_xz_m);
    const count=Math.ceil(edge.width/2.1);
    for(let i=0;i<count;i++) {
      const t=(i+.5)/count;
      const [x,,z]=edge.at(t,0);
      const y=terrain.heightAt(x,z);
      const width=edge.width/count;
      box(group,'Jesuit Community · stucco property wall',stucco,edge.at(t,y+height/2-.04),
        [width+.027,height+.08,.27],edge.yaw).userData.walkBlocker=true;
      box(group,'Jesuit Community · property wall coping',cap,edge.at(t,y+height+.028),
        [width+.037,.062,.32],edge.yaw);
    }
  }
  const [x,,z] = gate.at(.5,0);
  const y = terrain.heightAt(x,z)+.08;
  for(const t of [0,.50,.78,1]) {
    box(group,'Jesuit Community · white gate pier',stucco,gate.at(t,y+.67),
      [.26,1.34,.34],gate.yaw).userData.walkBlocker=true;
  }
  for (const [a,b] of [[.017,.487],[.511,.763]]) {
    const w=(b-a)*gate.width;
    const middle=(a+b)/2;
    box(group,'Jesuit Community · closed service driveway gate',cap,gate.at(middle,y+.59),
      [w,1.12,.076],gate.yaw).userData.walkBlocker=true;
    for(let row=0;row<7;row++) {
      box(group,'Jesuit Community · horizontal gate joint',frame,gate.at(middle,y+.14+row*.143,.059),
        [w-.05,.013,.032],gate.yaw);
    }
  }
  const doorWidth=gate.width*.192;
  const h=1.01;
  const half=doorWidth/2;
  const top=new THREE.Shape().moveTo(-half,0).lineTo(half,0).lineTo(half,h);
  top.absellipse(0,h,half,.34,0,Math.PI,false);
  top.closePath();
  const leaf=new THREE.Mesh(new THREE.ExtrudeGeometry(top,{depth:.061,bevelEnabled:false}),cap);
  leaf.name='Jesuit Community · arched pedestrian gate leaf';
  leaf.position.set(...gate.at(.891,y+.033,.031));
  leaf.rotation.y=gate.yaw;
  leaf.userData.walkBlocker=true;
  leaf.castShadow=leaf.receiveShadow=true;
  group.add(leaf);
  const apron = tintRing(layout.driveway_ring_xz_m,[],terrain,.215,paving,
    'Jesuit Community · scored concrete driveway from Hilton lane');
  setGroundUV(apron.geometry);
  apron.userData.walkSurface=true;
  group.add(apron);
  group.add(buildGardenGrasses(layout,terrain,'Casa Rodriguez · tall roadside ornamental grasses',
    [0x7a856a,0xa9a387]));
}

export function buildJesuitGround(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Jesuit Community · garden and street frontage';
  const concrete = groundMaterial('concrete', 0xc8bfae);
  const brick = groundMaterial('pavers', 0xb9a68b);
  const mulch = groundMaterial('soil', 0x5b4a37);
  const lawn = groundMaterial('grass', 0x718655);
  const drive = groundMaterial('pavers', 0xb8937d);
  if(layout.rear_lane) rearLane(group,terrain,layout.rear_lane,concrete);
  if(layout.canisius_terrace){
    const terrace=layout.canisius_terrace;
    const terracePavers=groundMaterial('pavers',0xc2a081);
    const terraceMesh=tintRing(terrace.ring_xz_m,[],terrain,.211,terracePavers,'Canisius House · curved western brick terrace');
    terraceMesh.userData.walkSurface=true;
    setGroundUV(terraceMesh.geometry);
    group.add(terraceMesh);
    const seams=[];
    for(const [a,b] of terrace.joints_xz_m) drapedStrip(seams,a,b,.087,terrain,.224);
    surface(group,'Canisius House · darker terrace inlay bands',brick,seams);
    const [x,z,r]=terrace.planter_xzr_m;
    const ring=Array.from({length:28},(_,i)=>[x+r*Math.cos(i*Math.PI/14),z+r*Math.sin(i*Math.PI/14)]);
    group.add(tintRing(ring,[],terrain,.267,mulch,'Canisius House · planted terrace island'));
    const groupLeaves=new THREE.IcosahedronGeometry(.48,1);
    const leaf=finish(0x576e48);
    for(const [index,[x,z]] of ring.filter((_,i)=>i%3===0).entries()){
      const shrub=new THREE.Mesh(groupLeaves,leaf);
      shrub.name='Canisius House · terrace island groundcover';
      shrub.scale.set(1,.48+.09*(index%3),.84);
      shrub.position.set(x,terrain.heightAt(x,z)+.44,z);
      shrub.castShadow=shrub.receiveShadow=true;
      group.add(shrub);
    }
    for(const [x,z,heading] of terrace.seats_xz_heading){
      const y=terrain.heightAt(x,z)+.22;
      const angle=-THREE.MathUtils.degToRad(heading);
      box(group,'Canisius House · west terrace timber bench',timber,[x,y+.40,z],[1.64,.14,.46],angle);
      for(const off of [-.56,.56]){
        box(group,'Canisius House · west terrace bench base',cap,
          [x+off*Math.cos(angle),y+.18,z-off*Math.sin(angle)],[.24,.36,.38],angle);
      }
    }
  }

  for (const { name, ring_xz_m, finish: type } of layout.surfaces) {
    const patch = tintRing(ring_xz_m, [], terrain, type === 'paver' || type === 'drive' ? .215 : name.includes('statue') ? .125 : .10,
      { concrete, paver: brick, drive, lawn, mulch }[type], name);
    setGroundUV(patch.geometry);
    group.add(patch);
  }
  if (layout.equipment_yard) {
    const { walls_xz_m, height_m, unit_xz_m: [x, z], unit_size_m: [w, h, d] } = layout.equipment_yard;
    for (const [a, b] of walls_xz_m) {
      const edge = frameAlong(a, b), [u, , v] = edge.at(.5, 0), y = terrain.heightAt(u, v);
      box(group, 'Jesuit Community · equipment yard wall', stucco, edge.at(.5, y + height_m / 2 - .1), [edge.width + .24, height_m + .2, .24], edge.yaw).userData.walkBlocker = true;
      box(group, 'Jesuit Community · equipment yard coping', cap, edge.at(.5, y + height_m + .03), [edge.width + .3, .06, .3], edge.yaw);
    }
    box(group, 'Jesuit Community · equipment unit', metal, [x, terrain.heightAt(x, z) + h / 2, z], [w, h, d]).userData.walkBlocker = true;
  }
  const seams = [];
  for (const [a, b, width] of layout.walks) {
    const coords = [];
    drapedStrip(coords, a, b, width, terrain, .218);
    surface(group, 'Jesuit Community · jointed concrete sidewalk', concrete, coords).userData.walkSurface = true;
    const center = frameAlong(a, b);
    for (let m = 1.25; m < center.width; m += 2.25) {
      const [x, , z] = center.at(m / center.width, 0, -width / 2 + .03);
      const [u, , v] = center.at(m / center.width, 0, width / 2 - .03);
      drapedStrip(seams, [x, z], [u, v], .026, terrain, .233);
    }
  }
  surface(group, 'Jesuit Community · sidewalk contraction joints', cap, seams);
  const stone = groundMaterial('pavers',0xd3c7b6);
  for (const [start, end, width] of layout.tile_walk ?? []) {
    const positions = [];
    drapedStrip(positions,start,end,width,terrain,.236);
    surface(group,'Ignatian Commons · broad paved entry walk',stone,positions).userData.walkSurface = true;
  }
  for (const [x,z,heading] of layout.bench_xz_heading ?? []) {
    const seat = new THREE.Group();
    seat.name = 'Ignatian Commons · timber garden bench';
    seat.position.set(x,terrain.heightAt(x,z),z);
    seat.rotation.y = Math.PI-THREE.MathUtils.degToRad(heading);
    group.add(seat);
    for (const u of [-.65,.65]) {
      box(seat,'Seat legs',dark,[u,.23,0],[.065,.45,.49]);
      box(seat,'Bench back legs',dark,[u,.52,-.21],[.064,1.04,.078]);
    }
    for (const v of [-.16,-.055,.055,.16]) box(seat,'Timber seat slat',timber,[0,.477,v],[1.54,.045,.086]);
    for (const y of [.63,.75,.87,.99]) box(seat,'Timber back slat',timber,[0,y,-.21],[1.54,.081,.062]);
  }
  const frond = new THREE.MeshStandardMaterial({color:0x46614a,roughness:.93,side:THREE.DoubleSide});
  for (const [x,z,radius,height] of layout.entry_plantings ?? []) {
    const y = terrain.heightAt(x,z);
    const positions = [];
    for (let i=0;i<18;i++) {
      const a = i*2.39996, dx=Math.cos(a)*radius, dz=Math.sin(a)*radius;
      const lift = height*(.69+(i%5)*.071);
      positions.push(x,y+.10,z, x+dx*.54-dz*.09,y+lift*.8,z+dz*.54+dx*.09,
        x+dx,y+lift,z+dz, x,y+.10,z, x+dx,y+lift,z+dz,
        x+dx*.54+dz*.09,y+lift*.8,z+dz*.54-dx*.09);
    }
    const cycad = surface(group,'Ignatian Commons · spreading cycad beside the arch',frond,positions);
    cycad.castShadow = true;
  }
  const [a, b] = layout.monument_xz_m;
  const edge = frameAlong(a, b);
  const [x, , z] = edge.at(.5, 0);
  const y = terrain.heightAt(x, z);
  box(group, 'Jesuit Community · low stone monument', stucco, edge.at(.5, y + .51), [edge.width, .96, .28], edge.yaw);
  box(group, 'Jesuit Community · monument cap', cap, edge.at(.5, y + .99), [edge.width + .08, .085, .33], edge.yaw);
  if (typeof document !== 'undefined') {
    const legend = signLettering(['Jesuit', 'Community'], 1.69, .39, { color: '#626044' });
    legend.name = 'Jesuit Community · monument lettering';
    legend.rotation.y = edge.yaw;
    legend.position.set(...edge.at(.5, y + .55, .172));
    group.add(legend);
  }
  return group;
}
