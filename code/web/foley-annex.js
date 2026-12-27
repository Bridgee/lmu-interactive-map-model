import * as THREE from './vendor/three/three.module.min.js';
import { signLettering } from './campus-sign-lettering.js';
import { addTrees } from './landscape.js?v=b8a';

const cube = new THREE.BoxGeometry(1,1,1);
const vent = new THREE.CylinderGeometry(1,1,1,14);
const finish = (color,roughness=.85,metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const cap=finish(0xddd7c2);
const concrete=finish(0xadab9f,.97);
const frame=finish(0x777e75,.68);
const glass=finish(0x475559,.40,.14);
glass.userData.windowLight = true;
const silver=finish(0xa3a6a0,.51,.35);
const door=finish(0x4c5149,.74);
const emergency=finish(0xaf413b);
const foliage=finish(0x668052,.92);
const soil=finish(0x534a3e,.98);

function part(parent,name,material,[x,y,z],[wide,height,deep]) {
  const mesh=new THREE.Mesh(cube,material);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(wide,height,deep);
  mesh.castShadow=height>.12 && material!==glass;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

function bar(group,name,material,a,b,width,height=width) {
  const point=new THREE.Vector3(...a), next=new THREE.Vector3(...b);
  const delta=next.clone().sub(point);
  const rail=part(group,name,material,point.lerp(next,.5).toArray(),[width,height,delta.length()]);
  rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());
}

export function addFoleyAnnexApproach(data,record) {
  if (!record || !data.route_endpoints?.walk || data.route_endpoints.walk.some(({id})=>id===record.endpoint.id)) return;
  const sidewalk=data.highways.find(({id})=>id===record.sidewalk_way);
  if(!sidewalk) return;
  const pivot=sidewalk.osm_node_ids.indexOf(record.endpoint.node);
  if(pivot<1) return;
  sidewalk.centerline_xz_m[pivot]=record.sidewalk_nodes.at(-1);
  sidewalk.centerline_xz_m.splice(pivot,0,...record.sidewalk_nodes.slice(0,-1));
  sidewalk.osm_node_ids.splice(pivot,0,...record.sidewalk_nodes.slice(0,-1).map((_,i)=>'lmu/foley-annex/frontage/'+(i+1)));
  data.route_endpoints.walk.push(record.endpoint);
}

export function buildFoleyFrontageTrees(terrain,record) {
  const vegetation = new THREE.Group();
  vegetation.name='Foley Annex · roadside trees and square tree wells';
  const trees=record.trees.map((tree)=>{
    const [x,z]=tree.xz_m, y=terrain.heightAt(x,z)+.112;
    part(vegetation,'Square street tree well',soil,[x,y,z],[.98,.056,1.10]);
    return {...tree,ground_m:y+.024};
  });
  addTrees(vegetation,trees,foliage);
  return vegetation;
}

export function finishFoleyAnnex(parent,feature,record,local,gradeAt) {
  const group=new THREE.Group();
  group.name='Foley Annex · wall panels and street approach';
  parent.add(group);
  const floor=local(record.platform_elevation_m), deck=local(record.roof_elevation_m);
  const eave=(deck+floor)/2;
  const faceSegments=feature.footprint_xz_m;
  const orientation=Math.sign(faceSegments.slice(1).reduce((sum,[x,z],i)=>sum+
    faceSegments[i][0]*z-x*faceSegments[i][1],0));
  for(let i=1;i<faceSegments.length;i++){
    const [x,z]=faceSegments[i-1],[u,v]=faceSegments[i];
    const dx=u-x,dz=v-z,length=Math.hypot(dx,dz);
    if(length<.35) continue;
    const nx=orientation*dz/length,nz=-orientation*dx/length;
    const section=(name,finish,t,y,span,high,depth,out)=>{
      const placed=part(group,name,finish,[x+dx*t+nx*out,y,z+dz*t+nz*out],[span,high,depth]);
      placed.rotation.y=-Math.atan2(dz,dx);
    };
    const ground=Math.min(floor,gradeAt((x+u)/2+nx*.4,(z+v)/2+nz*.4));
    section('Painted metal parapet coping',cap,.5,deck+.018,length+.045,.118,.24,.052);
    section('Modular trim band below roof',cap,.5,deck-.49,length+.04,.091,.09,.07);
    section('Exterior concrete kick plate',concrete,.5,ground+.21,length+.02,.42,.124,.054);
    const bays=Math.max(1,Math.round(length/(Math.abs(nx)>.74?2.43:2.66)));
    for(let j=0;j<bays;j++){
      section('Vertical panel seam',cap,j/bays,eave,.046,deck-floor-.44,.068,.075);
    }
  }

  for(const [face,position] of record.windows) {
    const [x,z,w,h,bottom]=position;
    const east=face==='east'||face==='west', turn=face==='west'||face==='north'?-1:1;
    const y=floor+bottom+h/2;
    const here=(dist)=>east?[x+turn*dist,y,z]:[x,y,z+turn*dist];
    part(group,'Dark trim of Foley Annex window',frame,here(.066),east?[.103,h+.12,w+.12]:[w+.12,h+.12,.103]);
    part(group,'Reflective Foley Annex glazing',glass,here(.124),east?[.029,h,w]:[w,h,.029]);
    part(group,'Aluminum vertical window divider',silver,here(.143),east?[.035,h,.043]:[.043,h,.035]);
  }

  for(const [x,z] of record.vent_caps_xz_m){
    const cap=part(group,'Low round mechanical roof vent',silver,[x,deck+.102,z],[.23,.22,.23]);
    cap.geometry=vent;
  }
  const north=record.entries.public_safety, south=record.entries.foley_annex;
  for(const [name,[x,z,w]] of Object.entries(record.entries)){
    const label=name==='public_safety'?'Public Safety':'Foley Annex';
    const h=2.18;
    part(group,label+' glazed door assembly',door,[x+.08,floor+h/2,z],[.143,h,w]);
    part(group,label+' door glazing',glass,[x+.16,floor+1.29,z],[.041,1.60,w*.78]);
    part(group,label+' pull hardware',silver,[x+.193,floor+1.02,z+w*.31],[.041,.20,.038]);
    part(group,label+' projecting flat eave',cap,[x+.57,deck-.13,z+.11],[1.24,.145,w+2.13]);
    bar(group,label+' eave bracket',cap,[x+.19,deck-.77,z-w*.71],[x+1.04,deck-.17,z-w*.71],.062,.063);
  }
  part(group,'Public Safety red exterior lamp',emergency,[north[0]+.13,deck-.51,north[1]+.53],[.075,.159,.159]);

  const lower=gradeAt((record.stairs.bounds_xz_m[0]+record.stairs.bounds_xz_m[2])/2,record.stairs.bounds_xz_m[3]+.5)+.13;
  for(const {outline:[x1,z1,x2,z2],rails=true} of record.decks){
    const x=(x1+x2)/2,z=(z1+z2)/2,w=x2-x1,d=z2-z1;
    part(group,'Continuous raised east platform',concrete,[x,floor-.09,z],[w,.18,d]);
    const heel=Math.min(gradeAt(x2,z1),gradeAt(x2,z2),gradeAt(x2,z))-.035;
    part(group,'Exposed concrete retaining face',concrete,[x2-.085,(heel+floor)/2,z],[.15,floor-heel,d]);
    if (!rails) continue;
    for(let n=0;n<6;n++){
      const y=floor+.155+n*.164;
      bar(group,'Horizontal aluminum platform rail',silver,[x2-.09,y,z1],[x2-.09,y,z2],.047);
    }
    const posts=Math.ceil(d/1.65);
    for(let k=0;k<=posts;k++){
      const z=z1+d*k/posts;
      part(group,'Platform railing stanchion',silver,[x2-.087,floor+.495,z],[.049,.99,.049]);
    }
  }
  const count=record.stairs.count;
  const [west,near,east,far]=record.stairs.bounds_xz_m;
  const width=east-west, dz=(far-near)/count, rise=(floor-lower)/count;
  for(let i=0;i<count;i++){
    const y=floor-i*rise, z=near+dz*(i+.5);
    part(group,'Public Safety solid concrete tread',concrete,[(west+east)/2,(y+lower)/2-.045,z],[width,y-lower+.09,dz+.019]);
  }
  for(const x of [west+.06,east-.06]){
    for(const [z,y] of [[near,floor],[far,lower]]) part(group,'Public Safety stair post',silver,[x,y+.49,z],[.047,.98,.047]);
    bar(group,'Public Safety descending handrail',silver,[x,floor+.98,near],[x,lower+.98,far],.053);
  }
  const [x1,z1,x2]=record.decks[0].outline;
  for(let i=0;i<6;i++){
    const y=floor+.155+i*.164;
    bar(group,'North end return rail',silver,[x1+.12,y,z1+.08],[x2-.1,y,z1+.08],.047);
  }
  if (typeof document!=='undefined'){
    for(const [lines,x,y,z,w,h,rotation=Math.PI/2] of [
      ['PUBLIC SAFETY',north[0]+.18,floor+1.68,north[1]+3.34,2.28,.231],
      [['FOLEY','ANNEX'],south[0]+.11,deck-.82,south[1]+2.05,1.11,.54],
      [['FOLEY','ANNEX'],north[0]-1.18,deck-.66,feature.footprint_xz_m[0][1]-.16,1.04,.53,Math.PI],
    ]){
      const label=signLettering(lines,w,h,{color:'#34372d'});
      label.name=[lines].flat().join(' ');
      label.rotation.y=rotation;
      label.position.set(x,y,z);
      group.add(label);
    }
  }
}
