import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { tintRing } from './campus-fields.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { signLettering } from './campus-sign-lettering.js';

const asphalt=groundMaterial('asphalt',0x7b756e);
const tactile=groundMaterial('concrete',0x9b5f4c);
const white=new THREE.MeshStandardMaterial({color:0xebebe0,roughness:.98});
const green=new THREE.MeshStandardMaterial({color:0x488372,roughness:.98});
const wall=new THREE.MeshStandardMaterial({color:0xc4bba9,roughness:.96});
const cap=new THREE.MeshStandardMaterial({color:0xd6cdbb,roughness:.95});
const seam=new THREE.MeshStandardMaterial({color:0xa29a89,roughness:.95});
const geometry=new THREE.BoxGeometry();
const lerp=(a,b,t)=>a.map((x,i)=>THREE.MathUtils.lerp(x,b[i],t));

export function addUniversityShortStayGround(ground, paintGroup, terrain, spec) {
  const group=new THREE.Group();
  group.name='University Hall · LMU Drive short-stay parking and crossing';
  ground.add(group);
  const casing=spec.south_nose_xz_m;
  group.add(tintRing(casing,[],terrain,.109,tactile,'LMU Drive · colored parking island cap'));
  for(const {id,count,corners_xz_m:corners} of spec.stall_runs){
    const [A,B,C,D]=corners;
    const pave=tintRing(corners,[],terrain,.101,asphalt,'LMU Drive · short-stay asphalt on the median');
    pave.userData.placeId=id;
    const dividers = Array.from({ length: count + 1 }, (_, i) => [lerp(A, D, i / count), lerp(B, C, i / count)]);
    indexParkingPaint(pave, id, spec.source_ids, stallBands(dividers, 'row-1', 'modeled_short_stay'));
    group.add(pave);
    const draw=(label,finish,a,b,w,lift)=>{
      const positions=[];
      drapedStrip(positions,a,b,w,terrain,lift,.01,true);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.computeVertexNormals();
      setGroundUV(geometry);
      const marking=new THREE.Mesh(geometry,finish);
      marking.name=label;
      marking.receiveShadow=true;
      paintGroup.add(marking);
    };
    for(let i=0;i<=count;i++){
      const t=i/count;
      const from=lerp(A,D,t), to=lerp(B,C,t);
      draw('LMU Drive · white edge of short-stay parking stall',white,from,to,.194,.136);
      draw('LMU Drive · green inner line of short-stay parking stall',green,from,to,.072,.142);
    }
    for(const [a,b] of [[A,D],[B,C]]){
      draw('LMU Drive · white parking-lane edge',white,a,b,.197,.137);
      draw('LMU Drive · green parking-lane line',green,a,b,.070,.144);
    }
    for(let i=0;i<count;i++){
      const t=(i+.20)/count;
      const a=lerp(A,D,t),b=lerp(B,C,t);
      const p=lerp(a,b,.72);
      const letter=signLettering('30 MIN',.62,.142,{color:'#f1efe4'});
      letter.name='LMU Drive · painted short-stay pavement lettering';
      letter.rotation.order='YXZ';
      letter.rotation.set(-Math.PI/2,Math.atan2(b[0]-a[0],b[1]-a[1])-Math.PI/2,0);
      letter.position.set(p[0],terrain.heightAt(...p)+.15,p[1]);
      paintGroup.add(letter);
    }
  }

  function block(name,finish,a,b,height,depth,lift){
    const center=lerp(a,b,.5), dx=b[0]-a[0],dz=b[1]-a[1];
    const part=new THREE.Mesh(geometry,finish);
    part.name=name;
    // The wall stands on the edge of the bank: its height follows the even sidewalk 1 m to the road side.
    const foot=terrain.heightAt(center[0]-dz/Math.hypot(dx,dz),center[1]+dx/Math.hypot(dx,dz));
    part.position.set(center[0],foot+lift+height/2,center[1]);
    part.rotation.y=-Math.atan2(dz,dx);
    part.scale.set(Math.hypot(dx,dz),height,depth);
    part.receiveShadow=part.castShadow=true;
    group.add(part);
    return part;
  }
  for(let i=1;i<spec.edge_wall_xz_m.length;i++){
    const a=spec.edge_wall_xz_m[i-1], b=spec.edge_wall_xz_m[i];
    const run=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const panels=Math.ceil(run/spec.wall_panel_length_m);
    for(let j=0;j<panels;j++){
      const start=lerp(a,b,j/panels),end=lerp(a,b,(j+1)/panels);
      const crown=.99+.14*Math.floor(j/3)/Math.max(1,panels/3);
      block('LMU Drive · precast roadside concrete panel',wall,start,end,crown+1,.26,-1).userData.walkBlocker=true;
      block('LMU Drive · pale roadside concrete wall cap',cap,start,end,.103,.337,crown-.038);
      const joint=lerp(start,end,.988);
      block('LMU Drive · formwork joint between wall panels',seam,joint,end,crown,.268,-.032);
    }
  }
}
