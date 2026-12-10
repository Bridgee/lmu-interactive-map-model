import * as THREE from './vendor/three/three.module.min.js';
import { addTrees } from './landscape.js?v=chapel-garden-seats';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { signLettering } from './campus-sign-lettering.js';

const cube = new THREE.BoxGeometry(1, 1, 1);
const finish = (color, roughness = .88) => new THREE.MeshStandardMaterial({ color, roughness });
const plaster = finish(0xdcd8cc);
const concrete = finish(0xc4c2b9);
const paleBrick = finish(0xc5a979);
const dark = finish(0x3b4b50,.68);
const teal = finish(0x487179,.66);
const grayBlue = finish(0x8a9b9c,.56);
const glazing = finish(0x47666e,.38);
glazing.userData.windowLight = 'evening';
const glassShadow = finish(0x34474d,.47);
const light = new THREE.MeshStandardMaterial({ color: 0xd6cbbb, emissive: 0xffd9a5, emissiveIntensity: 0 });
light.userData.nightGlow = 'evening';
light.userData.glowStrength = .85;

function part(group, name, material, center, scale) {
  const mesh = new THREE.Mesh(cube,material);
  mesh.name = 'Dunning · ' + name;
  mesh.position.set(...center);
  mesh.scale.set(...scale);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function beam(group, name, material, a, b, wide, deep = wide) {
  const v = new THREE.Vector3(...a), w = new THREE.Vector3(...b).sub(v);
  const mesh = part(group,name,material,v.clone().addScaledVector(w,.5).toArray(),[wide,w.length(),deep]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),w.normalize());
  return mesh;
}

function wallFrame(group, [a,b]) {
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const length = Math.hypot(dx,dz);
  const ux = dx/length, uz = dz/length;
  const nx = -uz, nz = ux;
  const yaw = -Math.atan2(dz,dx);
  function point(c,y,d) {
    return [a[0]+ux*c+nx*d,y,a[1]+uz*c+nz*d];
  }
  function slab(name, material, c,y,d,w,h,depth) {
    const item = part(group,name,material,point(c,y,d),[w,h,depth]);
    item.rotation.y = yaw;
    return item;
  }
  return {length, yaw, point, slab};
}

function windowGrid(wall, name, center, floor, width, height, distance, doorway) {
  wall.slab(name+' shadow reveal',glassShadow,center,floor+height*.5,distance,width+.18,height+.14,.119);
  wall.slab(name+' glazing',glazing,center,floor+height*.5,distance+.065,width,height,.038);
  for (let i=0;i<=4;i++) {
    wall.slab(name+' vertical mullion',teal,center+(i/4-.5)*width,floor+height*.5,distance+.097,
      i%4===0?.093:.056,height+.05,.082);
  }
  for (const y of [0,doorway? .73:.59,height*.78,height]) {
    wall.slab(name+' horizontal frame',teal,center,floor+y,distance+.102,width,.072,.078);
  }
  if (doorway) {
    for (const offset of [-.145,.145]) {
      wall.slab(name+' tubular door pull',grayBlue,center+offset,floor+1.04,distance+.162,.027,.265,.05);
    }
  }
}

function sign(group, wall, text, center, y, d, width, height, color) {
  if (typeof document === 'undefined') return;
  const mesh = signLettering(text,width,height,{ color });
  mesh.name = Array.isArray(text) ? text.join(' ') : text;
  mesh.position.set(...wall.point(center,y,d));
  mesh.rotation.y = wall.yaw;
  group.add(mesh);
}

export function finishBurnsCourtyard(group, spec, terrain, base) {
  const y = (elevation) => elevation-terrain.referenceElevation-base;
  for (const gallery of spec.galleries) {
    const wall = wallFrame(group,gallery.edge_xz_m);
    const {length, slab, point} = wall;
    const bottom = y(gallery.ground_m);
    const upper = y(gallery.gallery_m);
    const soffit = y(gallery.soffit_m);
    const count = gallery.bays.length;
    const bay = length/count;
    slab('studio wall in pale stucco',plaster,length*.5,(bottom+soffit)/2,.062,length,soffit-bottom,.122);
    slab('concrete gallery slab',concrete,length*.5,upper-.135,.895,length,.27,1.81).userData.walkSurface = true;
    slab('blue steel gallery fascia',teal,length*.5,upper-.105,1.824,length,.19,.126);
    slab('continuous exposed edge above upper windows',plaster,length*.5,soffit-.062,.676,length,.242,1.57);
    slab('slender blue upper roof edge',teal,length*.5,soffit+.056,1.47,length+.04,.058,.089);
    slab('underside gallery lighting trunk',dark,length*.5,upper-.289,1.24,length-.38,.102,.073);
    for (const h of [.09,.38,.64,.91,1.055]) {
      slab('horizontal gallery railing',grayBlue,length*.5,upper+h,1.756,length,.038,.045).userData.walkBlocker = true;
    }
    for (let i=0;i<count;i++) {
      const center = (i+.5)*bay, start = i*bay+.073;
      const type = gallery.bays[i];
      if (type === 'wide') windowGrid(wall,'studio transom above blue double doors',center,bottom+.03,Math.min(2.75,bay-.38),2.64,.166,true);
      else if (type === 'door') {
        slab('solid teal studio door',teal,center,bottom+1.075,.167,1.00,2.15,.103);
        slab('teal studio door lite',glazing,center,bottom+1.53,.225,.66,.74,.038);
        slab('studio door pull',grayBlue,center+.32,bottom+1.04,.273,.03,.199,.044);
        slab('small wall pinboard beside studio door',dark,center+.94,bottom+1.29,.153,.53,.64,.057);
      } else windowGrid(wall,'multipane studio window',center,bottom+.83,bay-.43,1.49,.161,false);
      windowGrid(wall,'upper studio gallery window',center,upper+.16,Math.min(bay-.66,2.03),Math.min(1.91,soffit-upper-.29),.163,false);
      slab('upper gallery stanchion',grayBlue,start,upper+.514,1.755,.045,1.04,.051);
      const columnGround = terrain.heightAt(point(start,0,1.58)[0],point(start,0,1.58)[2])-base;
      const column = new THREE.Mesh(new THREE.CylinderGeometry(.122,.142,upper-columnGround-.08,12),plaster);
      column.name = 'Dunning · exposed gallery column';
      column.position.set(...point(start,(upper+columnGround-.08)/2,1.57));
      column.castShadow = column.receiveShadow = true;
      group.add(column);
      if (i%2===0) {
        beam(group,'painted steel cross-brace',plaster,point(start,bottom+.10,.25),point((i+1)*bay-.087,upper-.19,.34),.081,.13);
        beam(group,'upper diagonal roof support',plaster,point(start,upper+.15,.22),point(start+1.12,soffit-.22,1.35),.071,.117);
      }
      slab('small warm gallery fixture',light,center,upper-.302,1.10,.30,.065,.107);
    }
  }

  const laband = wallFrame(group,spec.laband.edge_xz_m);
  const floor = y(spec.laband.sill_m);
  const head = y(spec.laband.head_m);
  const mid = laband.length*.5;
  for (const [a,b] of [[0,mid-2.12],[mid+2.12,laband.length]]) {
    laband.slab('Laband buff brick field',paleBrick,(a+b)/2,(floor+head+.54)/2,.079,b-a,head+.54-floor,.15);
    for(let level=floor+.075;level<head+.50;level+=.071) {
      laband.slab('fine buff brick horizontal bond',concrete,(a+b)/2,level,.157,b-a,.006,.016);
    }
  }
  for (const side of [-1,1]) {
    laband.slab('Laband recessed brick jamb',paleBrick,mid+side*2.079,(head+floor)/2,-.55,.17,head-floor,1.15);
  }
  laband.slab('Laband recessed pale lintel',plaster,mid,head-.08,-.55,4.21,.16,1.14);
  laband.slab('Laband granite threshold',concrete,mid,floor-.034,-.47,4.20,.073,1.25).userData.walkSurface = true;
  windowGrid(laband,'Laband entrance doors and blue transom',mid,floor+.012,3.99,head-floor-.15,-1.12,true);
  for (const delta of [-.51,.51]) {
    laband.slab('solid turquoise entrance door bottom',teal,mid+delta,floor+.374,-.996,.94,.71,.041);
    laband.slab('gray-green entrance door lite',glazing,mid+delta,floor+1.642,-.987,.844,1.72,.031);
    laband.slab('door push rail',grayBlue,mid+delta,floor+1.03,-.956,.88,.051,.026);
  }
  sign(group,laband,'Welcome',mid,floor+2.70,-.975,2.29,.375,'#e7e7df');
  sign(group,laband,['LOYOLA MARYMOUNT','LABAND ART GALLERY'],mid-1.42,floor+1.57,-.970,.87,.265,'#f0eee4');
  laband.slab('Laband gallery threshold floor mat',dark,mid,floor+.006,-.505,1.82,.024,.54);
  const adjacent = wallFrame(group,spec.laband.glazed_return_xz_m);
  windowGrid(adjacent,'courtyard return doors',adjacent.length/2,floor+.006,adjacent.length-.25,3.53,.111,true);

  const round = spec.round_return;
  for (let i=1;i<round.edge_xz_m.length;i++) {
    const returnWall=wallFrame(group,[round.edge_xz_m[i-1],round.edge_xz_m[i]]);
    const floor=y(round.base_m), top=y(round.roof_m);
    returnWall.slab('pale round stair enclosure panel',plaster,returnWall.length/2,(floor+top)/2,.061,
      returnWall.length+.045,top-floor,.12);
    for (const stripe of [floor+.12,floor+1.21,top-.076]) {
      returnWall.slab('curved enclosure casting joint',grayBlue,returnWall.length/2,stripe,.137,returnWall.length+.037,.019,.032);
    }
  }
  const roundWall = new THREE.Mesh(new THREE.CylinderGeometry(round.radius_m,round.radius_m,.28,32),teal);
  roundWall.name = 'Dunning · circular blue-gray seat rim';
  roundWall.position.set(round.xz_m[0],y(round.top_m),round.xz_m[1]);
  roundWall.castShadow = roundWall.receiveShadow = true;
  group.add(roundWall);
}

export function finishHoganFrontage(group,spec,terrain,base) {
  const wall = wallFrame(group,spec.edge_xz_m);
  const y = (elevation) => elevation-terrain.referenceElevation-base;
  const roof = y(spec.roof_m);
  const datum = y(spec.sill_m);
  const { length, slab, point } = wall;
  slab('Hogan coarse exterior stucco',plaster,length/2,(roof+datum)/2,.091,length,roof-datum,.185);
  slab('Hogan charcoal roof capping',dark,length/2,roof-.077,.175,length+.10,.175,.215);
  for (let i=0;i<spec.window_centers_m.length;i++) {
    const center=spec.window_centers_m[i];
    const h=2.19;
    windowGrid(wall,'Hogan tall glazed casement',center,roof-3.07,1.43,h,.218,false);
    const away = i%2===0 ? 1 : -1;
    const open = slab('Hogan angled metal casement sash',grayBlue,center+away*.47,roof-2.54,.47,.82,1.11,.06);
    open.rotation.y+=away*.77;
    const pane = slab('Hogan angled casement glazing',glazing,center+away*.49,roof-2.54,.496,.70,.97,.045);
    pane.rotation.y=open.rotation.y;
    slab('Hogan ground window partly sheltered by vines',glazing,center,datum+1.63,.224,1.63,1.50,.101);
    slab('Hogan stucco window sill',grayBlue,center,roof-3.11,.231,1.65,.09,.165);
  }
  sign(group,wall,'EDWARD AND LYNN HOGAN HALL',length*.5,roof-3.83,.228,12.6,.48,'#3e5665');
  for (const level of [roof-1.70,roof-4.52,datum+.53]) {
    slab('Hogan horizontal stucco joint',concrete,length/2,level,.197,length,.018,.026);
  }
  const vine = new THREE.IcosahedronGeometry(1,1);
  const greens = [finish(0x596447),finish(0x576341),finish(0x715c44)];
  for(let x=.15,i=0;x<length;x+=.38,i++) {
    const stem = new THREE.Mesh(vine,greens[i%3]);
    const taper = Math.sin(x*.64)*.23;
    stem.name = 'Hogan · trailing courtyard vines';
    stem.position.set(...point(x,datum+2.32+taper,.42));
    stem.scale.set(.37,.43+.16*Math.cos(x),.37);
    stem.castShadow = stem.receiveShadow = true;
    group.add(stem);
  }
}

export function buildDunningLevels(terrain,spec) {
  const group = new THREE.Group();
  group.name = 'Dunning Courtyard · two steps, plaza paving and magnolia cutouts';
  const y = (elevation) => elevation-terrain.referenceElevation;
  const paved = groundMaterial('concrete',0xbfbcb4);
  const nosing = finish(0xa5a193);
  const grate = finish(0x575958,.72);
  const earth = finish(0x79755d);
  const [west,north,east,south] = spec.sunken_court.bounds_xz_m;
  const level = spec.sunken_court.floor_m;
  const planters = spec.sunken_court.tree_cutouts;
  const tile = (name,a,b,c,d,height) => {
    const top=y(height);
    const mesh=part(group,name,paved,[(a+c)/2,top-.085,(b+d)/2],[c-a,.17,d-b]);
    mesh.geometry = cube.clone();
    mesh.geometry.scale(c-a,.17,d-b).translate((a+c)/2,top-.085,(b+d)/2);
    mesh.scale.set(1,1,1);
    mesh.position.set(0,0,0);
    setGroundUV(mesh.geometry);
    mesh.userData.walkSurface = true;
    mesh.userData.placeId = spec.sunken_court.id;
    return mesh;
  };
  const xBoundaries=[west,...planters.flatMap(([x,z,w,d])=>[x-w/2,x+w/2]),east].sort((a,b)=>a-b);
  const zBoundaries=[north,...planters.flatMap(([x,z,w,d])=>[z-d/2,z+d/2]),south].sort((a,b)=>a-b);
  for(let i=1;i<xBoundaries.length;i++) for(let j=1;j<zBoundaries.length;j++) {
    const a=xBoundaries[i-1], b=zBoundaries[j-1], c=xBoundaries[i], d=zBoundaries[j];
    if(planters.some(([x,z,w,h])=>Math.abs((c+a)/2-x)<w/2 && Math.abs((d+b)/2-z)<h/2)) continue;
    tile('central sunken paving with soil openings',a,b,c,d,level);
  }
  for(const [side,xx,slope] of [['west',west,-1],['east',east,1]]) {
    for(let t=0;t<2;t++) {
      const inner=xx+slope*t*.34, outer=inner+slope*.35;
      const height=level+(t+1)*.146;
      tile(side+' court shallow step',Math.min(inner,outer),north,Math.max(inner,outer),south,height);
      part(group,side+' tread nosing',nosing,[inner,y(height)-.009,(north+south)/2],[.035,.023,south-north]);
    }
  }
  for (const z of [north-.12,south+.065]) {
    const center=(west+east)/2;
    part(group,'slot drain recessed grate',grate,[center,y(level)+.021,z],[east-west+.88,.046,.104]);
  }
  for(const [x,z,w,d] of planters) {
    part(group,'inset magnolia soil',earth,[x,y(level)-.051,z],[w,.094,d]);
  }
  addTrees(group,planters.map(([x,z,w,d,height_m,radius_m])=>({xz_m:[x,z],height_m,radius_m,form:'broadleaf',
    ground_m:y(level)-.022})),finish(0x668257));
  return group;
}
