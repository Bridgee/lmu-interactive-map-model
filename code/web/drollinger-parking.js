import { registerStopLine } from './campus-transport.js';
import { campusRoadScope } from './campus-road-scope.js';
import { bindGarageSurface } from './campus-mobility-areas.js';
import * as THREE from './vendor/three/three.module.min.js';
import { garageInterior } from './garage-interior.js?v=b3g';
import { addTrees } from './landscape.js?v=quality';
import { drapedStrip } from './campus-terrain.js';
import { cutSurfaceOpening } from './terrain-grid.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { signLettering } from './campus-sign-lettering.js';
import { buildMappedStairs } from './campus-stairs.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=measured-approach';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: .92, side: THREE.DoubleSide });
const concrete = material(0xbab5a8);
const panelJoint = material(0x989388);
const deckConcrete = material(0xa6a195);
deckConcrete.userData.gisFinish = { id: 'ground/concrete/lot-l-deck', kind: 'concrete',
  color_srgb: '#a6a195', textures: {}, uv_basis: null };
const trim = material(0x5b5d55);
const dark = material(0x4a4840);
const tubeCover = material(0xb7b7a7);
const paving = material(0x8e8b80);
const hedge = material(0x526746);
const plants = material(0x76894f);
const paint = material(0xe6e3d5);
const yellow = material(0xc5a24e);
const cube = new THREE.BoxGeometry();

function nearestProfile(points, x, z) {
  let nearest = { distance: Infinity };
  for (let i = 1; i < points.length; i++) {
    const [a,b] = [points[i-1],points[i]];
    const dx = b[0]-a[0], dz = b[1]-a[1];
    const t = THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    const distance = Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
    if (distance < nearest.distance) nearest = { distance, elevation: THREE.MathUtils.lerp(a[2],b[2],t) };
  }
  return nearest;
}

function edgeDistance(ring,x,z) {
  let inside = false;
  let distance = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const [a,b]=[ring[i-1],ring[i]];
    if ((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const t=THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    distance=Math.min(distance,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t));
  }
  return inside ? distance : -distance;
}

export function drollingerGarageGrade(field, garage, reference) {
  if (!field || !garage) return (_x,_z,y)=>y;
  const ring=field.footprint_xz_m;
  const xs=ring.map(([x])=>x), zs=ring.map(([,z])=>z);
  const bounds=[Math.min(...xs)-32,Math.min(...zs)-24,Math.max(...xs)+16,Math.max(...zs)+21];
  const [first,last] = garage.street_wall_xz_m;
  const dx=last[0]-first[0], dz=last[1]-first[1], length=Math.hypot(dx,dz);
  const exposure=garage.street_exposure;
  return (x,z,ground)=>{
    if (x<bounds[0]||z<bounds[1]||x>bounds[2]||z>bounds[3]) return ground;
    const inside=edgeDistance(ring,x,z);
    const floor=garage.lower_floor_elevation_m-reference-.38;
    let height=THREE.MathUtils.lerp(ground,Math.min(ground,floor),THREE.MathUtils.smoothstep(inside,-.17,2.2));
    if (exposure) {
      const along=((x-first[0])*dx+(z-first[1])*dz)/length;
      const outward=((x-first[0])*dz-(z-first[1])*dx)/length;
      const blend=(1-THREE.MathUtils.smoothstep(outward,exposure.full_width_m,exposure.blend_width_m))*
        THREE.MathUtils.smoothstep(along,0,4)*(1-THREE.MathUtils.smoothstep(along,length-5,length));
      if (outward > -.72 && blend>0) {
        const {elevation}=nearestProfile(exposure.knots_xzy_m,x,z);
        const limit=elevation-reference+.185*Math.max(0,outward);
        height=THREE.MathUtils.lerp(height,Math.min(height,limit),blend);
      }
    }
    for (const approach of [garage.main,garage.service]) {
      const { distance,elevation }=nearestProfile(approach.profile,x,z);
      const blend=1-THREE.MathUtils.smoothstep(distance,approach.grade_half_width_m,approach.grade_half_width_m+1.65);
      if (blend>0 && inside<2.1) {
        const y=elevation-reference;
        height=THREE.MathUtils.lerp(height,Math.min(height,y),blend*(1-THREE.MathUtils.smoothstep(inside,.2,2.1)));
      }
    }
    // Behind the vehicle portal the bank ends at the retained wall, no earth stands on the parking level.
    if (z>-11.2 && z<3.2 && x>-427 && x<-412.35+(z+11.37)*.289) height=Math.min(height,garage.upper_floor_elevation_m-reference-.12);
    const reveal=garage.east_reveal;
    if (reveal) {
      const [w,n,e,s]=reveal.bounds_xz_m;
      const blend=THREE.MathUtils.smoothstep(x,w-.12,w+1.2)*(1-THREE.MathUtils.smoothstep(x,e+2.8,e+9.5))*
        THREE.MathUtils.smoothstep(z,n-3.2,n+2.1)*(1-THREE.MathUtils.smoothstep(z,s-1,s+5));
      height=THREE.MathUtils.lerp(height,reveal.grade_m-reference,blend);
      // Keep earth below the upper thresholds and away from the pavers.
      for (const entry of [reveal.mid_entry,reveal.south_entry]) {
        if (!entry) continue;
        const [[right,centre],[left]]=entry.axis_xz_m;
        const margin=Math.min(x-left+1.1,right-x,entry.width_m/2-Math.abs(z-centre));
        const level=fieldEntryHeight(entry,garage,reference,x)-.16;
        height=THREE.MathUtils.lerp(height,Math.min(height,level),THREE.MathUtils.smoothstep(margin,-1.4,0));
      }
    }
    return height;
  };
}

export function drollingerPortalPavement(spec, terrain) {
  const approach = spec?.garage?.main;
  if (!approach?.way_id) return null;
  return {
    way:approach.way_id,
    width:approach.grade_half_width_m*2,
    heightAt:(x,z)=>nearestProfile(approach.profile,x,z).elevation-terrain.referenceElevation+.025,
  };
}

export function drollingerFieldAccess(spec, terrain) {
  const access = spec?.garage?.field_access;
  if (!access) return null;
  const [a,b] = access.centerline_xz_m;
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const length = Math.hypot(dx,dz);
  const low = terrain.heightAt(...a) + .18;
  const high = spec.deck_elevation_m - terrain.referenceElevation + .164;
  return {
    way: access.way_id,
    elevatedWalk: true,
    width: access.width_m,
    heightAt(x,z) {
      const progress = THREE.MathUtils.clamp(((x-a[0])*dx + (z-a[1])*dz)/(length*length),0,1);
      return THREE.MathUtils.lerp(low,high,progress);
    },
  };
}

function stairFrame(spec) {
  const [head, toe] = spec.centerline_xz_m;
  const length = Math.hypot(toe[0]-head[0],toe[1]-head[1]);
  const forward = toe.map((value,axis) => (value-head[axis])/length);
  const left = [forward[1],-forward[0]];
  const point = (along, across) => head.map((value,axis) => value+along*forward[axis]+across*left[axis]);
  return { head, toe, length, forward, left, point, end:length+spec.landing_length_m };
}

// Leave the warning strip and the top of the first tread intact. Keep ground
// finishes, walk overlay and the physical apron out of the descending flight.
export function cutDrollingerStairOpening(scene, mobility, spec) {
  if (!spec || !mobility) return;
  const { point, end } = stairFrame(spec);
  const w = spec.width_m / 2;
  const ring = [[.16,w],[end,w],[end,-w],[.16,-w]].map(([along,across]) => {
    const [x,z] = point(along,across);
    return [x,0,z];
  });
  function trim(mesh, ranges) {
    if (cutSurfaceOpening(mesh,ring,ranges) && mesh.geometry.attributes.uv) setGroundUV(mesh.geometry);
  }
  scene.traverse(mesh => { if (mesh.userData.curbApron) trim(mesh); });
  for (const mesh of mobility.detailedPaths.children) trim(mesh,mesh.userData.pavementSegments);
  trim(mobility.paths,mobility.paths.userData.featureRanges);
}

export function drollingerStairRecess(spec) {
  if (!spec) return () => false;
  const { head, end, forward, left } = stairFrame(spec);
  return (x,z) => {
    const dx=x-head[0], dz=z-head[1];
    const along=dx*forward[0]+dz*forward[1];
    const across=dx*left[0]+dz*left[1];
    return along > .018 && along < end && Math.abs(across) < spec.width_m/2;
  };
}

export function maskDrollingerStairGround(material, spec, reveal) {
  if (!spec) return;
  const { head, end, forward, left } = stairFrame(spec);
  const vec = ([x,z]) => `vec2(${x.toFixed(5)},${z.toFixed(5)})`;
  const well=reveal ? `if(all(greaterThan(lotLGround,${vec(reveal.bounds_xz_m.slice(0,2))})) &&
    all(lessThan(lotLGround,${vec(reveal.bounds_xz_m.slice(2))}))) discard;` : '';
  const cut = `${well}
    vec2 lotLDelta = lotLGround - ${vec(head)};
    float lotLAlong = dot(lotLDelta, ${vec(forward)});
    float lotLAcross = dot(lotLDelta, ${vec(left)});
    if (lotLAlong > 0.018 && lotLAlong < ${end.toFixed(5)} &&
        abs(lotLAcross) < ${(spec.width_m/2).toFixed(5)}) discard;`;
  const prepare = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prepare(shader,renderer);
    shader.vertexShader = 'varying vec2 lotLGround;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlotLGround = position.xz;');
    shader.fragmentShader = 'varying vec2 lotLGround;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + cut);
  };
  material.customProgramCacheKey = () => key()+cut;
}

export function classifyDrollingerStair(data, spec) {
  const way = spec && data.highways.find(({ id }) => id === spec.way_id);
  if (!way) return;
  way.highway = 'steps';
  way.surface = 'concrete';
  way.authored_pavement = true;
  way.excluded_from_walk_routing = true;
}

export function addDrollingerEndpoints(data, garage) {
  if (!garage || data.route_endpoints.drive.some(({ id })=>id===garage.drive_endpoint.id)) return;
  const nodesFor = predicate => new Set(data.highways.filter(predicate).flatMap(({ osm_node_ids })=>osm_node_ids));
  const drive = nodesFor(({ vehicle_candidate })=>vehicle_candidate);
  const walk = nodesFor(({ pedestrian_candidate })=>pedestrian_candidate);
  if (!drive.has(garage.drive_endpoint.node) || garage.walk_endpoints.some(({ node })=>!walk.has(node))) return;
  data.route_endpoints.drive.push(garage.drive_endpoint);
  data.route_endpoints.walk.push(...garage.walk_endpoints);
  const field = garage.field_access?.field_endpoint;
  if (field && walk.has(field.node)) data.route_endpoints.walk.push(field);
}

function beam(group,name,finish,a,b,bottom,top,depth=.33) {
  const dx=b[0]-a[0], dz=b[1]-a[1], width=Math.hypot(dx,dz);
  if (width<.025 || top-bottom<.025) return;
  const mesh=new THREE.Mesh(cube,finish);
  mesh.name=name;
  mesh.position.set((a[0]+b[0])*.5,(bottom+top)*.5,(a[1]+b[1])*.5);
  mesh.scale.set(width,top-bottom,depth);
  mesh.rotation.y=-Math.atan2(dz,dx);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function lineBetween(a,b,t) {
  return a.map((value,i)=>THREE.MathUtils.lerp(value,b[i],t));
}

function bays(group, ends, intervals, lower, upper, roof) {
  const [a,b]=ends;
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const inside=[(a[1]-b[1])/length,(b[0]-a[0])/length];
  const line=t=>lineBetween(a,b,t);
  const recess=(t,depth)=>line(t).map((value,index)=>value+inside[index]*depth);
  const segment=(name,finish,from,to,floor,top,depth)=>beam(group,name,finish,line(from),line(to),floor,top,depth);
  const header=roof-.89, upperSill=upper+.92, lowerHead=upper-.50;
  segment('Lot L · continuous concrete roof fascia',concrete,0,1,header,roof+.18,.54);
  segment('Lot L · upper deck concrete spandrel',concrete,0,1,lowerHead,upperSill,.44);
  segment('Lot L · lower deck sill',deckConcrete,0,1,lower-.72,lower+.58,.38);
  let previous=0;
  for (const [from,to] of [...intervals,[1,1]]) {
    segment('Lot L · solid concrete wall panel',concrete,previous,from,lower-.75,header,.37);
    if (to>from) {
      const span=Math.ceil((to-from)*length/6.5);
      for (let i=0;i<span;i++) for (const [level,floor,top] of [[0,lower-.70,lowerHead+.06],[1,upper+.02,header+.06]]) {
        beam(group,'Lot L · recessed parking bay interior',garageInterior(i*2+level),
          recess(THREE.MathUtils.lerp(from,to,i/span),level?1.35:.34),recess(THREE.MathUtils.lerp(from,to,(i+1)/span),level?1.35:.34),floor,top,.095);
      }
      for (let i=1;i<span;i++) {
        const t=THREE.MathUtils.lerp(from,to,i/span);
        segment('Lot L · recessed concrete column',concrete,t-.27/length,t+.27/length,lower-.12,header,.44);
      }
      for (let i=0;i<span;i++) {
        const t = THREE.MathUtils.lerp(from,to,(i+.5)/span);
        beam(group,'Lot L · linear light below roof',tubeCover,recess(t-1.12/length,.86),recess(t+1.12/length,.86),
          header-.045,header+.015,.078);
      }
      segment('Lot L · upper opening metal rail',trim,from,to,upperSill+.05,upperSill+.102,.046);
      for (const y of [lower+.76,lower+.96]) segment('Lot L · lower ventilation guard',trim,from,to,y,y+.032,.035);
    }
    previous=to;
  }
  for (let metre=2.7;metre<length-.4;metre+=2.7) {
    const t=metre/length;
    segment('Lot L · board-form fascia joint',panelJoint,t,t+.017/length,header,roof+.165,.546);
    segment('Lot L · board-form deck joint',panelJoint,t,t+.017/length,lowerHead,upperSill,.448);
  }
  segment('Lot L · roof perimeter guardrail',trim,0,1,roof+.92,roof+.965,.053);
  for (let metre=.7;metre<length;metre+=2.75) {
    const t=metre/length;
    segment('Lot L · guardrail post',trim,t,t+.051/length,roof+.14,roof+.96,.056);
  }
}

function endWall(group, wall, opening, soffit, top, base) {
  const [a,b]=wall, [l,r]=opening;
  beam(group,'Lot L · portal side wall',concrete,a,l,base,top,.51);
  beam(group,'Lot L · portal side wall',concrete,r,b,base,top,.51);
  beam(group,'Lot L · portal overhead beam',concrete,l,r,soffit,top,.65);
}

function namePanel(group,label,x,z,y,angle,width,height,finish=dark) {
  const panel=new THREE.Group();
  panel.name=Array.isArray(label)?label.join(' '):label;
  panel.position.set(x,y,z);
  panel.rotation.y=angle;
  beam(panel,'Parking sign back',finish,[-width/2,0],[width/2,0],-height/2,height/2,.062);
  if (typeof document!=='undefined') {
    const lettering=signLettering(label,width*.94,height*.76,{ color:'#f4efdf' });
    lettering.position.z=.038;
    panel.add(lettering);
  }
  group.add(panel);
}

function roadPaint(group,terrain,a,b,width,label) {
  const positions=[];
  drapedStrip(positions,a,b,width,terrain,.282);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,paint);
  mesh.name=label;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function fieldEntryHeight(entry,garage,reference,x) {
  const [[right],[left]]=entry.axis_xz_m;
  const end=garage.east_reveal.grade_m + (entry===garage.east_reveal.mid_entry ? .16 : .37);
  return THREE.MathUtils.lerp(garage.east_reveal.turf_m,end,THREE.MathUtils.clamp((x-left)/(right-left),0,1))-reference;
}

function fieldThresholds(group,garage,terrain,tintRing,metal) {
  const spec=garage.east_reveal;
  for(const entry of [spec.mid_entry,spec.south_entry]){
    if(!entry) continue;
    const bridge=entry===spec.mid_entry;
    const [[right,z],[left]]=entry.axis_xz_m;
    const half=entry.width_m/2;
    const level=x=>fieldEntryHeight(entry,garage,terrain.referenceElevation,x);
    const ring=[[left,z-half],[right,z-half],[right,z+half],[left,z+half]];
    const landing=tintRing(ring,[],{heightAt:level},0,bridge?groundMaterial('concrete',0xc6c1b8):groundMaterial('asphalt'),entry.id);
    landing.userData.walkSurface=true;
    landing.userData.featureId=entry.id;
    group.add(landing);
    if(bridge){
      const [w,,e]=spec.bounds_xz_m;
      beam(group,'Lot L · crossing soffit',concrete,[w,z],[e,z],level(w)-.39,level(w)-.06,half*2);
      for(const side of [-half,half]){
        const a=[w,z+side],b=[e,z+side];
        const floor=level(w);
        beam(group,'Lot L · crossing side',concrete,a,b,floor-.4,level(e)+.10,.14);
        const barrier=beam(group,'Lot L · bridge guard',metal,a,b,floor,level(e)+spec.guard_m,.08);
        barrier.visible=false;
        barrier.userData.walkBlocker=true;
        for(let i=0;i<=4;i++){
          const x=lineBetween(a,b,i/4)[0];
          beam(group,'Lot L · bridge upright',metal,[x-.025,z+side],[x+.025,z+side],floor,level(e)+spec.guard_m,.05);
        }
        for(let i=1;i<=7;i++){
          const h=level(e)+spec.guard_m*i/7;
          beam(group,'Lot L · bridge rail',metal,a,b,h-.018,h+.018,.05);
        }
      }
    }
    for(const [x,v] of entry.posts_xz_m){
      const r=bridge ? .145 : .081;
      const post=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.94,12),bridge?concrete:trim);
      post.name=entry.id+' · vehicle bollard';
      post.position.set(x,level(x)+.46,v);
      post.userData.walkBlocker=post.userData.walkSolid=true;
      post.castShadow=post.receiveShadow=true;
      group.add(post);
    }
  }
}

// Keep the upper arrival at street grade. Only the inside of the light well
// is cut away. Its lower concrete is scenery, not a pedestrian connection.
function eastReveal(group, terrain, garage, roof, tintRing) {
  const spec=garage.east_reveal;
  if (!spec) return;
  const [west,north,east,south]=spec.bounds_xz_m;
  const y=spec.grade_m-terrain.referenceElevation;
  const low=spec.lower_m-terrain.referenceElevation;
  const edge=new THREE.MeshStandardMaterial({color:0x6c777a,roughness:.55,metalness:.35});
  const rect=(l,t,r,b)=>[[l,t],[r,t],[r,b],[l,b]];
  const slab=beam(group,'Lot L · light well floor',deckConcrete,
    [west,(north+south)/2],[east,(north+south)/2],low-.18,low,south-north);
  slab.receiveShadow=true;
  const bridge=spec.mid_entry;
  const z=bridge.axis_xz_m[0][1],half=bridge.width_m/2;
  fieldThresholds(group,garage,terrain,tintRing,edge);
  // The transverse slab and its two returns replace both guard lines here.
  for(const [a,b,top] of [
    ...[[west,roof+.32],[east,y+.2]].flatMap(([x,h])=>[
      [[x,north],[x,z-half],h],[[x,z+half],[x,south],h],
    ]),
    [[west,north],[east,north],y+.2],
    [[west,south],[east,south],y+.2],
  ]) {
    beam(group,'Lot L · concrete reveal',concrete,a,b,low-.25,top,.24);
    beam(group,'Lot L · coping',panelJoint,a,b,top-.06,top+.02,.31);
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const count=Math.ceil(len/spec.post_pitch_m);
    for(let i=0;i<=count;i++){
      const [x,z]=lineBetween(a,b,i/count);
      beam(group,'Lot L · railing upright',edge,[x-.025,z],[x+.025,z],top,top+spec.guard_m,.05);
      if(i && i<count) beam(group,'Lot L · reveal joint',panelJoint,
        [x-.02,z],[x+.02,z],low,top-.09,.26);
    }
    for(let i=1;i<=7;i++){
      const h=top+spec.guard_m*i/7;
      beam(group,'Lot L · horizontal guard rail',edge,a,b,h-.016,h+.016,i===7 ? .065 : .032);
    }
    const guard=beam(group,'Lot L · continuous guard',edge,a,b,low,top+spec.guard_m,.09);
    guard.visible=false;
    guard.userData.walkBlocker=true;
  }
  for(const [start,end] of [[north,z-half],[z+half,south]]){
    const walk=tintRing(rect(east,start,east+2.25,end),[],terrain,.132,
      groundMaterial('concrete',0xc6bfb0),'Hughes Terrace · guard walk');
    walk.userData.walkFinish=walk.userData.gradeSupport=true;
    group.add(walk);
    const bed=tintRing(rect(east+2.25,Math.max(10,start),east+4.1,Math.min(south-2,end)),[],terrain,.056,
      groundMaterial('soil',0x90765a),'Hughes Terrace · planted verge');
    group.add(bed);
  }
  const verge=spec.trees_xzh_m.map(([x,z,h])=>({
    xz_m:[x,z],ground_m:terrain.heightAt(x,z),form:'conifer',height_m:h,radius_m:h*.28,
  }));
  addTrees(group,verge,material(0x536744));
  const bush=new THREE.IcosahedronGeometry(1,1);
  for(let i=0;i<92;i++){
    const x=east+3.15+.28*Math.sin(i*2.7),z=11+1.06*i;
    if(Math.abs(z-bridge.axis_xz_m[0][1])<half+.8) continue;
    const plant=new THREE.Mesh(bush,i%3?hedge:plants);
    plant.name='Hughes Terrace · low planting';
    plant.scale.set(.53,.31+.11*Math.cos(i),.74);
    plant.position.set(x,terrain.heightAt(x,z)+.26,z);
    plant.rotation.y=i*.31;
    plant.castShadow=true;
    group.add(plant);
  }
}

function addFieldAccess(group, field, spec, terrain, tintRing) {
  const profile = drollingerFieldAccess(spec,terrain);
  if (!profile) return;
  const [a,b] = spec.garage.field_access.centerline_xz_m;
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const length = Math.hypot(dx,dz);
  const half = profile.width / 2;
  const edge = ([x,z], offset) => [x+dz/length*offset,z-dx/length*offset];
  // The mapped endpoint stops short of the modeled turf perimeter. Fill the
  // short gap at deck height, leaving the mapped approach endpoint in place.
  const probe = [b[0] + dx / length * 4, b[1] + dz / length * 4];
  const outline = campusRoadScope(field);
  const extensions = [-half, half].map((side) => {
    const end = edge(b, side);
    const [entry] = outline.segments(end, edge(probe, side))[0] ?? [];
    return entry ? Math.hypot(end[0] - entry[0], end[1] - entry[1]) + .20 : .20;
  });
  const run = Math.max(...extensions);
  const landing = [b[0] + dx / length * run, b[1] + dz / length * run];
  const material = groundMaterial('concrete', 0xc5bca8);
  for (const [start, end, name] of [
    [a, b, 'Drollinger Field · upper east ramp'],
    [b, landing, 'Drollinger Field · level approach to turf'],
  ]) {
    const ring = [edge(start,-half),edge(start,half),edge(end,half),edge(end,-half)];
    const concreteWalk = tintRing(ring, [], profile, 0, material, name);
    concreteWalk.userData.walkSurface = true;
    group.add(concreteWalk);
  }

  const rail = new THREE.CylinderGeometry(.025,.025,1,8);
  const up = new THREE.Vector3(0,1,0);
  for (const side of [-1,1]) {
    const start = edge(lineBetween(a,b,.12),side*half);
    const end = edge(b,side*half);
    for (const height of [.55, .97]) {
      const from = new THREE.Vector3(start[0],profile.heightAt(...start)+height,start[1]);
      const to = new THREE.Vector3(end[0],profile.heightAt(...end)+height,end[1]);
      const delta = to.clone().sub(from);
      const beam = new THREE.Mesh(rail,trim);
      beam.name = 'Drollinger Field · sloped approach handrail';
      beam.scale.y = delta.length();
      beam.position.copy(from.lerp(to,.5));
      beam.quaternion.setFromUnitVectors(up,delta.normalize());
      beam.userData.walkBlocker = true;
      group.add(beam);
    }
    const guardEnd = edge(landing, side * half);
    for (const height of [.55, .97]) {
      beam(group, 'Drollinger Field · landing guardrail', trim,
        end, guardEnd, profile.heightAt(...end) + height - .023, profile.heightAt(...end) + height + .023, .046)
        .userData.walkBlocker = true;
    }
    const stand = new THREE.Mesh(cube, trim);
    stand.name = 'Drollinger Field · landing rail post';
    stand.position.set(guardEnd[0], profile.heightAt(...guardEnd) + .47, guardEnd[1]);
    stand.scale.set(.066, .96, .066);
    stand.castShadow = true;
    group.add(stand);
    for (let i=0;i<=3;i++) {
      const [x,z] = lineBetween(start,end,i/3);
      const post = new THREE.Mesh(cube,trim);
      post.name = 'Drollinger Field · approach rail post';
      post.position.set(x,profile.heightAt(x,z)+.47,z);
      post.scale.set(.066,.96,.066);
      post.castShadow = true;
      group.add(post);
    }
  }
}

function addWestStair(group, spec, terrain, tintRing) {
  if (!spec) return;
  const { head, length, point, end } = stairFrame(spec);
  const top = terrain.heightAt(...head)+.165;
  const bottom = spec.elevation_m-terrain.referenceElevation;
  const stairs = buildMappedStairs({ centerline_xz_m:spec.centerline_xz_m }, {
    heightAt:(x,z) => (Math.hypot(x-head[0],z-head[1]) < 1e-4 ? top : bottom)-.25,
  }, { label:'Lot L · west exterior parking stair', width_m:spec.width_m, model_treads:spec.treads, handrails:true });
  group.add(stairs);
  for (const side of [-1,1]) {
    const offset = side*(spec.width_m/2+.115);
    const wall = beam(group,'Lot L · exterior stair cheek',concrete,point(.03,offset),point(end,offset),bottom-.24,top+.24,.28);
    wall.userData.walkBlocker = true;
  }
  const half = spec.width_m/2;
  const ring = [point(length-.04,-half),point(length-.04,half),point(end,half),point(end,-half)];
  const landing = tintRing(ring, [], { heightAt: () => bottom }, 0, deckConcrete, 'Lot L · lower exterior stair landing');
  landing.userData.walkSurface = true;
  bindGarageSurface(landing, { id: 'lot-l-west-pedestrian-landing', mode: 'walk', structure: 'Lot L',
    level: 'Lower outdoor landing', source_ids: spec.source_ids }, ring);
  group.add(landing);
  const back = beam(group,'Lot L · shadow at lower stair threshold',dark,point(end,-half),point(end,half),bottom-.1,top+.15,.12);
  back.userData.walkBlocker = true;
}

/** One mesh for many upright pieces. Each piece runs from a to b, and both ends have their own bottom and top. */
function pieces(group,name,finish,list,blocker=false) {
  const vertices=[];
  for (const { a, b, from, to, depth } of list) {
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if (length<.005) continue;
    const nx=-(b[1]-a[1])/length*depth/2, nz=(b[0]-a[0])/length*depth/2;
    const c=[];
    for (const [p,[low,high]] of [[a,from],[b,to]]) {
      for (const side of [-1,1]) for (const y of [low,high]) c.push([p[0]+nx*side,y,p[1]+nz*side]);
    }
    for (const face of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4]]) {
      for (const i of [0,1,2,0,2,3]) vertices.push(...c[face[i]]);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,finish);
  mesh.name=name;
  mesh.castShadow=mesh.receiveShadow=true;
  if (blocker) mesh.userData.walkBlocker=true;
  group.add(mesh);
  return mesh;
}

function addRecyclingYard(group,service,terrain,tintRing) {
  const yard=service.yard, ground=p=>terrain.heightAt(...p);
  const green=material(0x3f6a55), slat=material(0x51665b), screen=material(0x7f918a);
  const lay=(ring,finish,label,lift)=>{ const mesh=tintRing(ring,[],terrain,lift,finish,label); group.add(mesh); return mesh; };
  const mulch=groundMaterial('soil',0x7d6550), pale=groundMaterial('concrete',0xcfc7b6);
  for (const key of ['bed_xz_m','road_bed_xz_m','corner_bed_xz_m']) lay(yard[key],mulch,'Recycling Center · planted edge',.19);
  const along=(line,size,visit)=>{
    for (let i=1;i<line.length;i++) {
      const [a,b]=[line[i-1],line[i]], count=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/size));
      for (let n=0;n<count;n++) visit(lineBetween(a,b,n/count),lineBetween(a,b,(n+1)/count),n);
    }
  };
  // Clipped hedges with a slightly uneven face.
  const leaves=[[],[]];
  for (const line of service.hedges_xz_m) {
    let last=yard.hedge_height_m;
    along(line,.75,(a,b,n)=>{
      const next=yard.hedge_height_m+.07*Math.sin(n*2.3+a[0]);
      leaves[n%2].push({ a, b, from:[ground(a)-.1,ground(a)+last], to:[ground(b)-.1,ground(b)+next],
        depth:yard.hedge_width_m+.09*Math.sin(n*1.7+a[1]) });
      last=next;
    });
  }
  pieces(group,'Recycling Center · clipped hedge',hedge,leaves[0],true);
  pieces(group,'Recycling Center · clipped hedge, sunlit leaves',material(0x55694a),leaves[1],true);
  // Metal gates of narrow upright slats. The sliding one stands open along the hedge.
  const slats=[], frames=[];
  const [gateA,gateB]=service.gate_xz_m;
  const gates=[yard.open_gate_xz_m.slice(1),yard.side_gate_xz_m,yard.garage_gate_xz_m];
  for (const [a,b] of gates) {
    const count=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/.16), base=Math.max(ground(a),ground(b))+.2, head=base+1.95;
    for (let i=0;i<count;i++) {
      slats.push({ a:lineBetween(a,b,(i+.2)/count), b:lineBetween(a,b,(i+.8)/count), from:[base,head], to:[base,head], depth:.045 });
    }
    for (const y of [base,head-.06]) frames.push({ a, b, from:[y,y+.07], to:[y,y+.07], depth:.075 });
    for (const [p,q] of [[a,lineBetween(a,b,.03)],[lineBetween(a,b,.97),b]]) {
      frames.push({ a:p, b:q, from:[ground(p)-.1,head+.08], to:[ground(q)-.1,head+.08], depth:.09 });
    }
  }
  pieces(group,'Recycling Center · green metal gates',slat,slats,true);
  pieces(group,'Recycling Center · gate frames',green,frames);
  for (const p of [gateA,gateB]) {
    for (const shift of [.35,.95]) {
      const q=[p[0]+shift*.7+.5,p[1]-shift*.1+.75], y=ground(q);
      beam(group,'Recycling Center · yellow protection bollard',yellow,[q[0]-.06,q[1]],[q[0]+.06,q[1]],y,y+1.15,.12);
    }
  }
  roadPaint(group,terrain,gateA,gateB,.053,'Recycling Center · sliding gate track');
  // Screened chain-link climbs beside the outdoor stair, then an open fence closes the uphill side.
  const cloth=[], posts=[];
  const fence=(line,height,target)=>along(line,2.35,(a,b)=>{
    const low=ground(a)+.06, high=ground(b)+.06;
    target.push({ a, b, from:[low,low+height], to:[high,high+height], depth:.03 });
    posts.push({ a, b, from:[low+height,low+height+.055], to:[high+height,high+height+.055], depth:.055 });
    for (const [p,y] of [[a,low],[b,high]]) posts.push({ a:[p[0]-.035,p[1]], b:[p[0]+.035,p[1]], from:[y-.2,y+height+.07], to:[y-.2,y+height+.07], depth:.07 });
  });
  const open=[];
  fence(yard.screen_fence_xz_m,yard.fence_height_m,cloth);
  fence(yard.back_fence_xz_m,yard.back_fence_height_m,open);
  pieces(group,'Recycling Center · screened chain-link fence',screen,cloth,true);
  const wire=new THREE.MeshStandardMaterial({ color:0x4d7563, transparent:true, opacity:.34, depthWrite:false, roughness:.9, side:THREE.DoubleSide });
  pieces(group,'Recycling Center · open chain-link fence',wire,open,true).castShadow=false;
  pieces(group,'Recycling Center · green fence posts and rails',green,posts);
  // Outdoor concrete stair with metal handrails.
  const { walk_xz_m:walk, centerline_xz_m:line, width_m:width, treads }=yard.stair;
  const band=(points,half)=>{
    const [left,right]=[[],[]];
    points.forEach((p,i)=>{
      const [a,b]=[points[Math.max(0,i-1)],points[Math.min(points.length-1,i+1)]], size=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const nx=-(b[1]-a[1])/size*half, nz=(b[0]-a[0])/size*half;
      left.push([p[0]+nx,p[1]+nz]); right.unshift([p[0]-nx,p[1]-nz]);
    });
    return [...left,...right];
  };
  for (const [points,label] of [[walk,'Recycling Center · walk from Leavey Road to the outdoor stair'],[yard.back_walk_xz_m,'Recycling Center · concrete path above the yard']]) {
    const mesh=lay(band(points,width/2),pale,label,.2);
    mesh.userData.walkSurface=mesh.userData.walkFinish=true;
  }
  group.add(buildMappedStairs({ centerline_xz_m:line },terrain,{ label:'Recycling Center · outdoor concrete stair', width_m:width, model_treads:treads, handrails:true }));
  // Loose equipment, planting and the umbrella over the garden.
  for (const { xz_m:[x,z], heading_deg:heading, size_m:[length,depth,height], color } of yard.containers) {
    const t=heading*Math.PI/180, dx=Math.cos(t)*length/2, dz=Math.sin(t)*length/2, y=ground([x,z])+.15;
    const a=[x-dx,z-dz], b=[x+dx,z+dz];
    pieces(group,'Recycling Center · dumpster',material(color),[{ a, b, from:[y,y+height], to:[y,y+height], depth }],true);
    pieces(group,'Recycling Center · dumpster load',dark,[{ a:lineBetween(a,b,.05), b:lineBetween(a,b,.95), from:[y+height-.05,y+height+.015], to:[y+height-.05,y+height+.015], depth:depth*.86 }]);
  }
  const bush=new THREE.IcosahedronGeometry(1,1), leaf=[plants,material(0x55743d)];
  yard.shrubs_xzrh_m.forEach(([x,z,r,h],i)=>{
    const mesh=new THREE.Mesh(bush,leaf[i%2]);
    mesh.name='Recycling Center · garden shrub';
    mesh.position.set(x,ground([x,z])+h*.45,z); mesh.scale.set(r,h*.55,r); mesh.castShadow=mesh.receiveShadow=true; group.add(mesh);
  });
  const [ux,uz]=yard.umbrella_xz_m, uy=ground([ux,uz]);
  beam(group,'Recycling Center · umbrella pole',trim,[ux-.03,uz],[ux+.03,uz],uy,uy+2.35,.06);
  const shade=new THREE.Mesh(new THREE.ConeGeometry(1.5,.6,8),material(0xeee9dc));
  shade.name='Recycling Center · white umbrella'; shade.position.set(ux,uy+2.45,uz); shade.castShadow=true; group.add(shade);
  const [hx,hz]=yard.hydrant_xz_m, hy=ground([hx,hz])+.12, hydrant=new THREE.Group();
  hydrant.name='Leavey Road · yellow fire hydrant';
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.62,12),yellow), cap=new THREE.Mesh(new THREE.SphereGeometry(.14,12,6),yellow);
  barrel.position.set(hx,hy+.31,hz); cap.position.set(hx,hy+.63,hz); barrel.castShadow=cap.castShadow=true;
  barrel.name=cap.name='Leavey Road · yellow fire hydrant';
  hydrant.add(barrel,cap); group.add(hydrant);
  beam(group,'Leavey Road · hydrant side cap',yellow,[hx-.2,hz],[hx+.2,hz],hy+.36,hy+.5,.14);
  group.add(buildGardenGrasses(yard,terrain,'Leavey Road · bunchgrasses beside the stair'));
}

export function buildDrollingerGarage(field, spec, terrain, tintRing) {
  function pavement(surface, ring, finish, label, lift = .25) {
    const mesh = tintRing(ring, [], surface, lift, finish, label);
    group.add(mesh);
    return mesh;
  }
  const garage=spec.garage;
  const group=new THREE.Group();
  group.name='Drollinger Parking Plaza · Lot L and Recycling Center';
  const local=y=>y-terrain.referenceElevation;
  const roof=local(spec.deck_elevation_m), upper=local(garage.upper_floor_elevation_m);
  const lower=local(garage.lower_floor_elevation_m), base=lower-.72;
  const outline=field.footprint_xz_m;
  const main=garage.main, service=garage.service;
  const portal=drollingerPortalPavement(spec,terrain);
  let upperOutline=outline;
  if (main.interior_rise) {
    const [ax,az]=main.profile.at(-2);
    const [outerWest,outerEast]=main.opening_xz_m;
    const [innerWest,innerEast]=main.interior_rise.inner_xz_m;
    const mouth=outline.findIndex(([x,z])=>Math.hypot(x-ax,z-az)<.025);
    if (mouth>=0) {
      upperOutline=outline.toSpliced(mouth,1,outerEast,innerEast,innerWest,outerWest);
      const rampFloor={heightAt:(x,z)=>THREE.MathUtils.lerp(portal.heightAt(x,z),upper,
        THREE.MathUtils.clamp((z-az)/(innerWest[1]-az),0,1))};
      pavement(rampFloor,[outerWest,outerEast,innerEast,innerWest],deckConcrete,'Lot L · lower vehicle threshold and interior transition',0);
    }
  }
  eastReveal(group,terrain,garage,roof,tintRing);
  addFieldAccess(group,field,spec,terrain,tintRing);
  addWestStair(group, garage.west_stair, terrain, tintRing);
  for (const [key, label, y, ring] of [
    ['lower', 'Lower parking floor', lower, outline], ['upper', 'Upper parking floor', upper, upperOutline],
  ]) {
    const deck = pavement({ heightAt: () => y }, ring, deckConcrete, 'Lot L · ' + label, 0);
    bindGarageSurface(deck, { id: `lot-l-${key}-parking-floor`, mode: 'drive', structure: 'Lot L', level: label,
      source_ids: garage.source_ids, endpoint: key === 'upper' ? garage.drive_endpoint.id : null }, ring);
  }
  pavement({ heightAt: () => roof - .47 }, outline, deckConcrete, 'Lot L · Field roof underside', 0);
  for (const [a,b] of garage.retained_walls_xz_m) beam(group,'Lot L · retained concrete wall',concrete,a,b,base,roof+.12,.39);
  bays(group,garage.street_wall_xz_m,garage.open_bays,lower,upper,roof);
  endWall(group,main.wall_xz_m,main.opening_xz_m,upper+2.52,roof+.28,base);
  const [sl,sr]=service.opening_xz_m;
  endWall(group,service.wall_xz_m,service.opening_xz_m,lower+2.66,upper-.23,base);
  beam(group,'Recycling Center · upper concrete guard',concrete,sl,sr,upper-.24,upper+.90,.54);
  beam(group,'Recycling Center · projecting concrete roof beam',concrete,sl,sr,roof-1.08,roof+.14,.55);
  for (const p of garage.interior_columns_xz_m) {
    beam(group,'Lot L · concrete parking column',concrete,[p[0]-.24,p[1]],[p[0]+.24,p[1]],lower-.1,roof-.43,.48);
  }
  for (const [i,x] of [-427.0,-420.85,-414.7].entries()) beam(group,'Lot L · lit parking level behind the portal',garageInterior(i,i===1),
    [x,2.9],[x+6.15,2.9],upper-.12,roof-.43,.20);
  beam(group,'Recycling Center · recessed loading wall',material(0x7a7568),[-542.9,107.6],[-542.9,126.8],lower-.1,upper-.31,.18);
  const [tx,tz]=main.tower_xz_m;
  beam(group,'Lot L · stair tower',concrete,[tx-1.14,tz],[tx+1.14,tz],lower-.40,roof+2.2,2.62);
  beam(group,'Lot L · stair tower opening',dark,[tx-.40,tz-1.32],[tx+.40,tz-1.32],roof-.11,roof+1.10,.053);
  for (const approach of [main,service]) {
    const surface={heightAt:(x,z)=>{
      const {distance,elevation}=nearestProfile(approach.profile,x,z);
      const blend=1-THREE.MathUtils.smoothstep(distance,approach.grade_half_width_m-.4,approach.grade_half_width_m+2);
      const [endX,endZ]=approach.profile.at(-2);
      const finishLift = approach===main && portal ? .085 : .227;
      const surfacing=THREE.MathUtils.lerp(.025,finishLift,THREE.MathUtils.smoothstep(Math.hypot(x-endX,z-endZ),.25,5));
      return THREE.MathUtils.lerp(terrain.heightAt(x,z),local(elevation),blend)+surfacing;
    }};
    pavement(surface,approach.apron_xz_m,approach===main && portal ? groundMaterial('asphalt') : paving,approach.label,0);
  }
  for (const ring of main.island_rings_xz_m) {
    pavement(terrain,ring,plants,'Lot L · entrance planting island',.34);
    for (const [i,a] of ring.entries()) {
      const b=ring[(i+1)%ring.length], y=terrain.heightAt(...lineBetween(a,b,.5));
      beam(group,'Lot L · raised island curb',concrete,a,b,y+.15,y+.36,.16);
    }
  }
  addRecyclingYard(group,service,terrain,tintRing);
  for (const [i, line] of main.stop_bars_xz_m.entries()) {
    const bar = roadPaint(group, terrain, ...line, .30, 'Lot L · junction stop line');
    registerStopLine(bar, { id: `lot-l-junction-${i + 1}`, line, width_m: .30, source_ids: main.source_ids });
  }
  namePanel(group,['DROLLINGER','PARKING PLAZA'],-417.48,-11.77,upper+2.82,Math.PI,5.8,.63);
  const { sign } = service.yard;
  namePanel(group,sign.lines,...sign.xz_m,roof-1.45,-Math.PI/2,...sign.size_m,material(0x2c67b0));
  return group;
}
