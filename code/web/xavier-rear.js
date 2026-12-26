import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { addTrees } from './landscape.js?v=b6a';

const material=(color,roughness=.90)=>new THREE.MeshStandardMaterial({color,roughness});
const plaster=material(0xe3dfd3);
const reveal=material(0xb1ada0);
const pale=material(0xb9b2a2);
const glazed=material(0x455155,.56);
glazed.userData.windowLight='evening';
const steel=material(0x626865,.55);
const nosing=material(0xa99a83);
const asphalt=groundMaterial('asphalt',0x777570);
const clay=groundMaterial('pavers',0xc3a287);
const concrete=groundMaterial('concrete',0xc7bfa9);
const concreteStep=material(0xbfb5a1);
const white=material(0xece9de);
const blue=material(0x3b6e92);
const leaf=material(0x607350);
const box=new THREE.BoxGeometry();
const timber=material(0x755841);

function wallFrame(spec) {
  const [A,B]=spec.wall_xz_m;
  const run=Math.hypot(B[0]-A[0],B[1]-A[1]);
  const ux=(B[0]-A[0])/run, uz=(B[1]-A[1])/run;
  const yaw=-Math.atan2(uz,ux);
  const [x,z]=spec.center_xz_m;
  const start=(A[0]-x)*ux+(A[1]-z)*uz;
  const point=(u,v)=>[x+ux*u-uz*v,z+uz*u+ux*v];
  return { point,start,end:start+run,yaw };
}

function block(group,frame,name,finish,u,v,y,width,depth,height) {
  const part=new THREE.Mesh(box,finish);
  part.name=name;
  const [x,z]=frame.point(u,v);
  part.position.set(x,y,z);
  part.rotation.y=frame.yaw;
  part.scale.set(width,height,depth);
  part.castShadow=part.receiveShadow=true;
  group.add(part);
  return part;
}

export function buildXavierRearFacade(spec,level,roofAt) {
  const group=new THREE.Group();
  group.name='Xavier Hall · articulated northwest elevation and rear doors';
  const frame=wallFrame(spec);
  const part=(name,finish,u,v,at,w,d,h)=>block(group,frame,name,finish,u,v,level(at),w,d,h);
  const window=(u,at,width,height,projecting=false)=>{
    part('Xavier northwest · deep window reveal',reveal,u,.057,at,width+.22,.15,height+.20);
    part('Xavier northwest · divided window glazing',glazed,u,.144,at,width,.048,height);
    part('Xavier northwest · central window stile',plaster,u,.187,at,.048,.048,height);
    part('Xavier northwest · window sash',plaster,u,.187,at-.035,width,.041,.045);
    for (const edge of [-1,1]) part('Xavier northwest · plaster jamb',plaster,u+edge*(width+.12)/2,
      .13,at,.08,.115,height+.17);
    part('Xavier northwest · pale window sill',plaster,u,.14,at-height/2-.055,width+.27,.243,.095);
    if(projecting) {
      part('Xavier northwest · projecting window lintel',plaster,u,.145,at+height/2+.10,width+.24,.235,.13);
      part('Xavier northwest · projecting lintel molding',plaster,u,.177,at+height/2+.205,width+.38,.29,.075);
    }
  };
  const edges=[[frame.start+.60,-spec.stone_collar_m/2-.20],[spec.stone_collar_m/2+.20,frame.end-.63]];
  for (const [start,end] of edges) {
    const bays=Math.round((end-start)/spec.wall_window_pitch_m);
    const pitch=(end-start)/bays;
    for(let i=0;i<bays;i++) {
      const u=start+(i+.5)*pitch;
      const roof=roofAt(...frame.point(u,-.19));
      for (const [row,y] of spec.wall_window_levels_m.entries()) {
        if(y+.91>roof-.24) continue;
        window(u,y,row===1?1.15:1.02,row===1?1.48:1.33,row===1);
      }
      const base=43.42;
      part('Xavier northwest · full-height pilaster',plaster,u+pitch/2-.04,.125,(roof+base)/2,.27,.28,roof-base);
      part('Xavier northwest · banded pilaster head',plaster,u+pitch/2-.04,.174,roof-.56,.49,.363,.15);
      part('Xavier northwest · pilaster pedestal',pale,u+pitch/2-.04,.151,base+.11,.43,.30,.38);
      part('Xavier northwest · raised parapet cap',plaster,u,.11,roof+.025,pitch-.16,.32,.124);
      part('Xavier northwest · plinth ledge',plaster,u,.083,43.64,pitch-.16,.20,.21);
    }
  }
  const sill=spec.upper_landing_m, width=spec.door_width_m;
  part('Xavier rear · ground door wall surround',plaster,0,.118,sill+1.29,3.31,.295,2.78);
  part('Xavier rear · dark rectangular door opening',reveal,0,.285,sill+1.16,width+.23,.10,2.43);
  for (const side of [-1,1]) {
    part('Xavier rear · glazed double door leaf',glazed,side*width/4,.357,sill+1.121,width/2-.039,.077,2.18);
    part('Xavier rear · lower door kickplate',steel,side*width/4,.405,sill+.146,width/2-.078,.023,.244);
    part('Xavier rear · door pull',pale,side*.13,.435,sill+1.091,.034,.063,.258);
    part('Xavier rear · raised stone jamb',plaster,side*(width/2+.155),.332,sill+1.21,.17,.31,2.51);
  }
  part('Xavier rear · rectangular transom header',plaster,0,.333,sill+2.435,width+.55,.32,.15);
  part('Xavier rear · shallow projecting hood',plaster,0,.468,sill+2.624,2.95,.88,.171);
  for (const u of [-1.22,0,1.22]) {
    for (const [i,y] of spec.portal_windows_elevations_m.entries()) window(u,y,i===0?.66:.76,i===0?1.03:1.21,false);
  }
  for (const u of [-1.96,1.96]) part('Xavier rear · portal side pier',plaster,u,.123,47.55,.255,.26,7.56);
  part('Xavier rear · horizontal portal stringcourse',plaster,0,.155,48.04,3.92,.37,.12);
  part('Xavier rear · stone sill at the landing',pale,0,.365,sill-.05,width+.46,.59,.145);
  return group;
}

export function buildXavierRearGround(spec,terrain) {
  const group=new THREE.Group();
  group.name='Xavier Hall · rear steps, brick apron and parking-side sidewalk';
  const frame=wallFrame(spec);
  const level=y=>y-terrain.referenceElevation;
  const heightAt=(u,v)=>terrain.heightAt(...frame.point(u,v));
  const make=(name,finish,u,v,at,w,d,h)=>block(group,frame,name,finish,u,v,at,w,d,h);
  const ring=([a,b,c,d])=>[[a,b],[c,b],[c,d],[a,d]].map(uv=>frame.point(...uv));
  const insetStrip=(bounds,finish,y,lift,name)=>{
    const mesh=tintRing(ring(bounds),[],y,lift,finish,name);
    group.add(mesh);
    return mesh;
  };
  const low=level(spec.lower_landing_m), upper=level(spec.upper_landing_m);
  const from=spec.stair_top_outset_m, to=spec.stair_foot_outset_m;
  insetStrip(spec.apron_bounds_uv_m,clay,terrain,.112,'Xavier rear · brick forecourt').userData.walkSurface=true;
  insetStrip(spec.sidewalk_bounds_uv_m,concrete,terrain,.052,'Xavier rear · parking sidewalk').userData.walkSurface=true;
  const [left,,right,curb]=spec.sidewalk_bounds_uv_m;
  for (let u=left;u<right;u+=1.25) {
    const width=Math.min(1.25,right-u), center=u+width/2;
    make('Xavier rear · pale parking curb',pale,center,curb,heightAt(center,curb)+.065,width,.186,.15);
  }

  const stepRun=(to-from)/spec.treads, width=spec.stair_width_m;
  for (let i=0;i<spec.treads;i++) {
    const v=from+(i+.5)*stepRun;
    const top=THREE.MathUtils.lerp(upper,low,i/spec.treads);
    const depth=top-Math.min(low-.18,heightAt(0,v)-.20);
    make('Xavier rear · exterior concrete stair tread',concreteStep,0,v,top-depth/2,width,stepRun+.009,depth).userData.walkSurface=true;
    make('Xavier rear · fine stair nosing',nosing,0,v+stepRun/2-.028,top+.002,width-.096,.026,.011).castShadow=false;
  }
  make('Xavier rear · door landing',concreteStep,0,(from+.16)/2,upper-.115,width+.19,from-.16+.017,.23).userData.walkSurface=true;
  for(const side of [-1,1]) {
    const u=side*(width/2+.165);
    for(let i=0;i<spec.treads;i++) {
      const v=from+(i+.5)*stepRun;
      const cap=THREE.MathUtils.lerp(upper+.39,low+.24,i/spec.treads);
      const base=heightAt(u,v)-.114;
      make('Xavier rear · plaster stair cheek wall',plaster,u,v,(cap+base)/2,.344,stepRun+.019,cap-base).userData.walkBlocker=true;
      make('Xavier rear · molded cheek cap',pale,u,v,cap+.037,.386,stepRun+.024,.076);
    }
    for (const [v,top] of [[from,upper],[to,low]]) {
      make('Xavier rear · precast stair newel',plaster,u,v,top+.226,.377,.395,.52);
      make('Xavier rear · precast stair newel cap',pale,u,v,top+.507,.444,.452,.105);
    }
  }
  for(const poly of spec.planting_rows_uv_m){
    const mesh=tintRing(poly.map(uv=>frame.point(...uv)),[],terrain,.071,groundMaterial('soil',0x776852),'Xavier rear · mulch planting borders');
    group.add(mesh);
  }
  addTrees(group,spec.trees_uvhr_m.map(([u,v,height,radius])=>({xz_m:frame.point(u,v),
    height_m:height,radius_m:radius,ground_m:heightAt(u,v)+.056})),leaf);
  const tuft=new THREE.IcosahedronGeometry(1,1);
  for (const [a,b] of [[-16.7,-4.03],[4.55,18.5]]) for (let u=a;u<b;u+=.79) {
    const v=2.33+.55*Math.sin(u*2.13);
    const plant=new THREE.Mesh(tuft,leaf);
    const [x,z]=frame.point(u,v);
    plant.position.set(x,heightAt(u,v)+.229,z);
    plant.scale.set(.42,.35+.15*Math.sin(u*2)**2,.59);
    plant.castShadow=plant.receiveShadow=true;
    group.add(plant);
  }
  const [benchU,benchV]=spec.survey_bench_uv_m, benchY=heightAt(benchU,benchV)+.112;
  make('Xavier rear · low dark seat',timber,benchU,benchV,benchY+.48,1.71,.51,.112);
  for(const u of [-.60,.60]) make('Xavier rear · bench base',steel,benchU+u,benchV,benchY+.23,.10,.43,.46);

  const top=curb+.15,end=top+4.8;
  insetStrip([-8.74,top,10.19,end+.08],asphalt,terrain,.027,'Xavier rear · parking apron asphalt');
  const paint=(bounds,finish,label)=>insetStrip(bounds,finish,terrain,.048,label).castShadow=false;
  for(const [a,b] of spec.accessible_stalls_uv_m) {
    const width=b-a;
    paint([a,top,a+.087,end],white,'Xavier rear · parking stall line');
    paint([a+width,top,a+width+.087,end],white,'Xavier rear · parking stall line');
    paint([a+.21,top+.19,a+width-.20,top+.30],white,'Xavier rear · stall front marking');
    const u=(a+b)/2,v=end-.63;
    paint([u-.32,v-.34,u+.32,v+.34],blue,'Xavier rear · blue parking emblem');
    const [x,z]=frame.point(u,v);
    const icon=new THREE.Mesh(new THREE.TorusGeometry(.132,.019,7,16,Math.PI*1.43),white);
    icon.name='Xavier rear · accessibility marking';
    icon.rotation.x=-Math.PI/2;
    icon.position.set(x,heightAt(u,v)+.052,z);
    group.add(icon);
    make('Xavier rear · accessibility marking head',white,u+.03,v+.183,heightAt(u,v)+.055,.067,.064,.009).castShadow=false;
  }
  const mark0=spec.accessible_stalls_uv_m[0][1], mark1=spec.accessible_stalls_uv_m[1][0];
  for (let v=top+.35;v<end-.28;v+=.52) {
    const a=frame.point(mark0+.032,v), b=frame.point(mark1,v+.31);
    const c=frame.point(mark1,v+.40), d=frame.point(mark0+.032,v+.09);
    group.add(tintRing([a,b,c,d],[],terrain,.048,white,'Xavier rear · hatched access aisle'));
  }
  return group;
}
