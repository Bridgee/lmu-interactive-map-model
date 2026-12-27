import * as THREE from './vendor/three/three.module.min.js';
import { mappedStairProfile } from './campus-stairs.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { tintRing } from './campus-fields.js?v=b8a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { addTrees } from './landscape.js?v=b8a';

const box = new THREE.BoxGeometry(1,1,1);
const round = new THREE.CylinderGeometry(1,1,1,10);
const boulder = new THREE.IcosahedronGeometry(1,0);
const surface = {
  concrete:groundMaterial('concrete',0xc9c3b1),
  pavers:groundMaterial('pavers',0xbcb4a3),
  soil:groundMaterial('soil',0x71624d),
  grass:groundMaterial('grass',0x798d56),
  curb:new THREE.MeshStandardMaterial({color:0xada99c,roughness:.9}),
  rock:new THREE.MeshStandardMaterial({color:0x69645b,roughness:1}),
  steel:new THREE.MeshStandardMaterial({color:0x7b817a,roughness:.54,metalness:.21}),
  light:new THREE.MeshStandardMaterial({color:0xf1e3ba,roughness:.51,emissive:0xddc392,emissiveIntensity:.11}),
  foliage:new THREE.MeshStandardMaterial({color:0x627c48,roughness:.98}),
  low:new THREE.MeshStandardMaterial({color:0x6d7d4d,roughness:.99}),
};
const pavementLift=.127;

export function applyArcOfTimeSurvey(data,layout) {
  if (!layout || !data.route_endpoints?.walk || data.route_endpoints.walk.some(({id})=>id===layout.end.id)) return;
  const visible = new Map(layout.lines.map(({id,width_m})=>[id,width_m]));
  const positions = new Map(Object.entries(layout.node_positions).map(([id,point])=>[Number(id),point]));
  for (const way of data.highways) {
    if(visible.has(way.id)) { way.authored_pavement=true; way.model_width_m=visible.get(way.id); }
    way.osm_node_ids.forEach((node,i)=>{
      if(positions.has(node)) way.centerline_xz_m[i]=positions.get(node);
    });
  }
  data.route_endpoints.walk.push(layout.end);
}

// East edge of the curved walk at a given z, so that the bed beside Life Sciences ends where the paving does
export function arcWalkEastEdge(highways) {
  const way=highways.find(({id})=>id==='way/816941928');
  if (!way?.model_width_m) return null;
  const line=[...way.centerline_xz_m].sort((a,b)=>a[1]-b[1]);
  return (z)=>{
    const i=THREE.MathUtils.clamp(line.findIndex(([,end])=>end>=z),1,line.length-1), [a,b]=[line[i-1],line[i]];
    const slope=(b[0]-a[0])/(b[1]-a[1]);
    return a[0]+slope*(z-a[1])+way.model_width_m/2*Math.hypot(1,slope);
  };
}

export function gradeArcOfTimeStair(layout, datum) {
  if (!layout || !Number.isFinite(datum)) return null;
  const { ground_profile_z_elevation_m:profile, span_x_m:[west,east] }=layout.steps;
  return (x,z,elevation)=>{
    const offset=Math.max(west-x,x-east,0);
    if(offset>.45||z<=profile[0][0]||z>=profile.at(-1)[0]) return elevation;
    const index=profile.findIndex(([position])=>position>=z);
    const [a,h1]=profile[index-1], [b,h2]=profile[index];
    const localElevation=THREE.MathUtils.lerp(h1,h2,(z-a)/(b-a))-datum;
    const edge=Math.min(z-profile[0][0],profile.at(-1)[0]-z);
    const weight=(1-THREE.MathUtils.smoothstep(offset,0,.45))*THREE.MathUtils.smoothstep(edge,0,1.4);
    return THREE.MathUtils.lerp(elevation,localElevation,weight);
  };
}

function stairGround(terrain,layout) {
  const survey=gradeArcOfTimeStair(layout,terrain.referenceElevation);
  return {heightAt:(x,z)=>survey(x,z,terrain.heightAt(x,z))+pavementLift-.25};
}

// Count the bottom landing as a surface: one more level than there are risers.
const treadCount = layout => layout.steps.count + 1;

export function arcOfTimeStairs(data,terrain,layout) {
  if (!layout) return [];
  const way = data.highways.find(({id})=>id===layout.steps.way);
  if (!way) return [];
  const profile=mappedStairProfile(way,stairGround(terrain,layout),treadCount(layout));
  return profile?[{way_id:way.id,profile}]:[];
}

function part(parent, name, shape, material, x, y, z, wide, high, deep) {
  const object=new THREE.Mesh(shape,material);
  object.name=name;
  object.position.set(x,y,z);
  object.scale.set(wide,high,deep);
  object.castShadow=high>.15;
  object.receiveShadow=true;
  parent.add(object);
  return object;
}

function strip(parent,name,lines,width,terrain,lift,material) {
  const vertices=[];
  for(const path of lines) for(let i=1;i<path.length;i++) {
    drapedStrip(vertices,path[i-1],path[i],width,terrain,lift);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  if (material.map) setGroundUV(geometry);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  if (width>.5) mesh.userData.walkFinish=mesh.userData.gradeSupport=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
}

function shoulder(points,offset) {
  return points.map(([x,z],i)=>{
    const before=points[Math.max(0,i-1)], after=points[Math.min(i+1,points.length-1)];
    const dx=after[0]-before[0], dz=after[1]-before[1];
    const length=Math.hypot(dx,dz);
    return [x+dz/length*offset,z-dx/length*offset];
  });
}

// The steps run without a break from the planting bed to the low wall beside the Life Sciences ramp
function addWideSteps(group,{count,run,rise,elevation,pointAt},layout,terrain) {
  const [west,east]=layout.steps.span_x_m, middle=(west+east)/2, name='Arc of Time · wide concrete steps';
  for (let i=0;i<count;i++) {
    const {z}=pointAt((i+.5)*run);
    const step=part(group,name,box,surface.concrete,middle,elevation(i)-(rise+.3)/2,z,east-west,rise+.3,run+.02);
    step.userData.walkSurface=step.userData.walkStair=true;
  }
  const foot=pointAt(run*.8).z, head=pointAt(run*(count-.6)).z, low=elevation(0)+.92, high=elevation(count-1)+.92;
  for (const x of [west+.12,-137.55,east-.12]) {
    for (const [z,y] of [[foot,low],[head,high]]) part(group,name+' · handrail post',round,surface.steel,x,y-.46,z,.024,.92,.024);
    const rail=part(group,name+' · handrail',round,surface.steel,x,(low+high)/2,(foot+head)/2,.024,Math.hypot(high-low,head-foot)+.3,.024);
    rail.rotation.x=Math.sign(head-foot)*Math.atan2(Math.abs(head-foot),high-low);
  }
  // Paving between the walk, the wall and the bed, level with the walk
  for (const [x1,z1,x2,z2] of [[-137.66,-42.3,east,-22.2],[-137.66,-19.85,east,-15.8],[west,-28.2,-140.55,-22.2],[west,-19.85,-140.55,-15.8],...(layout.plaza_paving_xz_m ? [layout.plaza_paving_xz_m,layout.plaza_paving_2_xz_m] : [])])
    for (let z=z1;z<z2-.01;z+=1.6) {
      const pad=tintRing([[x1,z],[x1,Math.min(z+1.6,z2)],[x2,Math.min(z+1.6,z2)],[x2,z]],[],terrain,pavementLift-.004,surface.concrete,'Arc of Time · paving beside the walk');
      setGroundUV(pad.geometry); pad.receiveShadow=true; pad.userData.walkFinish=pad.userData.gradeSupport=true; group.add(pad);
    }
}

export function buildArcOfTime(terrain,data,layout) {
  const group=new THREE.Group(), vegetation=new THREE.Group();
  group.name='Arc of Time · curved path, wide steps and garden edges';
  vegetation.name='Arc of Time · trees and gardens beside Seaver';
  const steps = data.highways.find(({id})=>id===layout.steps.way);
  if (steps) addWideSteps(group,mappedStairProfile(steps,stairGround(terrain,layout),treadCount(layout)),layout,terrain);
  for(const entry of layout.lines) {
    if(entry.id===layout.steps.way) continue;
    const way=data.highways.find(({id})=>id===entry.id);
    if(!way) continue;
    // A skew strip stopped short of the concrete on both sides of this
    // junction. Flare the landing to the transverse walk, retaining its OD.
    if (entry.finish === 'pavers' && way.osm_node_ids.at(-1) === layout.end.node) {
      const [[x,z],[u,v]] = way.centerline_xz_m;
      const h = entry.width_m/2;
      const pad = tintRing([[x-h,z],[x-h,v],[u+h,v],[u+h,z]],[],terrain,pavementLift,
        surface.pavers,'Arc of Time · Foley crossing landing');
      pad.userData.gradeSupport = true;
      pad.userData.wayIds = [entry.id];
      group.add(pad);
      continue;
    }
    strip(group,'Arc of Time · '+entry.finish,[way.centerline_xz_m],entry.width_m,terrain,pavementLift,surface[entry.finish]);
    const offset=entry.width_m/2+.015;
    const edges=[shoulder(way.centerline_xz_m,offset),shoulder(way.centerline_xz_m,-offset)];
    strip(group,'Arc of Time · narrow stone edging',edges,.105,terrain,.143,surface.curb);
  }
  for(const {ring_xz_m:points,finish} of layout.beds) {
    const bed=tintRing(points,[],terrain,.078,surface[finish],`Arc of Time · ${finish} pocket`);
    setGroundUV(bed.geometry);
    bed.receiveShadow=true;
    vegetation.add(bed);
  }
  const flowers=new THREE.InstancedMesh(boulder,surface.low,layout.low_planting.length);
  flowers.name='Arc of Time · low tufts along the walk';
  const pose=new THREE.Object3D(), tint=new THREE.Color();
  for(const [i,[x,z,r,h]] of layout.low_planting.entries()){
    pose.position.set(x,terrain.heightAt(x,z)+h*.31,z);
    pose.rotation.y=i*2.39996;
    pose.scale.set(r,h*.57,r*.77);
    pose.updateMatrix();
    flowers.setMatrixAt(i,pose.matrix);
    flowers.setColorAt(i,tint.setScalar(.65+(i%5)*.078));
  }
  flowers.receiveShadow=true;
  vegetation.add(flowers);
  addTrees(vegetation,layout.trees.map(([form,x,z,height,radius])=>({
    xz_m:[x,z],ground_m:terrain.heightAt(x,z)+.067,height_m:height,radius_m:radius,form,
  })),surface.foliage);

  for(const [i,[x,z,width,height]] of layout.boulders.entries()){
    const stone=part(group,'Arc of Time · dark stone cluster',boulder,surface.rock,x,terrain.heightAt(x,z)+height*.26,z,width,height,width*.78);
    stone.rotation.set(.1*i,i*1.32,.14*Math.sin(i*2));
  }
  for(const [x,z] of layout.lamps_xz_m){
    const y=terrain.heightAt(x,z), height=2.83;
    part(group,'Arc of Time · tapered metal path lamp',round,surface.steel,x,y+height/2,z,.039,height,.039);
    part(group,'Arc of Time · pale lamp diffuser',round,surface.light,x,y+height+.116,z,.119,.232,.119);
    part(group,'Arc of Time · lamp hood',round,surface.steel,x,y+height+.261,z,.173,.053,.173);
  }
  return {group,vegetation};
}
