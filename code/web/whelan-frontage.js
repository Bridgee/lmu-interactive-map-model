import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial,setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { tintRing } from './campus-fields.js?v=b8a';
import { addTrees } from './landscape.js?v=b8a';

const finish=(color,roughness=.91)=>new THREE.MeshStandardMaterial({color,roughness});
const brick=finish(0xb69a78), mortar=finish(0xbfa888);
const concrete=finish(0xe1dccc), aluminum=finish(0xc6c7c0,.53);
const glass=finish(0x555f5d,.54), darkGlass=finish(0x495956,.59);
glass.userData.windowLight=darkGlass.userData.windowLight='residential';
const solar=finish(0x263641,.43), solarFrame=finish(0x899799,.59);
const iron=finish(0x626b68,.58), bin=finish(0x464847);
const concretePath=groundMaterial('concrete',0xc6bba6);
const cube=new THREE.BoxGeometry();

function faceFrame([a,b]) {
  const dx=b[0]-a[0],dz=b[1]-a[1], length=Math.hypot(dx,dz);
  const ux=dx/length,uz=dz/length;
  const point=(u,v)=>[a[0]+u*ux-v*uz,a[1]+u*uz+v*ux];
  return {length,point,yaw:-Math.atan2(dz,dx)};
}

function box(group,name,material,x,y,z,w,h,d,yaw=0){
  const object=new THREE.Mesh(cube,material);
  object.name=name;
  object.position.set(x,y,z);
  object.rotation.y=yaw;
  object.scale.set(w,h,d);
  object.receiveShadow=object.castShadow=true;
  group.add(object);
  return object;
}

export function buildWhelanFrontage(parent, feature, spec, terrain, base) {
  const local=y=>y-terrain.referenceElevation-base;
  const group=new THREE.Group();
  group.name='Whelan Hall · brick entrance tower, dormitory window bays and solar collectors';
  parent.add(group);
  const instanceSets=new Map();
  const marker=new THREE.Object3D();
  function append(name,finish,frame,u,v,y,w,h,d){
    const [x,z]=frame.point(u,v);
    marker.position.set(x,local(y),z);
    marker.rotation.set(0,frame.yaw,0);
    marker.scale.set(w,h,d);
    marker.updateMatrix();
    if(!instanceSets.has(name)) instanceSets.set(name,{finish,matrices:[]});
    instanceSets.get(name).matrices.push(marker.matrix.clone());
  }
  for (const i of spec.observed_wing_faces) {
    const face=faceFrame(feature.footprint_xz_m.slice(i-1,i+1));
    const bays=Math.max(1,Math.round(face.length/4.17)), pitch=face.length/bays;
    const panel=(name,mat,u,y,w,h,depth,offset)=>append(name,mat,face,u,offset,y,w,h,depth);
    for(const [row,y] of spec.wing_floor_center_elevations_m.entries()){
      const upperLimit=spec.solar_roof_elevation_m-.28;
      const lowerY=y-.79, highest=Math.min(y+.78,upperLimit);
      const height=highest-lowerY, center=(lowerY+highest)/2;
      panel('Whelan · continuous pale slab edge',concrete,face.length/2,highest+.113,face.length+.12,.167,.29,.096);
      for(let i=0;i<bays;i++){
        const u=(i+.5)*pitch,width=Math.min(3.30,pitch-.86);
        panel('Whelan · sand-brick spandrel',brick,u,y-1.09,width+.045,.60,.094,.027);
        panel('Whelan · deep window reveal',iron,u,center,width+.077,height+.087,.083,.03);
        panel('Whelan · broad dark window glazing',glass,u,center,width,height,.049,.076);
        for(const offset of [-.50,-.318,.195,.50]) panel('Whelan · aluminum vertical mullion',aluminum,u+offset*width,
          center,.036,height+.048,.04,.109);
        panel('Whelan · operating sash transom',aluminum,u+width*.371,y-.28,width*.243,.043,.054,.113);
        panel('Whelan · light concrete sill',concrete,u,lowerY-.027,width+.09,.073,.202,.09);
        if(i<bays-1) panel('Whelan · white bay pier',concrete,(i+1)*pitch,y-.32,pitch-width-.075,2.57,.114,.058);
        if(!row) panel('Whelan · lower concrete base edge',concrete,u,y-1.42,width+.07,.11,.145,.043);
      }
    }
  }
  const entry=faceFrame(spec.entry_wall_xz_m);
  const mid=spec.entry_center_m ?? entry.length/2, sill=spec.threshold_elevation_m, portalWidth=spec.entry_width_m;
  const doorPosition=mid-.73, side=mid+1.08;
  const door=(name,finish,u,v,level,w,h,d)=>{
    const [x,z]=entry.point(u,v);
    return box(group,name,finish,x,local(level),z,w,h,d,entry.yaw);
  };
  for(const edge of [-1,1]){
    const u=mid+edge*(entry.length/2-.52);
    door('Whelan · full-height brick tower pier',brick,u,.112,(sill+54.27)/2,1.01,54.27-sill,.24);
    for(let y=sill+.12;y<54.24;y+=.22) {
      append('Whelan · shallow tower brick courses',mortar,entry,u,.234,y,.98,.016,.017);
    }
  }
  door('Whelan · rear glazing panel of entrance recess',iron,mid,.095,sill+1.19,4.42,2.36,.192);
  door('Whelan · double glazed entrance leaves',darkGlass,doorPosition,.213,sill+1.10,portalWidth,2.12,.066);
  door('Whelan · adjacent exterior lounge window',glass,side,.214,sill+1.18,1.40,2.18,.061);
  for(const left of [doorPosition-portalWidth/2,doorPosition,doorPosition+portalWidth/2,side+.70]){
    door('Whelan · pale ground-floor door jamb',aluminum,left,.261,sill+1.15,.065,2.27,.048);
  }
  for(const y of [sill+.061,sill+1.12,sill+2.22]){
    door('Whelan · white aluminum door rail',aluminum,doorPosition,.262,y,portalWidth+.045,.073,.048);
  }
  for(const u of [-.15,.15]) door('Whelan · brushed door pull',iron,doorPosition+u,.301,sill+1.04,.038,.265,.078);
  door('Whelan · door hood and pale fascia',concrete,mid,.586,sill+2.53,4.58,.224,1.21);
  door('Whelan · level exterior door threshold',concrete,doorPosition,.440,sill-.072,2.69,.144,.88).userData.walkSurface=true;
  for(const y of spec.tower_window_center_elevations_m){
    door('Whelan · lounge tower picture window',glass,mid,.163,y,4.43,1.79,.094);
    for(const m of [-2.16,-1.63,-.37,1.59,2.16]) door('Whelan · lounge tower aluminum mullion',aluminum,mid+m,.225,y,.073,1.83,.073);
    door('Whelan · projecting tower floor edge',concrete,mid,.298,y-1.02,4.70,.31,.54);
    door('Whelan · tower frame head',concrete,mid,.161,y+.96,4.52,.095,.25);
  }

  const roof=faceFrame(spec.solar_axis_xz_m);
  const roofY=local(spec.solar_roof_elevation_m);
  for(const wing of spec.solar_rows_m){
    for(let i=0;i<7;i++){
      const u=(i+.5)*roof.length/7,[x,z]=roof.point(u,wing);
      const lid=box(group,'Whelan · low-profile solar thermal collector',solar,x,roofY+.33,z,
        roof.length/7-.089,.083,2.04,roof.yaw);
      lid.rotation.order='YXZ';
      lid.rotation.x=.16;
      for(const off of [-.96,.96]) {
        const [a,b]=roof.point(u,wing+off);
        box(group,'Whelan · collector rim and frame',solarFrame,a,roofY+.375-off*.158,b,
          roof.length/7-.055,.111,.068,roof.yaw);
      }
      box(group,'Whelan · short collector deck mount',solarFrame,x,roofY+.081,z,1.76,.18,.093,roof.yaw);
    }
  }
  for(const [name,{finish,matrices}] of instanceSets){
    const part=new THREE.InstancedMesh(cube,finish,matrices.length);
    part.name=name;
    matrices.forEach((pose,i)=>part.setMatrixAt(i,pose));
    part.receiveShadow=true;
    group.add(part);
  }
}

export function addWhelanEntranceRoute(data,spec) {
  if(!spec?.entry_path || data.route_endpoints.walk.some(({id})=>id===spec.entry_path.endpoint.id)) return;
  const path=spec.entry_path;
  const parent=data.highways.find(w=>w.id===path.parent_way);
  const begin=parent?.osm_node_ids.indexOf(path.join_nodes[0]);
  if(!(begin>=0&&parent.osm_node_ids[begin+1]===path.join_nodes[1]))return;
  parent.osm_node_ids.splice(begin+1,0,path.nodes[0]);
  parent.centerline_xz_m.splice(begin+1,0,path.walk_points_xz_m[0]);
  data.highways.push({
    id:path.way_id,name:'Whelan Hall courtyard approach',highway:'footway',surface:'concrete',
    osm_node_ids:path.nodes,centerline_xz_m:path.walk_points_xz_m,width:1.84,pedestrian_candidate:true,
    authored_pavement:true,
  });
  data.route_endpoints.walk.push(path.endpoint);
}

export function whelanEntryPavement(spec, terrain) {
  if (!spec) return null;
  const point=spec.entry_path.walk_points_xz_m.at(-1);
  const threshold=spec.threshold_elevation_m-terrain.referenceElevation;
  return {width:1.84,authoredSurface:true,heightAt(x,z){
    const t=1-THREE.MathUtils.smoothstep(Math.hypot(x-point[0],z-point[1]),.31,2.8);
    return THREE.MathUtils.lerp(terrain.heightAt(x,z)+.102,threshold,t);
  }};
}

export function addWhelanEntranceGround(group, vegetation, terrain, spec) {
  const campus=new THREE.Group();
  campus.name='Whelan Hall · connected courtyard paving and planting';
  group.add(campus);
  const path=spec.entry_path.walk_points_xz_m;
  const positions=[];
  const pavement=whelanEntryPavement(spec,terrain);
  for(let i=1;i<path.length;i++) drapedStrip(positions,path[i-1],path[i],pavement.width,pavement,0);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const surface=new THREE.Mesh(geometry,concretePath);
  surface.name='Whelan courtyard · jointed approach and threshold';
  surface.userData.walkSurface=true;
  surface.receiveShadow=true;
  campus.add(surface);
  const shrubs=new THREE.IcosahedronGeometry(1,1);
  const leaves=[finish(0x7d8b50),finish(0x899758),finish(0x647a47)];
  for (const poly of spec.planters_xz_m){
    campus.add(tintRing(poly,[],terrain,.078,groundMaterial('soil',0x776956),'Whelan courtyard · low mulched bed'));
    for(let i=1;i<poly.length;i++){
      const [a,b]=poly.slice(i-1,i+1);
      const count=Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[1]-b[1])/.73));
      for(let j=0;j<count;j++){
        const t=(j+.51)/count;
        const x=THREE.MathUtils.lerp(a[0],b[0],t), z=THREE.MathUtils.lerp(a[1],b[1],t);
        const plant=new THREE.Mesh(shrubs,leaves[(i+j)%leaves.length]);
        plant.position.set(x,terrain.heightAt(x,z)+.19,z);
        plant.scale.set(.31,.26+.081*Math.sin(j*2.4)**2,.32);
        plant.castShadow=plant.receiveShadow=true;
        vegetation.add(plant);
      }
    }
  }
  addTrees(vegetation,spec.small_trees_xzhr_m.map(([x,z,height_m,radius_m])=>({
    xz_m:[x,z],height_m,radius_m,ground_m:terrain.heightAt(x,z)+.06,
  })),finish(0x60764c));
  for(const [x,z] of spec.entry_bollards_xz_m){
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.058,.069,.75,8),iron);
    post.name='Whelan courtyard · entrance protection bollard';
    post.position.set(x,terrain.heightAt(x,z)+.389,z);
    campus.add(post);
  }
  for(const x of [-103.19,-103.79]){
    const z=-314.87;
    const y=terrain.heightAt(x,z);
    box(campus,'Whelan courtyard · waste and recycling container',bin,x,y+.45,z,.54,.87,.56,-.26);
    box(campus,'Whelan courtyard · waste container lid',iron,x,y+.923,z,.56,.10,.59,-.26);
  }
}
