import { groundMaterial } from './campus-ground-material.js';
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b8a';
import { addTrees } from './landscape.js?v=b8a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { signLettering } from './campus-sign-lettering.js';

const material = (color, roughness = .92) => new THREE.MeshStandardMaterial({color, roughness, side: THREE.DoubleSide});
const slab = material(0xcac5b8);
const slabJoint = material(0x9e978a);
const wall = material(0xdedbd0);
const rim = material(0xd0cbbd);
const metal = material(0x5c625a,.64);
const glass = material(0x516875,.46);
const greenery = material(0x788e54);
const railingGlass = new THREE.MeshStandardMaterial({
  color:0x93a9a4, transparent:true, opacity:.28, roughness:.34, depthWrite:false, side:THREE.DoubleSide,
});
const block = new THREE.BoxGeometry();
const pole = new THREE.CylinderGeometry(.054,.079,1,10);
const lampShade = new THREE.CylinderGeometry(.178,.13,.16,12);

function box(group,name,finish,[x,y,z],[w,h,d]) {
  const mesh = new THREE.Mesh(block,finish);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow=h>.18 && finish!==glass && finish!==railingGlass;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function bar(group,name,finish,a,b,height,depth) {
  const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
  const offset=end.clone().sub(start);
  const mesh=box(group,name,finish,start.clone().lerp(end,.5).toArray(),[offset.length(),height,depth]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),offset.normalize());
  return mesh;
}

function surface(group,name,vertices,finish) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,finish);
  mesh.name=name;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function promenade(group,terrain,way,spec) {
  const [start,end]=spec.ends.map(node=>way.osm_node_ids.indexOf(node));
  if (start<0 || end<=start) return;
  const points=way.centerline_xz_m.slice(start,end+1);
  const pavement=[], seams=[];
  let run=0;
  const width=spec.width_m, spacing=spec.slab_spacing_m;
  for (let i=1;i<points.length;i++) {
    const [a,b]=points.slice(i-1,i+1);
    const dx=b[0]-a[0], dz=b[1]-a[1], L=Math.hypot(dx,dz);
    drapedStrip(pavement,a,b,width,terrain,.235);
    drapedStrip(seams,a,b,.023,terrain,.242);
    const point=(m)=>[a[0]+m*dx/L,a[1]+m*dz/L];
    for(let m=spacing-run%spacing; m<L-.045; m+=spacing) drapedStrip(seams,point(m),point(m+.019),width-.035,terrain,.242);
    run+=L;
  }
  surface(group,'Palm Walk · scored concrete promenade',pavement,slab);
  surface(group,'Palm Walk · center and transverse joints',seams,slabJoint);
}

function crossroads(group,terrain,layout) {
  const [west,north,east,south]=layout.lane;
  const ring=[[west,north],[east,north],[east,south],[west,south]];
  group.add(tintRing(ring,[],terrain,.248,slab,'Alumni Mall Crossroads · scored platform'));
  const seams=[];
  for(let x=west+2.5; x<east-.45; x+=2.9) drapedStrip(seams,[x,north],[x,south],.022,terrain,.253);
  for(let z=north+2.2; z<south-.35; z+=2.65) drapedStrip(seams,[west,z],[east,z],.021,terrain,.253);
  surface(group,'Crossroads · square control-joint grid',seams,slabJoint);
  for (const [a,b] of layout.seat_edges_xz_m) {
    const point=([x,z],h)=>[x,terrain.heightAt(x,z)+h,z];
    bar(group,'Crossroads · low concrete seat wall',rim,point(a,.39),point(b,.39),.32,.42);
    bar(group,'Crossroads · pale seat cap',wall,point(a,.571),point(b,.571),.058,.475);
  }
}

function northEntrance(group,terrain,spec) {
  const [west,east]=spec.span_x_m;
  const x=spec.centre_x_m, z=spec.wall_z_m;
  const front=spec.canopy_front_z_m;
  const low=terrain.heightAt(x,spec.bottom_z_m)+.20;
  const landing=low+spec.rise_m;
  const eave=49.06-terrain.referenceElevation;
  const fascia=Math.min(eave-1.72,landing+2.78);
  const doorWidth=2.65;
  box(group,'Von Der Ahe · north entry landing',rim,[(west+east)/2,landing-.22,(z+front)/2],[east-west,.44,z-front+.27]).userData.walkSurface=true;
  box(group,'Von Der Ahe · projecting north canopy',wall,[(west+east)/2,fascia,(z+front)/2],[east-west,.33,z-front+.18]);
  for (let j=0;j<5;j++){
    const xx=THREE.MathUtils.lerp(west+.44,east-.45,j/4);
    box(group,'Von Der Ahe · north canopy post',wall,[xx,(fascia+landing)/2,front+.21],[.17,fascia-landing,.22]);
  }
  const upper=(eave+fascia)/2+.11, upperHeight=eave-fascia-.38;
  const n=9, bay=(east-west)/n;
  for(let i=0;i<n;i++){
    const xx=west+(i+.5)*bay;
    box(group,'Von Der Ahe · north upper glazing',glass,[xx,upper,z-.1],[bay-.23,upperHeight,.15]);
    box(group,'Von Der Ahe · upper frame',rim,[xx,upper,z-.185],[.049,upperHeight,.044]);
    box(group,'Von Der Ahe · upper horizontal mullion',rim,[xx,upper+.11,z-.187],[bay-.24,.054,.046]);
    if (Math.abs(xx-x)>doorWidth*.72) box(group,'Von Der Ahe · north lobby glazing',glass,[xx,(fascia+landing)/2,z-.09],[bay-.09,fascia-landing-.245,.14]);
  }
  box(group,'Von Der Ahe · north double doors',glass,[x,landing+1.14,z-.178],[doorWidth,2.28,.13]);
  for(const dx of [-doorWidth/2,0,doorWidth/2]) box(group,'Von Der Ahe · north door mullion',wall,[x+dx,landing+1.16,z-.26],[.052,2.31,.063]);
  const run=(spec.threshold_z_m-spec.bottom_z_m)/spec.treads;
  for(let i=0;i<spec.treads;i++){
    const top=low+(i+1)*spec.rise_m/spec.treads;
    box(group,'Von Der Ahe · north entry tread',rim,[x,(low+top)/2-.043,spec.bottom_z_m+(i+.5)*run],
      [spec.stair_width_m,top-low+.086,run+.016]);
  }
  const width=spec.stair_width_m;
  for (const side of [-1,1]){
    const edge=x+side*(width/2+.054);
    bar(group,'Von Der Ahe · north stair rail',metal,[edge,low+.86,spec.bottom_z_m],[edge,landing+.88,spec.threshold_z_m],.034,.043);
    for(const [z,y] of [[spec.bottom_z_m+.1,low],[spec.threshold_z_m-.08,landing]]){
      box(group,'Von Der Ahe · north stair rail post',metal,[edge,y+.43,z],[.045,.86,.047]);
    }
  }
  const [a,b,c]=spec.ramp_x_m;
  const laneZ=-107.92, span=1.38;
  const sloping=bar(group,'Von Der Ahe · concrete side ramp',rim,[a,landing-.105,laneZ],[b,low+.005,laneZ],.21,span);
  sloping.userData.walkSurface=true;
  bar(group,'Von Der Ahe · lower ramp connection',slab,[b,low-.075,laneZ],[c,terrain.heightAt(c,laneZ)+.08,laneZ],.18,span).userData.walkSurface=true;
  const northFace=laneZ-span/2-.038;
  bar(group,'Von Der Ahe · side ramp rail',metal,[a,landing+.82,northFace],[b,low+.81,northFace],.038,.043);
  bar(group,'Von Der Ahe · north terrace glass guard',railingGlass,[west+.34,landing+.51,front-.05],[x-width/2-.09,landing+.51,front-.05],.84,.026);
  bar(group,'Von Der Ahe · north terrace cap rail',metal,[west+.34,landing+.96,front-.064],[x-width/2-.09,landing+.96,front-.064],.043,.047);
  box(group,'Von Der Ahe · ramp wall',wall,[(a+b)/2,landing+.28,laneZ+.66],[b-a,1.08,.23]);
  if (typeof document !== 'undefined') {
    const name=signLettering(spec.visible_2011_lettering,Math.min(3.29,b-a-.22),.32,{color:'#666151'});
    name.name='Von Der Ahe · 2011 north entry lettering';
    name.rotation.y=Math.PI;
    name.position.set((a+b)/2,landing+.53,laneZ+.532);
    group.add(name);
  }
  const vertices=[];
  // Match the bottom of the flight and feather the apron into the walk.
  const [outer,toe]=spec.entry_walk_xz_m;
  const lift=t=>.04+.16*t;
  drapedStrip(vertices,outer,toe,width,terrain,lift,.012,true);
  surface(group,'Von Der Ahe · outdoor entry apron',vertices,slab).userData.walkSurface=true;
}

export function buildAlumniWest(terrain,ways,layout) {
  const group=new THREE.Group(), vegetation=new THREE.Group();
  group.name='Palm Walk · west approach to Alumni Mall Crossroads';
  vegetation.name='Palm Walk · observed verge and palm rows';
  const way=ways.get(layout.through_way);
  if (way) promenade(group,terrain,way,layout);
  crossroads(group,terrain,layout.crossroads);
  northEntrance(group,terrain,layout.north_entry);
  const turf=groundMaterial('grass',0x7e9d52);
  for(const verge of layout.lawn_verges_xz_m){
    vegetation.add(tintRing(verge,[],terrain,.069,turf,'Palm Walk · lawn verge'));
  }
  for(const bed of layout.north_entry.beds_xz_m){
    vegetation.add(tintRing(bed,[],terrain,.077,greenery,'Von Der Ahe · Palm Walk planted border'));
  }
  for (const [x,z] of layout.lamp_bases_xz_m) {
    const y=terrain.heightAt(x,z);
    box(group,'Palm Walk · lamp plinth',rim,[x,y+.11,z],[.40,.20,.42]);
    for (const [name,geometry,height] of [['pole',pole,3.75],['head',lampShade,.16]]){
      const mesh=new THREE.Mesh(geometry,metal);
      mesh.name='Palm Walk · path lamp '+name;
      mesh.position.set(x,y+(name==='pole' ? height/2+.14 : 3.96),z);
      if(name==='pole')mesh.scale.y=height;
      mesh.castShadow=true;
      group.add(mesh);
    }
  }
  for(const [x,z,radius] of layout.pits_xz_m){
    const outer=Array.from({length:20},(_,i)=>[x+radius*Math.cos(i*Math.PI/10),z+radius*Math.sin(i*Math.PI/10)]);
    group.add(tintRing(outer,[outer.map(([a,b])=>[x+(a-x)*.83,z+(b-z)*.83])],terrain,.25,rim,'Palm Walk · circular concrete tree pit edge'));
  }
  const trees=layout.palms_xz_m.map(([x,z,height,radius])=>({
    form:'palm',xz_m:[x,z],height_m:height,radius_m:radius,ground_m:terrain.heightAt(x,z),
  }));
  const fronds=addTrees(vegetation,trees,greenery);
  fronds.color.setHex(0x869853);
  return {group,vegetation};
}

const brickBed = material(0xaba093);
const tactileMat = material(0x66635f);
const bollardBlue = material(0x30567d, .65);
const bedSoil = material(0x7c6850);
const roadPaint = material(0xe3dfd3);
const curbRed = material(0xb54b43);

function crossingPavers() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const tones = [[172,151,138],[157,142,131],[172,160,148],[159,149,137],[145,138,128],[162,149,137]];
  // The pavers are a low-contrast mix of rectangular blocks with offset joints.
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 16);
    const joints = row % 2 ? [0, 17, 42, 67, 101, 128] : [0, 28, 53, 79, 105, 128];
    for (let x = 0; x < size; x++) {
      const col = joints.findIndex(edge => x < edge) - 1;
      const gap = y % 16 === 0 || x === joints[col];
      const tone = gap ? [112,107,98] : tones[(row * 7 + col * 5 + (row * col) % 3) % tones.length];
      const grain = (x * 11 + y * 17 + x * y) % 11 - 5;
      pixels.set([tone[0]+grain,tone[1]+grain,tone[2]+grain,255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function brickCrossing(group, terrain, layout) {
  const road = brickBed.clone();
  road.color.setHex(0xffffff);
  road.map = crossingPavers();
  const brick = tintRing(layout.road_ring_xz_m, [], terrain, .237, road, 'Ignatian Circle east · brick crossing');
  const positions = brick.geometry.attributes.position;
  const uv = [];
  for (let i = 0; i < positions.count; i++) uv.push(positions.getX(i) / 1.31, positions.getZ(i) / .84);
  brick.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  group.add(brick);
  const curb = [];
  const [a,b] = layout.east_curb_xz_m;
  // Keep the accessible landing free of longitudinal curb paint.
  for (const [p,q] of [[a,b],[b,a]]) {
    const end=p.map((value,i)=>THREE.MathUtils.lerp(value,q[i],.19));
    drapedStrip(curb,p,end,.117,terrain,.247,.01,true);
  }
  surface(group, 'Ignatian Circle east · red east curb', curb, curbRed);

  for (const ring of layout.landing_rings_xz_m) {
    group.add(tintRing(ring, [], terrain, .231, slab, 'Ignatian Circle east · concrete landing'));
  }
  for (const [x,z,width,length] of layout.tactile_xz_m) {
    const a = [x,z-length/2], b = [x,z+length/2];
    const ramp = [];
    drapedStrip(ramp,a,b,width,terrain,.254);
    surface(group,'Ignatian Circle east · dark tactile band',ramp,tactileMat);
  }
  for (const [x,z] of layout.bollards_xz_m) {
    const bollard = new THREE.Mesh(pole, bollardBlue);
    bollard.name = 'Ignatian Circle east · west entry blue bollard';
    bollard.position.set(x, terrain.heightAt(x,z) + .686, z);
    bollard.scale.set(.78,.90,.78);
    bollard.castShadow = true;
    group.add(bollard);
  }
  const markings = [];
  for (const [tip,left,right] of layout.chevrons_xz_m) {
    drapedStrip(markings,left,tip,.16,terrain,.222,.01,true);
    drapedStrip(markings,tip,right,.16,terrain,.222,.01,true);
  }
  surface(group,'Ignatian Circle east · approach chevrons',markings,roadPaint);
}

export function buildAlumniEast(terrain, ways, layout) {
  const group = new THREE.Group(), vegetation = new THREE.Group();
  group.name = 'Palm Walk · Alumni Mall Crossroads to Ignatian Circle';
  vegetation.name = 'Palm Walk east · Foley lawn and palms';
  const way = ways.get(layout.through_way);
  if (way) promenade(group, terrain, way, layout);

  const lawn = material(0x899c62);
  for (const ring of layout.lawn_edges_xz_m) {
    vegetation.add(tintRing(ring, [], terrain, .08, lawn, 'Foley north · walk-side lawn'));
  }
  const trees = layout.palms_xz_m.map(([x,z,height,radius]) => ({
    form: 'palm', xz_m: [x,z], height_m: height, radius_m: radius, ground_m: terrain.heightAt(x,z),
  }));
  addTrees(vegetation, trees, greenery).color.setHex(0x899749);
  for (const [x,z,w] of layout.tree_wells_xz_m) {
    const square = (m) => [[x-m,z-m],[x+m,z-m],[x+m,z+m],[x-m,z+m]];
    group.add(tintRing(square(w/2+.34), [square(w/2)], terrain, .246, slab, 'Palm Walk east · square tree-well apron'));
    group.add(tintRing(square(w/2), [], terrain, .237, bedSoil, 'Palm Walk east · recessed palm bed'));
  }

  brickCrossing(group, terrain, layout.crossing);
  return { group, vegetation };
}
