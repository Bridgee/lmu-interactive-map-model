import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js';
import { setGroundUV,groundMaterial } from './campus-ground-material.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=gersten-service';

const std=(color,roughness=.85,side=THREE.FrontSide)=>new THREE.MeshStandardMaterial({color,roughness,side});
const light=std(0xd9d7c9);
const steel=std(0xafb3b0,.49);
const concrete=std(0xb8b6a7);
const tread=std(0xcac5b5);
const iron=std(0x535b55,.58);
const cap=std(0x8a5e4f);
const geometry=new THREE.BoxGeometry();

function wellFrame(spec) {
  const [entry,stairEnd]=spec.centerline_xz_m;
  const dx=stairEnd[0]-entry[0],dz=stairEnd[1]-entry[1];
  const length=Math.hypot(dx,dz);
  const ux=dx/length, uz=dz/length;
  const across=[-uz,ux];
  return {entry,ux,uz,across,length,total:length+spec.lower_landing_m,half:spec.width_m/2};
}

export function maloneServiceExclusion(layout,x,z) {
  const yard=layout?.service_yard;
  if (yard && x > yard.back_x_m && x <= yard.east_end_x_m+.16 && z > yard.north_z_m && z < yard.south_z_m) return true;
  const spec=layout?.service_well;
  if (!spec) return false;
  const {entry,ux,uz,across,total,half}=wellFrame(spec);
  const dx=x-entry[0],dz=z-entry[1];
  const along=dx*ux+dz*uz;
  return along>-.08 && along<total+.20 && Math.abs(dx*across[0]+dz*across[1])<half+.18;
}

export function maskMaloneServiceGround(material,spec) {
  if (!spec) return;
  const {entry,ux,uz,across,total,half}=wellFrame(spec);
  const bind=material.onBeforeCompile.bind(material);
  const key=material.customProgramCacheKey.bind(material);
  const point=([x,z])=>`vec2(${x.toFixed(6)},${z.toFixed(6)})`;
  const cut=`vec2 maloneDelta = maloneTerrainXZ - ${point(entry)};
float maloneAlong = dot(maloneDelta, ${point([ux,uz])});
if (maloneAlong > .016 && maloneAlong < ${total.toFixed(6)} &&
    abs(dot(maloneDelta, ${point(across)})) < ${half.toFixed(6)}) discard;`;
  material.onBeforeCompile=(shader,renderer)=>{
    bind(shader,renderer);
    shader.vertexShader='varying vec2 maloneTerrainXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nmaloneTerrainXZ = position.xz;');
    shader.fragmentShader='varying vec2 maloneTerrainXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n'+cut);
  };
  material.customProgramCacheKey=()=>key()+cut;
}

export function buildMaloneServiceWell(terrain,spec) {
  const {entry,ux,uz,across,length,total,half}=wellFrame(spec);
  const group=new THREE.Group();
  group.name='Malone east · descending service stairs and retained areaway';
  const entryY=terrain.heightAt(...entry)+.14;
  const floor=entryY-spec.drop_m;
  const angle=-Math.atan2(uz,ux);
  const point=(s,t,y)=>[entry[0]+ux*s+across[0]*t,y,entry[1]+uz*s+across[1]*t];
  function block(name,finish,center,size) {
    const mesh=new THREE.Mesh(geometry,finish);
    mesh.name=name;
    mesh.scale.set(...size);
    mesh.position.set(...center);
    mesh.rotation.y=angle;
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  const count=spec.treads, run=length/count;
  for(let i=0;i<count;i++){
    const y=THREE.MathUtils.lerp(entryY,floor,(i+1)/count);
    const depth=y-floor+.22;
    block('Malone east · concrete service stair tread',tread,point((i+.5)*run,0,y-depth/2),
      [run+.014,depth,half*2]);
    block('Malone east · service stair nosing',iron,point(i*run+.032,0,y+.008),[.033,.014,half*2-.048]);
  }
  block('Malone east · lower landing',concrete,point((length+total)/2,0,floor-.105),[total-length,.21,half*2+.036]);
  const edges=[-half-.074,half+.074];
  for(const t of edges) {
    block('Malone east · areaway retaining wall',concrete,point(total/2,t,(floor+entryY)/2-.04),
      [total+.02,entryY-floor+.40,.178]).userData.walkBlocker=true;
    block('Malone east · pale concrete areaway coping',light,point(total*.5,t,entryY+.105),[total+.07,.13,.223]);
    for(const offset of [.25,.53,.93])
      block('Malone east · painted steel guardrail',steel,point(total*.50,t,entryY+.14+offset),[total,.045,.046])
        .userData.walkBlocker=true;
    for(let i=0;i<=4;i++){
      block('Malone east · guardrail post',steel,point(total*i/4,t,entryY+.61),[.047,.97,.048]);
    }
  }
  const baseZ=spec.pipe_yard_xz_m[1];
  const baseX=spec.pipe_yard_xz_m[0];
  const py=terrain.heightAt(baseX,baseZ);
  const tube=(name,finish,from,to,radius)=>{
    const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to);
    const vector=b.clone().sub(a);
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,vector.length(),12),finish);
    mesh.name=name;
    mesh.position.copy(a).lerp(b,.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vector.normalize());
    mesh.castShadow=true;
    group.add(mesh);
  };
  for(const dz of [-.48,.47]){
    tube('Malone east · galvanized pipe riser',steel,[baseX,py+.07,baseZ+dz],[baseX,py+1.12,baseZ+dz],.049);
    tube('Malone east · cross valve',cap,[baseX-.20,py+.82,baseZ+dz],[baseX+.108,py+.82,baseZ+dz],.057);
  }
  tube('Malone east · transverse pipe',steel,[baseX,py+1.12,baseZ-.92],[baseX,py+1.12,baseZ+.88],.064);
  const bedMaterial=groundMaterial('soil',0x81705a);
  for (const ring of spec.planting_xz_m ?? []) {
    const bed=tintRing(ring,[],terrain,.058,bedMaterial,'Malone east · groundcover bed along the service wall');
    setGroundUV(bed.geometry);
    group.add(bed);
  }
  if (spec.grasses_xzr_m?.length) {
    group.add(buildGardenGrasses(spec, { heightAt:(x,z)=>terrain.heightAt(x,z)+.059 },
      'Malone east · tufted grasses beside the utility pipes',[0x6a7950,0x9c9b6e]));
  }
  return group;
}

export function buildMaloneLoadingYard(terrain, spec) {
  const group=new THREE.Group();
  group.name='Malone east · recessed loading bay, corrugated gates and apron';
  const {east_end_x_m:front,back_x_m:back,north_z_m:north,south_z_m:south}=spec;
  const grade=(x,z)=>terrain.heightAt(x,z);
  const blocked=(mesh)=>{mesh.userData.walkBlocker=true; return mesh;};
  function block(name,finish,x,z,level,width,height,length) {
    const object=new THREE.Mesh(geometry,finish);
    object.name=name;
    object.position.set(x,level,z);
    object.scale.set(width,height,length);
    object.castShadow=object.receiveShadow=true;
    group.add(object);
    return object;
  }
  const painted=std(0xc1c2b7,.6);
  const stucco=std(0xd6d0c1,.94);
  const frame=std(0x817e71,.72);
  const utility=std(0xaaa79b,.84);
  const leaf=std(0x56683f,.92);
  const deep=std(0x60605b,.92);
  const redBrick=std(0x986a53);
  const landing=groundMaterial('concrete',0xb8b1a1);
  const floor=grade(front,(north+south)/2)+.11;
  const tint=([a,b,u,v],surface,lift,name)=>
    tintRing([[a,b],[u,b],[u,v],[a,v]],[],terrain,lift,surface,name);
  group.add(tint([back-.04,north,front+.14,south],landing,.086,'Malone loading · scored concrete equipment apron'));
  const median=(a,b)=>(a+b)/2;
  const [gateStart,gateEnd]=spec.gate_span_z_m;
  const [doorStart,doorEnd]=spec.walk_gate_span_z_m;
  const coping=spec.upper_coping_m;
  for(const [a,b] of [[north,doorStart],[doorEnd,gateStart],[gateEnd,south]]){
    const z=median(a,b), y=grade(front,z)+.045;
    blocked(block('Malone loading · stucco roadside screen wall',stucco,front,z,y+coping/2,.27,coping,b-a));
    block('Malone loading · screen wall coping',concrete,front,z,y+coping+.047,.354,.093,b-a+.030);
    block('Malone loading · brick screen base',redBrick,front+.015,z,y+.059,.289,.098,b-a+.021);
  }
  for(const [a,b] of [[gateStart,median(gateStart,gateEnd)],[median(gateStart,gateEnd),gateEnd]]){
    const z=median(a,b), h=coping-.126, plate=grade(front,z)+.083;
    blocked(block('Malone loading · hinged metal vehicle gate',painted,front,z,plate+h/2,.102,h,b-a-.026));
    for(const y of [.081,h-.07]){
      block('Malone loading · gate frame rail',painted,front+.07,z,plate+y,.120,.064,b-a-.038);
    }
    for(let u=a+.12;u<b-.058;u+=.142){
      const rib=block('Malone loading · gate corrugation',painted,front+.068,u,plate+h/2,.066,h-.12,.052);
      rib.rotation.y=.29;
    }
  }
  for(const z of [gateStart,median(gateStart,gateEnd),gateEnd]){
    block('Malone loading · steel gate stile',frame,front+.022,z,floor+coping/2,.102,coping,.076);
  }
  const gap=median(doorStart,doorEnd), gapY=grade(front,gap)+.090;
  block('Malone loading · pedestrian opening lintel',stucco,front,gap,gapY+coping-.058,.27,.143,doorEnd-doorStart+.028);
  block('Malone loading · recessed pedestrian grate',frame,front-.46,gap,gapY+.83,.071,1.66,doorEnd-doorStart)
    .userData.walkBlocker=true;
  for(let j=1;j<7;j++){
    block('Malone loading · inset grate vertical',steel,front-.41,THREE.MathUtils.lerp(doorStart,doorEnd,j/7),gapY+.83,
      .071,1.66,.019);
  }

  const [z0,z1]=spec.court_bay_z_m;
  const [columnX,columnZ]=spec.column_xz_m;
  const columnFloor=grade(columnX,columnZ)+.09;
  const lintel=columnFloor+4.86;
  block('Malone loading · shadowed service bay soffit',utility,median(back,columnX),median(z0,z1),lintel,
    columnX-back+.33,.194,z1-z0-.058);
  block('Malone loading · shallow continuous steel hood',stucco,columnX,median(z0,z1),lintel+.107,.405,.226,z1-z0+.116);
  block('Malone loading · central square concrete support',stucco,columnX,columnZ,median(columnFloor,lintel),.35,lintel-columnFloor,.352);
  const zDoor=spec.service_door_z_m;
  const serviceGround=grade(back+.40,zDoor)+.09;
  block('Malone loading · existing rear paired service door',utility,back+.132,zDoor,serviceGround+1.198,.166,2.37,1.92);
  block('Malone loading · deep existing door header',steel,back+.236,zDoor,serviceGround+2.43,.21,.088,2.08);
  for(const z of [zDoor-.97,zDoor,zDoor+.97]){
    block('Malone loading · steel service jamb',frame,back+.243,z,serviceGround+1.217,.113,2.42,.076);
  }
  const vent=spec.louver_z_m;
  block('Malone loading · dark grille back',deep,back+.118,vent,serviceGround+2.74,.12,1.31,1.01);
  for(let y=2.13;y<3.36;y+=.099){
    const blade=block('Malone loading · metal equipment grille',utility,back+.204,vent,serviceGround+y,.132,.043,.98);
    blade.rotation.z=-.14;
  }
  for(const [x,z] of spec.bins_xz_m){
    const y=grade(x,z);
    block('Malone loading · covered recycling cart',leaf,x,z,y+.55,.59,.99,.68);
    block('Malone loading · cart lid and hinge',deep,x,z,y+1.10,.63,.096,.71);
  }
  group.add(tintRing(spec.planting_xz_m,[],terrain,.076,groundMaterial('soil',0x85745d),
    'Malone loading · existing southern shrub bed'));
  const foliage=new THREE.IcosahedronGeometry(1,1);
  const bloom=std(0x995c57);
  for(let i=0;i<16;i++){
    const x=THREE.MathUtils.lerp(-88.68,-82.73,i/15);
    const z=-131.78+.26*Math.sin(i*1.99);
    const y=grade(x,z);
    const shrub=new THREE.Mesh(foliage,leaf);
    shrub.position.set(x,y+.34,z);
    shrub.scale.set(.47,.54+.08*Math.sin(i*2.42),.45);
    shrub.castShadow=shrub.receiveShadow=true;
    group.add(shrub);
    const flower=new THREE.Mesh(foliage,bloom);
    flower.position.set(x-.096,y+.69+.056*Math.sin(i*3.2),z-.164);
    flower.scale.set(.114,.082,.101);
    group.add(flower);
  }
  return group;
}
