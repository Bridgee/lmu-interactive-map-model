import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { addSandVolleyball, tintRing } from './campus-fields.js?v=b8a';
import { drapedPath, drapedStrip } from './campus-terrain.js?v=b7a';
import { signLettering } from './campus-sign-lettering.js';
import { addTrees } from './landscape.js?v=b8a';

const finish = (color) => new THREE.MeshStandardMaterial({ color, roughness:.93, side:THREE.DoubleSide });
const paleConcrete = finish(0xcac2b2);
const wall = finish(0xbfb9ab);
const pavement = finish(0x77756f);
const planting = finish(0x758450);
const soil = finish(0x928369);
const paint = finish(0xeeeadd);
const trafficRed = finish(0xb64b43);
const accessBlue = finish(0x3e6d9f);
const rail = finish(0xa3a7a4);
const lightRail = finish(0xe5e1d7);
const metal = finish(0x4d514d);
const yellow = finish(0xb6a36b);
const block = new THREE.BoxGeometry();

function rectangular([a,b,c,d]) {
  return [[a,b],[c,b],[c,d],[a,d]];
}

function surface(group,name,positions,material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function box(group, label, material, position, dimensions) {
  const mesh = new THREE.Mesh(block,material);
  mesh.position.set(...position);
  mesh.scale.set(...dimensions);
  mesh.name = label;
  mesh.receiveShadow = mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function beam(group,label,mat,from,to,height,depth) {
  const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to);
  const delta = end.clone().sub(start);
  const mesh = box(group,label,mat,start.lerp(end,.5).toArray(),[delta.length(),height,depth]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),delta.normalize());
  return mesh;
}

export function roadText(group,terrain,words,x,z,yaw,width,depth) {
  if (typeof document === 'undefined') return;
  const part=signLettering(words,width,depth,{color:'#eeeadd'});
  part.name=`Painted pavement · ${words}`;
  part.rotation.set(-Math.PI/2,0,yaw);
  part.position.set(x,terrain.heightAt(x,z)+.269,z);
  group.add(part);
}

export function stallMark(group, terrain, [x,z], yaw) {
  const c=Math.cos(yaw), s=Math.sin(yaw);
  const point=([u,v])=>[x+c*u-s*v,z+s*u+c*v];
  const panel=[[-.51,-.53],[.51,-.53],[.51,.53],[-.51,.53]].map(point);
  group.add(tintRing(panel,[],terrain,.258,accessBlue,'Accessible parking · blue pavement symbol'));
  const marks=[];
  const arc=Array.from({length:16},(_,i)=>{
    const angle=(.45+i*1.55/15)*Math.PI;
    return [.25*Math.cos(angle)-.07,.23*Math.sin(angle)+.10];
  });
  const strokes=[arc,[[0,-.29],[-.014,.015],[.21,.015],[.32,.24],[.43,.22]],[[.01,-.11],[.17,-.11]]];
  for(const path of strokes){
    for(let i=1;i<path.length;i++){
      drapedStrip(marks,point(path[i-1]),point(path[i]),.059,terrain,.264);
    }
  }
  group.add(tintRing(Array.from({length:14},(_,i)=>point([.06*Math.cos(i*Math.PI/7),-.355+.06*Math.sin(i*Math.PI/7)])),
    [],terrain,.265,paint,'Accessible parking · white symbol head'));
  surface(group,'Accessible parking · white symbol strokes',marks,paint);
}

function rosecransPaving(group,terrain,layout,sourceIds) {
  for(const ring of layout.paved_rings_xz_m){
    group.add(tintRing(ring,[],terrain,.228,pavement,'Rosecrans Lane · road and parking surface'));
  }
  const white=[],gutter=[],red=[],blue=[],center=[];
  const ordinary = [];
  for (const [index, row] of layout.stall_rows.entries()) {
    const {span_x_m:[left,right],z_m:[front,back],spacing_m:spacing}=row;
    const dividers = [];
    for(let x=left; x<=right+.05; x+=spacing){
      dividers.push([[x + .085, front], [x + .085, back]]);
      for(const shift of [0,.17]) drapedStrip(white,[x+shift,front],[x+shift,back],.071,terrain,.253);
      if (row.wheel_stops && x+spacing<right+.2) {
        const px=x+spacing*.53;
        const zz=back+(front-back)*.08;
        box(group,'Rosecrans Lane · concrete wheel stop',paleConcrete,
          [px,terrain.heightAt(px,zz)+.295,zz],[1.65,.119,.18]);
      }
    }
    drapedStrip(gutter,[left,front],[right+.13,front],.64,terrain,.246);
    ordinary.push(...stallBands(dividers, `row-${index + 1}`).filter(({ ring_xz_m }) => {
      const [a, , b] = ring_xz_m;
      const [x,z] = [(a[0]+b[0])/2,(a[1]+b[1])/2];
      // The bays at the end of the row come from the campus database: group rosecrans-end in drawn_stalls.json
      return !(x > row.read_from_paint_beyond_x_m) && !layout.access_stalls.some(({ bounds_xz_m: [w,n,e,s] }) => x > w && x < e && z > n && z < s);
    }));
  }
  for(const [a,b] of layout.red_curb_xz_m) drapedStrip(red,a,b,.13,terrain,.246);
  for(const [a,b] of layout.stop_bars_xz_m) drapedStrip(white,a,b,.27,terrain,.256);
  for(const [a,b] of layout.yellow_line_xz_m) drapedStrip(center,a,b,.106,terrain,.253);
  for(const {bounds_xz_m,yaw} of layout.access_stalls) {
    const [a,b,c,d]=bounds_xz_m;
    for(const [p,q] of [[[a,b],[c,b]],[[c,b],[c,d]],[[c,d],[a,d]],[[a,d],[a,b]]]){
      drapedStrip(blue,p,q,.11,terrain,.253);
    }
    stallMark(group,terrain,[(a+c)/2,(b+d)/2],yaw);
  }
  const striping = surface(group,'Rosecrans Lane · painted double bay dividers',white,paint);
  indexParkingPaint(striping, 'way/1377086661', sourceIds, ordinary, 'lot-r');
  surface(group,'Rosecrans Lane · curb paint',red,trafficRed);
  const accessible = surface(group,'Rosecrans Lane · accessible stall outlines',blue,accessBlue);
  indexParkingPaint(accessible, 'way/1377086661', sourceIds, layout.access_stalls.map(({ bounds_xz_m: [w,n,e,s] }, index) => ({
    key: `accessible/${index + 1}`, ring_xz_m: [[w,n],[e,n],[e,s],[w,s]], use: 'modeled_accessible_marking',
  })), 'lot-r');
  surface(group,'Rosecrans Lane · pale drainage bands',gutter,paleConcrete);
  surface(group,'Rosecrans Lane · faded center line',center,yellow);
  for(const label of layout.stop_words) roadText(group,terrain,'STOP',...label,2.0,.78);
}

function walkway(group,terrain,spec,name) {
  const pavement=[];
  drapedPath(pavement,spec.xz_m,spec.width_m,terrain,spec.lift_m);
  surface(group,name,pavement,paleConcrete);
}

function buildRamp(group,terrain,layout) {
  const [west,north,east,south]=layout.canopy_bounds_xz_m;
  const deck=layout.ramp.landing_elevation_m-terrain.referenceElevation;
  const eave=deck+2.48;
  box(group,'Daum south · projecting covered landing',paleConcrete,
    [(west+east)/2,eave,(north+south)/2],[east-west,.24,south-north]);
  for(const x of [west+.24,east-.25]){
    box(group,'Daum south · cover post',paleConcrete,[x,deck+1.20,north+.19],[.24,2.40,.24]);
  }
  const {from_xz_m:[x,z],to_xz_m:[endX,endZ],width_m:width,landing_elevation_m:landing}=layout.ramp;
  const low=terrain.heightAt(x,z)+.20, high=landing-terrain.referenceElevation;
  const grade=(px)=>THREE.MathUtils.lerp(low,high,THREE.MathUtils.clamp((px-x)/(endX-x),0,1));
  const p=([x,z],h)=>[x,grade(x)+h,z];
  const ramp=[];
  drapedStrip(ramp,[x,z],[endX,endZ],width,{heightAt:grade},0);
  surface(group,'Daum south · sloping concrete access ramp',ramp,paleConcrete);
  for (const side of [-1,1]) {
    const zz=z+side*(width/2-.055);
    const ez=endZ+side*(width/2-.055);
    const a=[x,zz],b=[endX,ez];
    for(const height of [.55,.97]) beam(group,'Daum south · white ramp handrail',lightRail,p(a,height),p(b,height),.037,.043);
    for(let i=0;i<=5;i++){
      const px=THREE.MathUtils.lerp(x,endX,i/5),pz=THREE.MathUtils.lerp(zz,ez,i/5);
      box(group,'Daum south · white guard post',lightRail,[px,grade(px)+.46,pz],[.054,.92,.054]);
    }
  }
  const [a,b,c,d]=layout.access_hatching_xz_m;
  const marks=[];
  for (let x=a; x<c-.35; x+=.65) drapedStrip(marks,[x,b],[Math.min(x+.75,c),d],.073,terrain,.259);
  surface(group,'Daum south · striped parking access aisle',marks,accessBlue);
  stallMark(group,terrain,layout.access_symbol_xz_m,Math.PI/2);
}

function retainingWall(group,terrain,spec) {
  const [from,to]=spec.xz_m;
  const count=Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/3.0);
  const at=(i,h)=>{
    const x=THREE.MathUtils.lerp(from[0],to[0],i/count);
    const z=THREE.MathUtils.lerp(from[1],to[1],i/count);
    return [x,terrain.heightAt(x,z+spec.sample_offset_m)+h,z];
  };
  for(let i=0;i<count;i++){
    const height=spec.height_m;
    beam(group,'Palm North · Rosecrans retaining wall',wall,at(i,height/2),at(i+1,height/2),height,.24);
    for (const h of [height+.35,height+.76]) beam(group,'Palm North · Rosecrans guard rail',rail,at(i,h),at(i+1,h),.033,.037);
    box(group,'Palm North · guard post',rail,at(i,height+.38),[.055,.78,.055]);
  }
}

function doNotEnter(signs,terrain,record) {
  const [x,z]=record.xz_m;
  const root=new THREE.Group();
  root.name=record.label ?? 'Lot G north bend · Do Not Enter';
  if (record.id) root.userData.featureId = record.id;
  root.position.set(x,terrain.heightAt(x,z),z);
  // Match the +Z board-face convention used by STOP and the GIS export.
  root.rotation.y=THREE.MathUtils.degToRad(record.heading_degrees);
  box(root,'Do Not Enter · post',metal,[0,1.12,0],[.044,2.24,.060]);
  const sign=new THREE.Mesh(new THREE.CircleGeometry(.328,40),trafficRed);
  sign.position.set(0,2.11,.035);
  const reverse=new THREE.Mesh(sign.geometry,metal);
  reverse.position.set(0,2.11,.029);
  reverse.rotation.y=Math.PI;
  root.add(reverse);
  root.add(sign);
  box(root,'Do Not Enter · white bar',paint,[0,2.11,.043],[.434,.067,.014]);
  if(typeof document!=='undefined'){
    for(const [text,y] of [['DO NOT',2.245],['ENTER',1.974]]){
      const label=signLettering(text,.42,.067,{color:'#fff9eb'});
      label.position.set(0,y,.05);
      root.add(label);
    }
  }
  signs.add(root);
}

export function addDaumApproach(group,signs,vegetation,terrain,layout) {
  rosecransPaving(group,terrain,layout.rosecrans,layout.source_ids);
  buildRamp(group,terrain,layout.south);
  walkway(group,terrain,layout.south.walk,'Daum south · Palm Quad concrete link');
  for(const path of layout.rosecrans.sidewalks) walkway(group,terrain,path,'Rosecrans Lane · concrete sidewalk');
  retainingWall(group,terrain,layout.rosecrans.retaining_wall);
  doNotEnter(signs,terrain,layout.north_bend.no_entry);
  addSandVolleyball(group,terrain,layout.rosecrans.sand_court);
  for(const [a,b] of layout.rosecrans.sand_court.fence_xz_m){
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2.75);
    const point=(i,h)=>{
      const x=THREE.MathUtils.lerp(a[0],b[0],i/steps);
      const z=THREE.MathUtils.lerp(a[1],b[1],i/steps);
      return [x,terrain.heightAt(x,z)+h,z];
    };
    for(let i=0;i<=steps;i++){
      box(group,'Rosecrans · court fence post',metal,point(i,.86),[.055,1.72,.055]);
      if(i<steps) {
        beam(group,'Rosecrans · court fence top rail',metal,point(i,1.67),point(i+1,1.67),.042,.042);
        const span=beam(group,'Rosecrans · court fence span',metal,point(i,.85),point(i+1,.85),1.64,.035);
        span.visible=false;
        span.userData.walkBlocker=true;
      }
    }
  }
  for(const ring of layout.rosecrans.planting_islands_xz_m) {
    vegetation.add(tintRing(ring,[],terrain,.238,soil,'Rosecrans Lane · planted traffic island'));
  }
  const trees=layout.rosecrans.trees_xz_m.map(([x,z,height,radius])=>({
    xz_m:[x,z],form:'broadleaf',height_m:height,radius_m:radius,ground_m:terrain.heightAt(x,z),
  }));
  addTrees(vegetation,trees,planting);
  for(const [x,z,height,radius] of layout.rosecrans.low_shrubs_xz_m){
    const shrub=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),planting);
    shrub.name='Daum north · clipped curbside shrub';
    shrub.position.set(x,terrain.heightAt(x,z)+.31+height*.48,z);
    shrub.scale.set(radius,height*.58,radius*.9);
    shrub.castShadow=shrub.receiveShadow=true;
    vegetation.add(shrub);
  }
  for(const [x,z] of layout.rosecrans.island_plants_xz_m){
    const trunk=terrain.heightAt(x,z);
    for(let i=0;i<5;i++){
      const theta=i*Math.PI*2/5;
      const leaf=box(vegetation,'Rosecrans Lane · low succulent',planting,
        [x+.21*Math.cos(theta),trunk+.43,z+.21*Math.sin(theta)],[.44,.12,.17]);
      leaf.rotation.set(0,-theta,-.36);
    }
  }
}
