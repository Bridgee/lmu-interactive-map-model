import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { tintRing } from './campus-fields.js?v=b7a';
import { drapedStrip } from './campus-terrain.js?v=b7a';

const cube = new THREE.BoxGeometry(1,1,1);
const post = new THREE.CylinderGeometry(1,1,1,8);
const sphere = new THREE.SphereGeometry(1,8,6);
const canopy = new THREE.IcosahedronGeometry(1,1);
const finish = (color,roughness=.85) => new THREE.MeshStandardMaterial({color,roughness});
const lowWall=finish(0xd9d4c5);
const railing=finish(0xc6c2b5);
const metal=finish(0x4f5049,.74);
const wood=finish(0x8f6b55,.83);
const soil=groundMaterial('soil',0x9b795d);
const bark=finish(0x755347,.96);
const needles=finish(0x51634b,.99);
const bulbs=new THREE.MeshStandardMaterial({color:0xe6dec5,roughness:.60,emissive:0xffdfab});
bulbs.userData.nightGlow='evening';

function cobbles() {
  if(typeof document==='undefined') return groundMaterial('pavers',0xa9a098);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#666260';ctx.fillRect(0,0,256,256);
  const colors=['#9a9189','#aca19a','#948984','#a6988d','#a9a59e','#aaa09a','#938f88'];
  for(let z=0;z<8;z++) for(let x=0;x<8;x++){
    const a=x*32+1.0,b=z*32+1.0,c=30.0,r=6.2;
    ctx.fillStyle=colors[(x*5+z*7+x*z)%colors.length];
    ctx.beginPath();
    for(const [u,v] of [[r,0],[c-r,0],[c,r],[c,c-r],[c-r,c],[r,c],[0,c-r],[0,r]])ctx.lineTo(a+u,b+v);
    ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(224,217,206,.28)';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(a+r,b+1);ctx.lineTo(a+c-r,b+1);ctx.lineTo(a+c-1,b+r);ctx.stroke();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.setScalar(1/1.68);
  texture.anisotropy=4;
  return new THREE.MeshStandardMaterial({map:texture,roughness:.97});
}

function part(group,name,shape,material,[x,y,z],[w,h,d]) {
  const mesh=new THREE.Mesh(shape,material);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow=h>.14;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function bar(group,name,material,a,b,size) {
  const p=new THREE.Vector3(...a), q=new THREE.Vector3(...b);
  const delta=q.clone().sub(p);
  const mesh=part(group,name,cube,material,p.lerp(q,.5).toArray(),[size,size,delta.length()]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());
}

export function addLionsDenWalk(data,layout) {
  if(!layout||!data.route_endpoints?.walk||data.route_endpoints.walk.some(({id})=>id===layout.endpoint.id))return;
  const approach=data.highways.find(({id})=>id==='way/816110993');
  if(!approach||!approach.osm_node_ids.includes(layout.anchor))return;
  const node=approach.osm_node_ids.indexOf(layout.anchor);
  const points=[approach.centerline_xz_m[node],...layout.walk_xz_m];
  const nodes=[layout.anchor,...layout.walk_xz_m.map((_,i)=>'lmu/lions-den-court/'+i)];
  data.highways.push({id:'lmu/lions-den-court',name:'Lion’s Den courtyard',highway:'footway',
    pedestrian_candidate:true,vehicle_candidate:false,surface:'paving_stones',width:'1.8',
    authored_pavement:true,centerline_xz_m:points,osm_node_ids:nodes});
  data.route_endpoints.walk.push({...layout.endpoint,node:nodes.at(-1)});
}

export function buildLionsDenCourtyard(terrain,layout) {
  const group=new THREE.Group();
  group.name='Lion’s Den · north courtyard, seating and string lights';
  const y=(x,z)=>terrain.heightAt(x,z)+.205;
  const [west,north,east,south]=layout.patio_xz_m;
  const paving=new THREE.PlaneGeometry(east-west,south-north,20,10)
    .rotateX(-Math.PI/2).translate((east+west)/2,0,(north+south)/2);
  const points=paving.attributes.position;
  for(let i=0;i<points.count;i++)points.setY(i,y(points.getX(i),points.getZ(i)));
  paving.computeVertexNormals();
  setGroundUV(paving);
  const pavement=new THREE.Mesh(paving,cobbles());
  pavement.name='Lion’s Den · courtyard unit pavers';
  pavement.receiveShadow=true;
  group.add(pavement);
  const [first,second]=layout.walk_xz_m;
  const connector=[];
  drapedStrip(connector,first,second,1.84,terrain,.201);
  const seam=new THREE.BufferGeometry();
  seam.setAttribute('position',new THREE.Float32BufferAttribute(connector,3));
  seam.computeVertexNormals();
  setGroundUV(seam);
  const link=new THREE.Mesh(seam,groundMaterial('concrete',0xc1b7a6));
  link.receiveShadow=true;
  link.name='Lion’s Den · west concrete courtyard connector';
  group.add(link);
  const mulch=tintRing(layout.mulch_xz_m,[],terrain,.062,soil,'Mulch beneath the mature grove');
  setGroundUV(mulch.geometry);
  mulch.receiveShadow=true;
  group.add(mulch);

  const treeGroup=new THREE.Group();
  treeGroup.name='Malone garden · forked shade trees';
  group.add(treeGroup);
  for(const [t,[x,z,height,wide]] of layout.shade_trees.entries()){
    const ground=terrain.heightAt(x,z)+.042;
    const trunkBase=[x,ground,z], fork=[x+.28,ground+height*.29,z+.37];
    branch(trunkBase,fork,.36);
    for(let k=0;k<5;k++){
      const a=k*2.4+t*.9;
      const dx=Math.cos(a),dz=Math.sin(a);
      const elbow=[fork[0]+dx*wide*.31,ground+height*(.48+.035*(k%2)),fork[2]+dz*wide*.27];
      const tip=[elbow[0]+dx*wide*.56,ground+height*(.70+.06*(k%3)),elbow[2]+dz*wide*.47];
      branch(fork,elbow,.19-k*.014);
      branch(elbow,tip,.109-k*.012);
      for(let j=0;j<5;j++){
        const phase=a+j*1.82;
        const crown=part(treeGroup,'Irregular evergreen crown',canopy,needles,
          [tip[0]+Math.cos(phase)*wide*.28,tip[1]+wide*(.06+.095*(j%3)),tip[2]+Math.sin(phase)*wide*.29],
          [wide*(.29+.036*(j%3)),wide*(.17+.049*(j%2)),wide*.285]);
        crown.rotation.y=phase;
      }
    }
  }
  function branch(start,end,width){
    const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end),axis=b.clone().sub(a);
    const timber=part(treeGroup,'Forked shade tree branch',post,bark,a.lerp(b,.5).toArray(),[width,axis.length(),width]);
    timber.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  }

  for(const [x1,z1,x2,z2] of layout.walls){
    const height=.47, x=(x1+x2)/2,z=(z1+z2)/2;
    const wall=part(group,'Low off-white courtyard wall',cube,lowWall,[x,y(x,z)+height/2,z],
      [Math.hypot(x2-x1,z2-z1),height,.21]);
    wall.rotation.y=-Math.atan2(z2-z1,x2-x1);
  }
  const [lx,z1,z2]=layout.lattice;
  const startY=y(lx,(z1+z2)/2)+.49, span=z2-z1;
  for(const z of [z1,(z1+z2)/2,z2]) part(group,'Lattice corner post',cube,railing,[lx,startY+.39,z],[.11,.8,.11]);
  for(const h of [0,.77]) bar(group,'Lattice frame',railing,[lx,startY+h,z1],[lx,startY+h,z2],.081);
  for(const direction of [-1,1]){
    for(let k=-4;k<=Math.ceil((span+.4)/.16);k++){
      const z=z1+.16*k, end=z+.76*direction;
      const lo=Math.max(0,Math.min((z1-z)/(.76*direction),(z2-z)/(.76*direction)));
      const hi=Math.min(1,Math.max((z1-z)/(.76*direction),(z2-z)/(.76*direction)));
      if(hi-lo<.04)continue;
      bar(group,'Diagonal wooden lattice',railing,[lx,startY+lo*.77,THREE.MathUtils.lerp(z,end,lo)],
        [lx,startY+hi*.77,THREE.MathUtils.lerp(z,end,hi)],.028);
    }
  }

  for(const [x,z,w,d] of layout.tables) {
    const grade=y(x,z);
    for(let i=0;i<6;i++){
      part(group,'Slatted wood table surface',cube,wood,[x,grade+.76,z+d*((i+.5)/6-.5)],[w,.056,d/6-.011]);
    }
    for(const dx of [-w*.41,w*.41]) for(const dz of [-d*.38,d*.38]){
      part(group,'Outdoor table steel leg',cube,metal,[x+dx,grade+.366,z+dz],[.045,.728,.045]);
    }
    for(const side of [-1,1]) for(const dx of [-w*.24,w*.24]){
      const cx=x+dx,cz=z+side*(d/2+.48);
      for(let l=-1;l<=1;l++){
        part(group,'Outdoor chair wood seat',cube,wood,[cx,grade+.43,cz+l*.114],[.39,.041,.106]);
        part(group,'Outdoor chair slatted back',cube,wood,[cx,grade+.60+(l+1)*.082,cz+side*.173],[.396,.064,.04]);
      }
      for(const lx of [-.164,.164]) for(const lz of [-.155,.155]){
        part(group,'Outdoor chair metal leg',cube,metal,[cx+lx,grade+.22,cz+lz],[.035,.44,.035]);
      }
    }
  }

  for(const [x,z] of layout.light_posts) {
    part(group,'Black string-light post',post,metal,[x,y(x,z)+1.52,z],[.035,3.04,.035]);
  }
  const cables=[];
  for(const [ax,az,bx,bz] of layout.light_spans){
    const low=y(ax,az)+3.04, high=y(bx,bz)+3.18;
    const parts=Math.ceil(Math.hypot(bx-ax,bz-az)/.53);
    const position=(f)=>[THREE.MathUtils.lerp(ax,bx,f),THREE.MathUtils.lerp(low,high,f)-.36*4*f*(1-f),THREE.MathUtils.lerp(az,bz,f)];
    for(let k=0;k<parts;k++){
      const t=k/parts;
      const [x,h,z]=position(t);
      cables.push(x,h,z,...position((k+1)/parts));
      if(k%3===1){
        part(group,'Small suspended patio bulb',sphere,bulbs,[x,h-.064,z],[.037,.055,.037]);
      }
    }
  }
  const cableGeometry=new THREE.BufferGeometry();
  cableGeometry.setAttribute('position',new THREE.Float32BufferAttribute(cables,3));
  const cable=new THREE.LineSegments(cableGeometry,new THREE.LineBasicMaterial({color:0x302e29}));
  cable.name='Catenary strings across the courtyard';
  group.add(cable);
  return group;
}
