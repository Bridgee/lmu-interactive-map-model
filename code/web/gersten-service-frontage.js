import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b7a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=b7a';
import { signLettering } from './campus-sign-lettering.js';

const paint = (color, roughness = .83) => new THREE.MeshStandardMaterial({ color, roughness });
const concrete = paint(0xdad8cd);
const nosing = paint(0x858681);
const rail = paint(0x939691,.54);
const door = paint(0x676d6d,.7);
const tintedGlass = paint(0x56666a,.38);
const roof = paint(0x676b6b,.83);
const fascia = paint(0x8c6662);
const joint = paint(0x9a9283);
const lens = new THREE.MeshStandardMaterial({color:0xd5cec0,emissive:0xffe4b0,emissiveIntensity:0});
lens.userData.nightGlow = 'evening';
tintedGlass.userData.windowLight = true;
const unit = new THREE.BoxGeometry();

function block(group, name, finish, center, size) {
  const mesh = new THREE.Mesh(unit, finish);
  mesh.name = name;
  mesh.position.set(...center);
  mesh.scale.set(...size);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function bar(group, name, finish, a, b, width, depth = width) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const axis = end.clone().sub(start);
  const mesh = block(group,name,finish,start.lerp(end,.5).toArray(),[width,axis.length(),depth]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  return mesh;
}

function guard(group, a, b) {
  const reach = Math.hypot(b[0]-a[0],b[2]-a[2]);
  const point = (t,lift) => [THREE.MathUtils.lerp(a[0],b[0],t),
    THREE.MathUtils.lerp(a[1],b[1],t)+lift,THREE.MathUtils.lerp(a[2],b[2],t)];
  const bays = Math.max(1,Math.ceil(reach/1.36));
  for (let i=0;i<=bays;i++) {
    const t=i/bays;
    bar(group,'Gersten stair · galvanized post',rail,point(t,0),point(t,1.03),.042);
  }
  for (const lift of [.48,1.03]) {
    bar(group,'Gersten stair · sloped guard and handrail',rail,point(0,lift),point(1,lift),.045)
      .userData.walkBlocker = true;
  }
}

function flight(group, from, to, width) {
  const mix = THREE.MathUtils.lerp;
  const dx = to[0]-from[0], dz = to[2]-from[2];
  const length = Math.hypot(dx,dz);
  const rise = to[1]-from[1];
  const count = Math.ceil(rise/.171);
  const run = length/count;
  const angle = -Math.atan2(dz,dx);
  for (let i=0;i<count;i++) {
    const t=(i+.5)/count;
    const x=mix(from[0],to[0],t), z=mix(from[2],to[2],t);
    const top=from[1]+rise*(i+1)/count;
    const tread=block(group,'Gersten south · concrete tread',concrete,[x,top-.092,z],[run+.012,.184,width]);
    tread.rotation.y=angle;
    tread.userData.walkSurface=true;
    const edge=block(group,'Gersten south · dark anti-slip nosing',nosing,
      [x-dx/length*(run*.41),top+.004,z-dz/length*(run*.41)],[.036,.009,width-.058]);
    edge.rotation.y=angle;
  }
  for (const side of [-1,1]) {
    const offset = side*(width/2-.07);
    const align = ([x,y,z],lift) => [x+dz/length*offset,y+lift,z-dx/length*offset];
    bar(group,'Gersten south · stair stringer',concrete,align(from,-.21),align(to,-.21),.19,.18);
    guard(group,align(from,0),align(to,0));
  }
}

function roundScreen(group, terrain, [x,z,width,length,top]) {
  const radius = width/2;
  const outline = [
    [x-radius,z-length/2],[x+radius,z-length/2],
    ...Array.from({length:15},(_, i)=>{
      const t = Math.PI*i/14;
      return [x+radius*Math.cos(t),z+length/2-radius+radius*Math.sin(t)];
    }),
  ];
  const profile = new THREE.Shape(outline.map(([px,pz])=>new THREE.Vector2(px,-pz)));
  const bottom = terrain.heightAt(x,z)-.35;
  const geometry = new THREE.ExtrudeGeometry(profile,{depth:top-bottom,bevelEnabled:false}).rotateX(-Math.PI/2);
  const shell = new THREE.Mesh(geometry, concrete);
  shell.position.y=bottom;
  shell.name='Gersten south · curved concrete service screen';
  shell.castShadow=shell.receiveShadow=true;
  shell.userData.walkBlocker=shell.userData.walkSolid=true;
  group.add(shell);
}

function storefront(group,x,z,ground,width,height,south = true) {
  const unitGroup = new THREE.Group();
  unitGroup.position.set(x,ground,z);
  unitGroup.rotation.y = south ? 0 : Math.PI/2;
  block(unitGroup,'Gersten exterior · dark opening reveal',door,[0,height/2,0],[width+.19,height+.13,.20]);
  block(unitGroup,'Gersten exterior · shaded transom glazing',tintedGlass,
    [0,height-.43,.127],[width,.80,.065]);
  for (const offset of [-.25,.25]) {
    block(unitGroup,'Gersten exterior · flush gray door leaf',door,
      [offset*width,(height-.86)/2,.147],[width*.487,height-.86,.08]);
    block(unitGroup,'Gersten exterior · pull bar',rail,[.17*Math.sign(offset),1.03,.201],[.042,.28,.051]);
  }
  for (const a of [-width/2,0,width/2]) {
    block(unitGroup,'Gersten exterior · pale metal jamb',rail,[a,height/2,.201],[.052,height+.035,.061]);
  }
  block(unitGroup,'Gersten exterior · transom frame',rail,[0,height-.845,.194],[width+.06,.056,.056]);
  group.add(unitGroup);
  return unitGroup;
}

function fireStair(group, terrain, datum, spec) {
  const { id, x, z, turn, foot, width, middle_elevation_m: landing, top_elevation_m: sill } = spec;
  const y=landing-datum, upper=sill-datum;
  const start=[foot,terrain.heightAt(foot,turn)+.16,turn];
  const top=[x,upper,z+1.42];
  const stair=new THREE.Group();
  stair.name=`Gersten south · ${id} exterior stair`;
  const direction=Math.sign(foot-x);
  group.add(stair);
  flight(stair,start,[x+direction*width/2,y,turn],width);
  flight(stair,[x,y,turn-width/2],top,width);
  const land = block(stair,'Gersten south · mid landing',concrete,[x,y-.14,turn],[width,.28,width]);
  land.userData.walkSurface = true;
  const threshold = block(stair,'Gersten south · upper door landing',concrete,
    [x,upper-.13,z+.71],[width,.26,1.44]);
  threshold.userData.walkSurface = true;
  guard(stair,[x-width/2,y,turn+width/2],[x+width/2,y,turn+width/2]);
  guard(stair,[x-direction*width/2,y,turn-width/2],[x-direction*width/2,y,turn+width/2]);
  for (const side of [-1,1]) {
    const edge=x+side*(width/2-.04);
    guard(stair,[edge,upper,z+.09],[edge,upper,z+1.43]);
  }
  const ground = terrain.heightAt(x,turn)-.17;
  const support=block(stair,'Gersten south · landing pier',concrete,
    [x-.36,(ground+y)/2,turn+.36],[.51,y-ground,.51]);
  support.userData.walkBlocker=support.userData.walkSolid=true;
  storefront(stair,x,z,upper,1.86,2.63);
}

function placeGround(group, terrain, spec) {
  const slab = tintRing(spec.apron_xz_m,[],terrain,.164,groundMaterial('concrete',0xc8c0b2),'Gersten south · scored concrete forecourt');
  setGroundUV(slab.geometry);
  group.add(slab);
  const plants = [];
  for (const [left,right,depth] of spec.flax_beds_xz_m) {
    const outline=[[left,depth-.79],[right,depth-.72],[right,depth+.69],[left,depth+.72]];
    const bed=tintRing(outline,[],terrain,.189,groundMaterial('gravel',0x74654e),'Gersten south · flax gravel bed');
    setGroundUV(bed.geometry);
    group.add(bed);
    for (let x=left+.45,i=0;x<right-.29;x+=.59,i++) {
      plants.push([x,depth+Math.sin(i*1.73)*.39,.43+(i%5)*.035,.54+(i%3)*.08]);
    }
  }
  group.add(buildGardenGrasses({grasses_xzr_m:plants}, {
    heightAt:(x,z)=>terrain.heightAt(x,z)+.182,
  },'Gersten south · burgundy flax', [0x553931,0x8e6654]));
  const positions=[];
  for (const [x,z] of spec.drain_centers_xz_m) {
    for (let i=0;i<10;i++) drapedStrip(positions,[x-.39,z+i*.056-.252],[x+.39,z+i*.056-.252],.024,terrain,.206);
  }
  const drain=new THREE.BufferGeometry();
  drain.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  drain.computeVertexNormals();
  const grate=new THREE.Mesh(drain,joint);
  grate.name='Gersten south · surface storm drain grates';
  group.add(grate);
}

export function buildGerstenServiceFrontage(terrain, layout) {
  const group = new THREE.Group();
  group.name='Gersten Pavilion · south exits and east service face';
  const datum = terrain.referenceElevation;
  placeGround(group,terrain,layout);
  for (const spec of layout.stairs) fireStair(group,terrain,datum,spec);
  for (const [x,z,width] of layout.south_doorways_xzw_m) {
    const ground=terrain.heightAt(x,z)+.171;
    const frame=storefront(group,x,z,ground,width,3.27);
    if(typeof document!=='undefined' && x===layout.label_x_m) {
      const type=signLettering('ALBERT GERSTEN PAVILION',7.70,.36,{color:'#585951'});
      type.position.set(0,3.77,.17);
      frame.add(type);
    }
  }
  for (const [x,z,width,length,elevation] of layout.round_screens_xzwle_m) {
    roundScreen(group,terrain,[x,z,width,length,elevation-datum]);
  }
  const [x,z,width,length]=layout.service_shed_xzwl_m;
  const y=terrain.heightAt(x,z)+.08;
  const shed=block(group,'Gersten south · service enclosure',fascia,[x,y+1.13,z],[width,2.26,length]);
  shed.userData.walkBlocker=shed.userData.walkSolid=true;
  block(group,'Gersten south · low service enclosure roof',roof,[x,y+2.31,z],[width+.24,.16,length+.24]);
  for (const side of [-1,1]) {
    block(group,'Gersten south · enclosure access panel',door,
      [x+side*width*.245,y+1.02,z+length/2+.032],[width*.43,2.02,.059]);
  }
  for (const [east,along,opening] of layout.east_doorways_xzw_m) {
    storefront(group,east,along,terrain.heightAt(east,along)+.11,opening,2.55,false);
  }
  for (const [east,along,width] of layout.east_vents_xzw_m) {
    const sill=terrain.heightAt(east,along)+.38;
    block(group,'Gersten east · recessed equipment grille',door,[east,sill+.52,along],[.13,1.04,width]);
    for (let i=0;i<11;i++) {
      block(group,'Gersten east · ventilation slat',rail,[east+.087,sill+i*.088+.07,along],[.052,.029,width-.08]);
    }
  }
  for (const [lx,lz,height] of layout.lamps_xzh_m) {
    const ground=terrain.heightAt(lx,lz);
    block(group,'Gersten south · quad floodlight pole',rail,[lx,ground+height/2,lz],[.105,height,.105])
      .userData.walkBlocker=true;
    for (const a of [-.25,.25]) for (const b of [-.165,.165]) {
      block(group,'Gersten south · rectangular lamp head',concrete,[lx+a,ground+height,lz+b],[.43,.194,.27]);
      block(group,'Gersten south · lamp diffuser',lens,[lx+a,ground+height-.104,lz+b],[.36,.023,.21]);
    }
  }
  return group;
}
