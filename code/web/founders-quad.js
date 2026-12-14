import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js';
import { tintRing } from './campus-fields.js?v=lot-g-surface';
import { addTrees } from './landscape.js?v=street-survey-2';

const finish=(color,roughness=.91)=>new THREE.MeshStandardMaterial({color,roughness,side:THREE.DoubleSide});
const aggregate=finish(0xc7bcab);
const walk=finish(0xcec6b5);
const concrete=finish(0xbbb2a2);
const joints=finish(0xa49a88);
const wicker=finish(0x4c4a43);
const blue=finish(0x3e5c7d);
const terra=finish(0xa6604d);
const rails=finish(0x66675f);
const earth=finish(0x9b8d73);
const foliage=finish(0x778d5a);
const curb=finish(0xa95045);
export const FOUNDERS_COURT_LIFT = .278;
const block=new THREE.BoxGeometry();

export function addFoundersRoutes(data,layout) {
  if (!layout || data.highways.some(({id})=>id===layout.routes[0].id)) return;
  const known=new Set(data.highways.filter(({pedestrian_candidate})=>pedestrian_candidate).flatMap(({osm_node_ids})=>osm_node_ids));
  if (layout.connections.some(id=>!known.has(id))) return;
  for(const record of layout.routes){
    data.highways.push({
      id:record.id,name:record.label,highway:'footway',surface:'concrete',
      width:String(record.width_m),centerline_xz_m:record.xz_m,osm_node_ids:record.nodes,
      pedestrian_candidate:true,vehicle_candidate:false,reference_alignment:true,source_ids:layout.source_ids,
      authored_pavement:record.authored_pavement,
    });
  }
  data.route_endpoints.walk.push(layout.endpoint);
  if (layout.door_endpoint) data.route_endpoints.walk.push(layout.door_endpoint);
}

function box(group,name,color,[x,y,z],[w,h,d]){
  const item=new THREE.Mesh(block,color);
  item.name=name;
  item.position.set(x,y,z);
  item.scale.set(w,h,d);
  item.castShadow=item.receiveShadow=true;
  group.add(item);
  return item;
}

function surface(group,name,points,color){
  if(!points.length)return;
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geom.computeVertexNormals();
  const item=new THREE.Mesh(geom,color);
  item.name=name;
  item.receiveShadow=true;
  group.add(item);
  return item;
}

function straightWall(group,terrain,record){
  const [a,b]=record.xz_m, h=record.height_m;
  const delta=b.map((p,i)=>p-a[i]);
  const length=Math.hypot(...delta);
  const yaw=-Math.atan2(delta[1],delta[0]);
  const parts=Math.ceil(length/3);
  for(let i=0;i<parts;i++){
    const [x,z]=a.map((p,j)=>p+delta[j]*(i+.5)/parts);
    const y=terrain.heightAt(x,z);
    const body=box(group,'Founders Court · low planter wall',concrete,[x,y+.17+h/2,z],[length/parts+.014,h,.34]);
    const cap=box(group,'Founders Court · planter wall cap',walk,[x,y+.17+h+.035,z],[length/parts+.014,.069,.40]);
    body.rotation.y=cap.rotation.y=yaw;
  }
}

// Each control joint is clipped against the actual paved outline.
function controlJoints(rings,spacing,terrain){
  const positions=[];
  for(const axis of [0,1]){
    const cross=1-axis;
    const limits=rings[0].map(p=>p[axis]);
    for(let mark=Math.min(...limits)+spacing[axis];mark<Math.max(...limits)-.15;mark+=spacing[axis]){
      const hits=[];
      for(const ring of rings){
        for(const [i,a] of ring.entries()){
          const b=ring[(i+1)%ring.length];
          if((a[axis]>mark)===(b[axis]>mark))continue;
          const t=(mark-a[axis])/(b[axis]-a[axis]);
          hits.push(THREE.MathUtils.lerp(a[cross],b[cross],t));
        }
      }
      hits.sort((a,b)=>a-b);
      for(let i=0;i+1<hits.length;i+=2){
        const point=v=>axis===0?[mark,v]:[v,mark];
        drapedStrip(positions,point(hits[i]),point(hits[i+1]),.018,terrain,.288);
      }
    }
  }
  return positions;
}

function sofas(group,terrain,layout){
  const at=(point)=>terrain.heightAt(...point)+.277;
  for(const {xz_m:[x,z],angle_degrees:angle,count} of layout){
    const part=new THREE.Group();
    part.name='Founders Court · blue modular seats';
    part.position.set(x,at([x,z]),z);
    part.rotation.y=THREE.MathUtils.degToRad(angle);
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*.81;
      box(part,'Founders Court · woven base',wicker,[x,.20,0],[.79,.40,.80]);
      box(part,'Founders Court · blue seat cushion',blue,[x,.429,.04],[.68,.101,.58]);
      box(part,'Founders Court · blue back cushion',blue,[x,.64,-.34],[.68,.33,.115]);
    }
    for(const x of [-count*.405-.04,count*.405+.04]){
      box(part,'Founders Court · square arm',wicker,[x,.30,0],[.117,.60,.79]);
    }
    group.add(part);
  }
}

function tables(group,terrain,layout){
  const cover=new THREE.ConeGeometry(1.16,.38,8);
  const top=new THREE.CylinderGeometry(.54,.54,.053,12);
  for (const [x,z] of layout) {
    const y=terrain.heightAt(x,z)+.277;
    box(group,'Founders Court · umbrella pole',rails,[x,y+1.14,z],[.048,2.28,.048]);
    const shade=new THREE.Mesh(cover,terra);
    shade.name='Founders Court · terracotta umbrella';
    shade.position.set(x,y+2.27,z);
    shade.castShadow=true;
    group.add(shade);
    const table=new THREE.Mesh(top,rails);
    table.name='Founders Court · outdoor table';
    table.position.set(x,y+.75,z);
    table.castShadow=true;
    table.receiveShadow=true;
    group.add(table);
    for(const side of [-1,1]){
      box(group,'Founders Court · seating frame',rails,[x+side*.74,y+.25,z],[.43,.46,.44]);
    }
  }
}

function courtPaving(group,terrain,layout){
  const court=tintRing(layout.front_court_xz_m,layout.court_cutouts_xz_m,terrain,FOUNDERS_COURT_LIFT,aggregate,'Founders Court · light aggregate paving');
  court.userData.walkSurface=true;
  group.add(court);
  // Clip the joints against planted cutouts as well as the outside pavement edge.
  const outlines=[layout.front_court_xz_m,...layout.court_cutouts_xz_m];
  surface(group,'Founders Court · concrete control joints',controlJoints(outlines,layout.slab_spacing_m,terrain),joints);
  group.add(tintRing(layout.rear_walk_ring_xz_m,[],terrain,.253,walk,'Founders Court · north corridor paving'));
  for(const record of layout.planter_walls) straightWall(group,terrain,record);
  for(const [x,z] of layout.bollards_xz_m){
    const y=terrain.heightAt(x,z)+.25;
    box(group,'Founders Court · short bollard',rails,[x,y+.39,z],[.11,.78,.11]);
  }
  sofas(group,terrain,layout.blue_seating);
  tables(group,terrain,layout.umbrellas_xz_m);
}

function roadEdge(group,terrain,spec){
  const strips=[],curbs=[];
  for(let i=1;i<spec.sidewalk_xz_m.length;i++){
    drapedStrip(strips,spec.sidewalk_xz_m[i-1],spec.sidewalk_xz_m[i],1.64,terrain,.227);
    drapedStrip(curbs,spec.curb_xz_m[i-1],spec.curb_xz_m[i],.148,terrain,.241);
  }
  surface(group,'Whelan Lane north · sidewalk return',strips,walk).userData.walkSurface=true;
  surface(group,'Whelan Lane north · red curb return',curbs,curb);
  const [x,z]=spec.hydrant_xz_m;
  const yellow=finish(0xcdaa44);
  const height=terrain.heightAt(x,z)+.24;
  const shape=new THREE.CylinderGeometry(.105,.137,.64,10);
  const hydrant=new THREE.Mesh(shape,yellow);
  hydrant.name='Whelan Lane north · yellow hydrant';
  hydrant.position.set(x,height+.32,z);
  hydrant.castShadow=true;
  group.add(hydrant);
  box(group,'Whelan Lane north · hydrant side cap',yellow,[x,height+.37,z],[.38,.15,.15]);
}

export function addFoundersQuad(group,vegetation,terrain,layout) {
  courtPaving(group,terrain,layout);
  roadEdge(group,terrain,layout.road_edge);
  for(const ring of layout.planting_xz_m){
    vegetation.add(tintRing(ring,[],terrain,.289,earth,'Founders Court · mulched planting pocket'));
  }
  const trees=layout.trees_xz_m.map(([x,z,height,radius,form])=>({
    form,xz_m:[x,z],height_m:height,radius_m:radius,ground_m:terrain.heightAt(x,z),
  }));
  addTrees(vegetation,trees,foliage);
}
