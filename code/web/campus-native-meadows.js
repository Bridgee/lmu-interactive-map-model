import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b8a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { addTrees } from './landscape.js?v=b8a';

const shade = (color) => new THREE.MeshStandardMaterial({color,roughness:.95,side:THREE.DoubleSide});
const bark = shade(0x736b55);
const canopy = shade(0x52683d);
const silvery = shade(0x82926d);
const stem = shade(0x667f4a);
const graySteel = shade(0x3d4946);
const tileRed = shade(0x945345);
const feederRed = shade(0xab4e39);
const feederYellow = shade(0xc0a94c);
const timber = shade(0x776343);
const sandstone = shade(0xbeb4a2);
const water = new THREE.MeshStandardMaterial({color:0x778b80,roughness:.29,metalness:.07});
const feederGlass = new THREE.MeshStandardMaterial({
  color:0xc6d2c3,roughness:.41,opacity:.52,transparent:true,depthWrite:false,
});
const box = new THREE.BoxGeometry(1,1,1);
const round = new THREE.CylinderGeometry(1,1,1,14);
const sphere = new THREE.IcosahedronGeometry(1,2);
const rock = new THREE.IcosahedronGeometry(1,0);
const up = new THREE.Vector3(0,1,0);
const SOLID_WALK_LIFT = 0.192;

function mesh(parent,name,geometry,finish,x,y,z,w,h,d) {
  const part = new THREE.Mesh(geometry,finish);
  part.name=name;
  part.position.set(x,y,z);
  part.scale.set(w,h,d);
  part.castShadow=h>.24; part.receiveShadow=true;
  parent.add(part);
  return part;
}

function stemBetween(parent,name,finish,a,b,bottom,top=bottom*.8) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
  const vector = q.clone().sub(p);
  const part = new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,vector.length(),8),finish);
  part.name=name;
  part.quaternion.setFromUnitVectors(up,vector.normalize());
  part.position.copy(p).lerp(q,.5);
  part.castShadow = part.receiveShadow = true;
  parent.add(part);
  return part;
}

function surface(parent,name,geometry,material) {
  const part = new THREE.Mesh(geometry,material);
  part.name=name;
  part.receiveShadow=true;
  parent.add(part);
  return part;
}

function layer(parent,name,ring,terrain,lift,material) {
  const part=tintRing(ring,[],terrain,lift,material,name);
  setGroundUV(part.geometry);
  parent.add(part);
}

function trace(parent,name,points,width,terrain,lift,material) {
  const positions=[];
  for(let i=1;i<points.length;i++) drapedStrip(positions,points[i-1],points[i],width,terrain,lift);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  if (material.map) setGroundUV(geometry);
  surface(parent,name,geometry,material);
}

function litterFinish() {
  const material = groundMaterial('soil',0x887358);
  if (typeof document === 'undefined') return material;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const context=canvas.getContext('2d');
  context.fillStyle='#776449';
  context.fillRect(0,0,128,128);
  const colors=['#81664d','#9d835d','#b59a72','#5e503c','#8d7759','#a18568','#6b5943'];
  for(let i=0;i<1050;i++){
    const x=(i*53.1+6.7*i*i)%128, y=(i*19.3+8.1*i*i)%128;
    context.fillStyle=colors[i%colors.length];
    context.save();
    context.translate(x,y);
    context.rotate(i*2.4);
    context.fillRect(-.5,-.5,1.2+(i%9)*.38,.52+(i%7)*.17);
    context.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.setScalar(1/.91);
  texture.anisotropy=4;
  material.color.setHex(0xffffff);
  material.map=texture;
  return material;
}

function oak(group, terrain, [x,z,height,[wide,deep],heading]) {
  const y=terrain.heightAt(x,z);
  const yaw=THREE.MathUtils.degToRad(heading);
  const bend = (dx,h,dz) => [x+dx*Math.cos(yaw)+dz*Math.sin(yaw),y+h,z-dx*Math.sin(yaw)+dz*Math.cos(yaw)];
  const knot=bend(.17,height*.24,-.09);
  stemBetween(group,'Twin Oaks · forked coast live oak trunk',bark,bend(0,0,0),knot,.34,.23);
  const mass=new THREE.InstancedMesh(sphere,canopy,18);
  mass.name='Twin Oaks · spreading dark evergreen crown';
  const pose=new THREE.Object3D(), tint=new THREE.Color();
  const anchors=[
    [-wide*.64,height*.63,deep*.12],[wide*.50,height*.61,-deep*.24],[wide*.15,height*.68,deep*.58],
    [wide*.24,height*.66,-deep*.62],[-wide*.22,height*.76,-deep*.19],[wide*.57,height*.66,deep*.26],
  ];
  anchors.forEach(([dx,h,dz],i)=>{
    const elbow=bend(dx*.47,(h+height*.24)/2,dz*.55);
    stemBetween(group,'Twin Oaks · spreading branch',bark,knot,elbow,.15-i*.008,.097);
    stemBetween(group,'Twin Oaks · thinner canopy branch',bark,elbow,bend(dx,h,dz),.099,.038);
    for(let j=0;j<3;j++){
      const k=i*3+j;
      const angle=yaw+k*1.43;
      pose.position.fromArray(bend(dx+Math.sin(angle)*wide*.21,h+height*.082*(j-1),dz+Math.cos(angle)*deep*.19));
      pose.scale.set(wide*(.35+.096*Math.sin(k*1.12)**2),height*(.131+.029*Math.sin(k*2.63)**2),deep*.43);
      pose.rotation.y=angle;
      pose.updateMatrix();
      mass.setMatrixAt(k,pose.matrix);
      mass.setColorAt(k,tint.setScalar(.69+.30*Math.cos(k*.91)**2));
    }
  });
  mass.castShadow=mass.receiveShadow=true;
  group.add(mass);
}

function shrubGroups(parent,terrain,entries) {
  const groups = new THREE.InstancedMesh(sphere,silvery,entries.length*3);
  const pose=new THREE.Object3D(), tint=new THREE.Color();
  groups.name='Native yards · dispersed low shrubs';
  entries.forEach(([x,z,h,r],i)=>{
    const base=terrain.heightAt(x,z)+.08;
    for(let t=0;t<3;t++){
      const angle=i*2.311+t*2.0944;
      pose.position.set(x+Math.sin(angle)*r*.43,base+h*.61,z+Math.cos(angle)*r*.47);
      pose.scale.set(r*.63,h*.60,r*.55);
      pose.rotation.y=angle;
      pose.updateMatrix();
      groups.setMatrixAt(i*3+t,pose.matrix);
      groups.setColorAt(i*3+t,tint.setScalar(.59+.38*Math.cos((i+t)*3.41)**2));
    }
  });
  groups.castShadow=groups.receiveShadow=true;
  parent.add(groups);
}

function milkweed(parent,terr,plants) {
  const leaves=[];
  for(const [index,[x,z,h]] of plants.entries()){
    const y=terr.heightAt(x,z)+.095;
    const a=[x,y,z],b=[x+.029,y+h,z-.04];
    stemBetween(parent,'Twin Oaks · Narrowleaf milkweed stem',stem,a,b,.012,.007);
    for(let i=0;i<13;i++){
      const yaw=(i+index)*2.39;
      const t=(i+4)/19, radius=.128+.042*Math.cos(i*2.31);
      const from = new THREE.Vector3(x+.029*t,y+t*h,z-.04*t);
      const right = new THREE.Vector3(Math.cos(yaw),.29,Math.sin(yaw));
      const normal = up.clone().cross(right).normalize();
      const points = [
        from.toArray(),
        from.clone().addScaledVector(right,radius*.45).addScaledVector(normal,.019).toArray(),
        from.clone().addScaledVector(right,radius).toArray(),
        from.clone().addScaledVector(right,radius*.45).addScaledVector(normal,-.019).toArray(),
      ];
      for (const j of [0,1,2,0,2,3]) leaves.push(...points[j]);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(leaves,3));
  geometry.computeVertexNormals();
  surface(parent,'Twin Oaks · narrowleaf milkweed foliage',geometry,stem);
}

function edging(group,terrain,chain) {
  for(let i=1;i<chain.length;i++){
    const [x,z]=chain[i-1], [u,v]=chain[i];
    const count=Math.ceil(Math.hypot(u-x,v-z)/.32);
    for(let k=0;k<count;k++){
      const t=(k+.33)/count, a=THREE.MathUtils.lerp(x,u,t), b=THREE.MathUtils.lerp(z,v,t);
      const h=.095+.06*Math.cos(k*3.1+i)**2;
      const stone=mesh(group,'Twin Oaks · irregular stone planting border',rock,sandstone,
        a,terrain.heightAt(a,b)+h+.088,b,.16+.09*Math.sin(k+i)**2,h,.123);
      stone.rotation.y=(i+k)*2.142;
    }
  }
}

function picnic(group,terrain,[x,z,heading]){
  const structure=new THREE.Group();
  structure.name='Twin Oaks · wood-and-steel picnic table';
  structure.position.set(x,terrain.heightAt(x,z)+.092,z);
  structure.rotation.y=THREE.MathUtils.degToRad(heading);
  group.add(structure);
  for (const a of [-.71,-.36,0,.36,.71]) {
    mesh(structure,'Picnic table · wood top',box,timber,a*.55,.79,0,.167,.052,1.65);
  }
  for (const side of [-1,1]){
    mesh(structure,'Picnic table · seat plank',box,timber,side*.65,.44,0,.243,.055,1.65);
    for (const b of [-.56,.56]) stemBetween(structure,'Picnic table · steel leg',graySteel,
      [side*.66,0,b],[side*.36,.76,b],.033,.031);
  }
}

function curvedHook(parent,name,points,radius) {
  const line=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)));
  const part=new THREE.Mesh(new THREE.TubeGeometry(line,15,radius,6),graySteel);
  part.name=name;
  part.castShadow=part.receiveShadow=true;
  parent.add(part);
}

function feederStation(group,terrain,layout) {
  const [x,z]=layout.feeders_xz_m;
  const y=terrain.heightAt(x,z)+.12;
  const station=new THREE.Group();
  station.name='RAX Meadow · steel bird feeding stand';
  station.position.set(x,y,z);
  group.add(station);
  mesh(station,'RAX feeder · tubular pole',round,graySteel,0,.99,0,.019,1.98,.019);
  mesh(station,'RAX feeder · charcoal squirrel baffle',new THREE.CylinderGeometry(.056,.115,.245,14),
    graySteel,0,.80,0,1,1,1);
  const feeders=[
    [ 1,.43,-.15,1.70,feederRed],[ 1,.34,.23,1.46,feederYellow],
    [-1,.38,.10,1.38,feederRed],[-1,.30,-.25,1.63,feederRed],
  ];
  for (const [side,extent,v,h,cover] of feeders) {
    const u=extent*side;
    curvedHook(station,'RAX feeder · curved metal hook',[[0,h-.20,0],[u*.28,h+.34,v*.43],
      [u*.75,h+.29,v*.83],[u,h+.115,v],[u,h+.082,v]],.009);
    mesh(station,'RAX feeder · colored roof',new THREE.ConeGeometry(1,1,15),cover,u,h-.013,v,.106,.095,.106);
    mesh(station,'RAX feeder · clear feed chamber',round,feederGlass,u,h-.118,v,.056,.13,.056);
    mesh(station,'RAX feeder · feeding tray',round,cover,u,h-.192,v,.082,.027,.082);
  }
  const [u,v]=layout.birdbath_xz_m;
  const at=terrain.heightAt(u,v)+.10;
  for(const angle of [0,2.0944,4.1888]){
    const [a,b]=[Math.cos(angle),Math.sin(angle)];
    stemBetween(group,'RAX birdbath · tripod leg',graySteel,[u+a*.16,at,v+b*.16],
      [u+a*.115,at+.73,v+b*.115],.012);
  }
  const basinGeometry=new THREE.LatheGeometry([
    new THREE.Vector2(0,0),new THREE.Vector2(.054,.004),new THREE.Vector2(.15,.023),new THREE.Vector2(.249,.082),
    new THREE.Vector2(.249,.111),new THREE.Vector2(.232,.111),new THREE.Vector2(.213,.086),
    new THREE.Vector2(.129,.038),new THREE.Vector2(0,.034),
  ],34);
  mesh(group,'RAX Meadow · shallow terracotta birdbath',basinGeometry,tileRed,u,at+.72,v,1,1,1);
  mesh(group,'RAX birdbath · still shallow water',round,water,u,at+.783,v,.18,.012,.18);
  for (const a of layout.window_feeders) {
    const wall=layout.feeder_wall_z_m,x=a,z=wall+.16, y=terrain.heightAt(x,z)+1.72;
    stemBetween(group,'Research Annex · hanger for hummingbird feeder',graySteel,
      [x,y+.22,wall],[x,y+.16,z],.009);
    mesh(group,'Research Annex · feeder reservoir',round,feederGlass,x,y+.068,z,.049,.14,.048);
    mesh(group,'Research Annex · feeder base',round,feederRed,x,y-.015,z,.071,.046,.071);
  }
}

export function addNativeMeadowRoutes(data, layout) {
  if (!layout || !data.route_endpoints?.walk) return;
  for (const path of [layout.twin_oaks.walk,layout.rax.west_walk]){
    if (data.route_endpoints.walk.some(({id})=>id===path.id)) continue;
    const node = data.highways.find(way=>way.pedestrian_candidate && way.osm_node_ids.includes(path.start_node));
    if (!node) continue;
    const [first,...rest]=path.points_xz_m;
    const original=node.centerline_xz_m[node.osm_node_ids.indexOf(path.start_node)];
    if (Math.hypot(first[0]-original[0],first[1]-original[1])>.025) continue;
    const id='lmu/'+path.id;
    const nodes=[path.start_node,...rest.map((_,i)=>id+'/'+(i+1))];
    data.highways.push({id,name:path.label,highway:'footway',footway:'sidewalk',surface:path.finish,
      width:String(path.width_m),pedestrian_candidate:true,centerline_xz_m:[original,...rest],osm_node_ids:nodes,
      reference_alignment:layout.source_ids});
    data.route_endpoints.walk.push({id:path.id,label:path.label,node:nodes.at(-1)});
  }
}

export function buildNativeMeadows(terrain,layout) {
  const group=new THREE.Group(), vegetation=new THREE.Group();
  group.name='Research Annex and Twin Oaks · outdoor garden paths and fixtures';
  vegetation.name='Native meadows · mature trees and low plantings';
  const {twin_oaks:twin,rax}=layout;
  const litter=litterFinish();
  const concrete=groundMaterial('concrete',0xc5bcac);
  const decomposed=groundMaterial('gravel',0xa79b7c);
  const soil=groundMaterial('soil',0x91816b);
  for (const ring of [twin.ground_cover_xz_m,twin.east_bed_xz_m,rax.footprint_xz_m,rax.side_bed_xz_m]){
    layer(vegetation,'Native gardens · mulch, bare earth and leaf litter',ring,terrain,.115,litter);
  }
  for(const [name,path,width,material,offset] of [
    ['Twin Oaks · concrete along North Hall',twin.walk.points_xz_m,twin.walk.width_m,concrete,SOLID_WALK_LIFT],
    ['Twin Oaks · decomposed granite cart path',twin.dg_walk_xz_m,1.48,decomposed,.157],
    ['Twin Oaks · concrete before the theatre door',[[31.3,twin.entry.xz_m[1]],twin.entry.xz_m],twin.entry.width_m,concrete,SOLID_WALK_LIFT],
    ['RAX Meadow · narrow concrete approach',rax.west_walk.points_xz_m,rax.west_walk.width_m,concrete,SOLID_WALK_LIFT],
    ['RAX Meadow · hummingbird alley concrete',rax.alley_walk_xz_m,1.48,concrete,.188],
  ]) trace(group,name,path,width,terrain,offset,material);
  const borders = [twin.stone_edge_xz_m, [[22.3,-93.2],[25.31,-92.55],[28.90,-91.92]]];
  borders.forEach(chain=>edging(group,terrain,chain));
  twin.oaks.forEach(entry=>oak(vegetation,terrain,entry));
  addTrees(vegetation,rax.trees.map(([x,z,h,r])=>({
    xz_m:[x,z],height_m:h,radius_m:r,form:'broadleaf',ground_m:terrain.heightAt(x,z),
  })),canopy);
  shrubGroups(vegetation,terrain,[...twin.shrubs,...rax.mulch_plants]);
  milkweed(vegetation,terrain,twin.milkweed);
  picnic(group,terrain,twin.picnic_table);
  feederStation(group,terrain,rax);
  const edge=rax.footprint_xz_m;
  trace(vegetation,'RAX Meadow · exposed soil edge',edge,.043,terrain,.117,soil);
  return {group,vegetation};
}

export function finishNorthHallTheatre(group,spec,ground) {
  if (!spec) return;
  const [x,z]=spec.xz_m;
  const y=ground(x,z)+.11;
  const blue=shade(0x3d526c), frame=shade(0x423e37), glass=shade(0x415558);
  const w=spec.width_m;
  const height=spec.cover_y_m;
  const ridge=x-.018, edge=x-spec.projection_m;
  const points=[
    [ridge,y+height+.53,z-w/2],[ridge,y+height+.53,z+w/2],
    [edge,y+height,z-w/2],[edge,y+height,z+w/2],
    [ridge,y+height,z-w/2],[ridge,y+height,z+w/2],
  ];
  const geo=new THREE.BufferGeometry();
  const faces=[0,2,1,1,2,3,4,2,0,1,3,5,2,4,3,3,4,5];
  geo.setAttribute('position',new THREE.Float32BufferAttribute(faces.flatMap(index=>points[index]),3));
  geo.computeVertexNormals();
  const awning=surface(group,'North Hall · small blue theatre awning',geo,blue);
  awning.castShadow=true;
  mesh(group,'North Hall · dark theatre door frame',box,frame,x-.068,y+1.12,z,.14,2.31,1.43);
  for(const offset of [-.328,.328]){
    mesh(group,'North Hall · theatre door glazing',box,glass,x-.15,y+1.17,z+offset,.038,2.05,.604);
    mesh(group,'North Hall · glazed door cross rail',box,frame,x-.177,y+1.14,z+offset,.021,.062,.61);
  }
  mesh(group,'North Hall · theatre notice case',box,frame,x-.077,y+1.62,z+1.42,.144,.64,.86);
  mesh(group,'North Hall · notice case glass',box,glass,x-.156,y+1.62,z+1.42,.034,.55,.78);
}
