import { registerStopLine } from './campus-transport.js';
import { campusRoadScope } from './campus-road-scope.js';
import { bindGarageSurface } from './campus-mobility-areas.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { garageInterior } from './garage-interior.js?v=b3g';
import { addTrees } from './landscape.js?v=b8a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { cutSurfaceOpening } from './terrain-grid.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { signLettering } from './campus-sign-lettering.js';
import { buildMappedStairs } from './campus-stairs.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=b7a';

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
      if (outward > -2.6 && blend>0) {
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
      const blend=THREE.MathUtils.smoothstep(x,w-.12,w+1.2)*(1-THREE.MathUtils.smoothstep(x,e+1.3,e+3.2))*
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
// finishes and the physical apron out of the descending flight. The walking line
// follows the steps, so it stays.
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
}

/** Where the ground of the map is cut away for the stair at Hughes Terrace. */
export function drollingerCoreRecess(core) {
  if (!core) return () => false;
  const [l,,r,b]=core.stair_xz_m, north=core.lift_xz_m[3];
  return (x,z) => x>=l && x<=r && z>=north && z<=b;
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

export function maskDrollingerStairGround(material, spec, reveal, down) {
  if (!spec) return;
  const vec = ([x,z]) => `vec2(${x.toFixed(5)},${z.toFixed(5)})`;
  const [p,q]=reveal?.corner_xz_m ?? [];
  // The north-east corner of the bank is cut off, there the ground of the street goes on
  const corner=p ? ` && (lotLGround.x-(${p[0].toFixed(5)}))*(${(q[1]-p[1]).toFixed(5)})-(lotLGround.y-(${p[1].toFixed(5)}))*(${(q[0]-p[0]).toFixed(5)})<0.` : '';
  const well=reveal ? `if(all(greaterThan(lotLGround,${vec(reveal.bounds_xz_m.slice(0,2))})) &&
    all(lessThan(lotLGround,${vec(reveal.bounds_xz_m.slice(2))}))${corner}) discard;` : '';
  const cut = `${well}
${[spec,down].filter(Boolean).map(stair => {
      const { head, end, forward, left } = stairFrame(stair);
      return `{ vec2 q = lotLGround - ${vec(head)};
      float along = dot(q, ${vec(forward)}), across = dot(q, ${vec(left)});
      if (along > 0.018 && along < ${end.toFixed(5)} && abs(across) < ${(stair.width_m/2).toFixed(5)}) discard; }`;
    }).join('\n')}`;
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

function bays(group, ends, intervals, lower, upper, roof, door) {
  const [a,b]=ends;
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const inside=[(a[1]-b[1])/length,(b[0]-a[0])/length];
  const line=t=>lineBetween(a,b,t);
  const recess=(t,depth)=>line(t).map((value,index)=>value+inside[index]*depth);
  const segment=(name,finish,from,to,floor,top,depth)=>beam(group,name,finish,line(from),line(to),floor,top,depth);
  const header=roof-.89, upperSill=upper+.92, lowerHead=upper-.50;
  segment('Lot L · continuous concrete roof fascia',concrete,0,1,header,roof+.18,.54);
  // The sill of the upper floor is open where the north stair comes in
  const doors=[...(door ?? [])].sort((p,q)=>p[0]-q[0]), runs=[[0,1]];
  for (const [from,to] of doors) runs.splice(-1,1,[runs.at(-1)[0],from/length],[to/length,1]);
  for (const [from,to] of runs) segment('Lot L · upper deck concrete spandrel',concrete,from,to,lowerHead,upperSill,.44);
  for (const [from,to] of doors) segment('Lot L · threshold of the street stair',concrete,from/length,to/length,lowerHead,upper-.02,.44);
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
      for (const [l,r] of runs) if (Math.min(to,r)>Math.max(from,l)) segment('Lot L · upper opening metal rail',trim,Math.max(from,l),Math.min(to,r),upperSill+.05,upperSill+.102,.046);
      for (const y of [lower+.76,lower+.96]) segment('Lot L · lower ventilation guard',trim,from,to,y,y+.032,.035);
    }
    previous=to;
  }
  for (let metre=2.7;metre<length-.4;metre+=2.7) {
    const t=metre/length;
    segment('Lot L · board-form fascia joint',panelJoint,t,t+.017/length,header,roof+.165,.546);
    if (!door || metre<door[0]-.1 || metre>door[1]) segment('Lot L · board-form deck joint',panelJoint,t,t+.017/length,lowerHead,upperSill,.448);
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
  return THREE.MathUtils.lerp(garage.east_reveal.turf_m,entry.street_m,THREE.MathUtils.clamp((x-left)/(right-left),0,1))-reference;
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
        const core=spec.stair_core, from=side>0 ? core.flights[0].from[0]+core.stair_width_m/2 : core.lift_xz_m[2];
        a[0]=from;
        if(side>0) {
          const p=[w,z+side], q=[core.flights[0].from[0]-core.stair_width_m/2,z+side];
          for(let i=1;i<=7;i++) beam(group,'Lot L · bridge rail',metal,p,q,floor+spec.guard_m*i/7-.018,floor+spec.guard_m*i/7+.018,.05);
          const stop=beam(group,'Lot L · bridge guard',metal,p,q,floor,floor+spec.guard_m,.08);
          stop.visible=false;
          stop.userData.walkBlocker=true;
        }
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
  const core=spec.stair_core;
  const [turn,bend]=spec.corner_xz_m ?? [[east,north],[east,north]];
  // The bank is planted earth that falls from the street to the foot of the garage wall. It stays clear of the stair and of the light court.
  const slope=(x)=>THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(x,west,east),west,east,spec.lower_m,spec.bank_top_m)-terrain.referenceElevation;
  const [,,courtEast,courtSouth]=core.court_xz_m;
  const [,liftNorth,liftEast,liftSouth]=core.lift_xz_m;
  for (const ring of [[[west,north],turn,...(spec.corner_xz_m ? [bend] : []),[east,liftNorth],[west,liftNorth]],...[[liftEast,liftNorth,east,spec.mid_entry.axis_xz_m[0][1]-spec.mid_entry.width_m/2+.05],[courtEast,liftSouth,east,courtSouth],[west,courtSouth,east,south]].map((box)=>rect(...box))]) {
    const bank=tintRing(ring,[],{ heightAt:slope },0,groundMaterial('soil',0x8a7a5c),'Hughes Terrace · planted bank below the street');
    bank.receiveShadow=true;
    group.add(bank);
  }
  const bridge=spec.mid_entry;
  const z=bridge.axis_xz_m[0][1],half=bridge.width_m/2;
  fieldThresholds(group,garage,terrain,tintRing,edge);
  // The transverse slab and its two returns replace both guard lines here.
  for(const [a,b,top] of [
    ...[[west,roof+.32],[east,y+.2]].flatMap(([x,h])=>[
      [[x,x===east ? bend[1] : north],[x,z-half],h],[[x,z+half],[x,south],h],
    ]),
    [[west,north],turn,y+.2],
    [turn,bend,y+.2],
    [[west,south],[east,south],y+.2],
  ]) {
    beam(group,'Lot L · concrete reveal',concrete,a,b,(a[0]===b[0] && a[0]===east ? slope(east) : low)-.45,top,.24);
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
  // Bark mulch from the guard to the kerb, no walk on this side of the street
  for(const side of [-half,half]) beam(group,'Drollinger bridge · concrete edge at the street',concrete,[east,z+side],[spec.kerb_x_m+.1,z+side],y-.3,y+.1,.16);
  for(const [start,end] of [[bend[1]+3.2,z-half],[z+half,south-2]]){
    group.add(tintRing(rect(east+.16,start,spec.kerb_x_m,end),[],terrain,.056,
      groundMaterial('soil',0x90765a),'Hughes Terrace · mulch verge under the pines'));
  }
  const verge=spec.trees_xzh_m.map(([x,z,h])=>({
    xz_m:[x,z],ground_m:terrain.heightAt(x,z),form:'conifer',height_m:h,radius_m:h*.28,
  }));
  addTrees(group,verge,material(0x536744));
  const bush=new THREE.IcosahedronGeometry(1,1);
  const bloom=material(0x84406f);
  for(let i=0;i<150;i++){
    const x=east-.55+.38*Math.sin(i*2.7),z=north+2+.72*i;
    if(z<bend[1]+.8 || z>south-1 || Math.abs(z-bridge.axis_xz_m[0][1])<half+.8) continue;
    const plant=new THREE.Mesh(bush,i%5===0?hedge:i%2?bloom:plants);
    plant.name='Hughes Terrace · bougainvillea along the guard';
    plant.scale.set(.62,.72+.2*Math.cos(i),.66);
    plant.position.set(x,y+.35+.12*Math.sin(i*1.3),z);
    plant.rotation.y=i*.31;
    plant.castShadow=true;
    group.add(plant);
  }
  addStairCore(group,core,terrain,tintRing,edge,west);
}

/** Lift tower and two-flight stair at the Hughes Terrace bridge, with the sunken court beside the stair. Sizes from the 2023 lidar. */
function addStairCore(group,core,terrain,tintRing,metal,west) {
  const at=(v)=>v-terrain.referenceElevation;
  const rect=([l,t,r,b])=>[[l,t],[r,t],[r,b],[l,b]];
  const floor=(ring,v,name,finish=deckConcrete)=>{
    const mesh=tintRing(ring,[],{ heightAt:()=>at(v) },0,finish,name);
    mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  };
  const wall=(a,b,from,to,name='Lot L · east stair wall',depth=.2)=>{
    const mesh=beam(group,name,concrete,a,b,at(from),at(to),depth);
    mesh.userData.walkBlocker=true;
  };
  // Lift tower
  const [l,t,r,b]=core.lift_xz_m;
  // The tower above the street is the building outline way/420830574. Its shaft goes on down beside the lower landing.
  const shaft=beam(group,'Lot L · east lift shaft below the bridge',concrete,[l,(t+b)/2],[r,(t+b)/2],at(core.lower_m-.3),at(core.deck_m)-.45,b-t);
  shaft.userData.walkBlocker=true;
  beam(group,'Lot L · east lift tower roof edge',panelJoint,[l-.05,(t+b)/2],[r+.05,(t+b)/2],at(core.lift_top_m-.16),at(core.lift_top_m)+.03,b-t+.1);
  beam(group,'Lot L · slab between the lift tower and the field wall',concrete,[west,(t+b)/2],[l,(t+b)/2],at(core.deck_m)-.3,at(core.deck_m)-.06,b-t);
  for (const v of [core.deck_m+1.35,core.deck_m+2.7]) beam(group,'Lot L · tower formwork joint',panelJoint,[l-.012,(t+b)/2],[r+.012,(t+b)/2],at(v),at(v)+.025,b-t+.024);
  for (const [level,label] of [[core.deck_m,'street level'],[core.upper_m,'upper parking level']]) {
    const cx=(l+r)/2;
    beam(group,`Lot L · east lift door, ${label}`,metal,[cx-.55,b+.02],[cx+.55,b+.02],at(level)+.02,at(level)+2.12,.05);
    beam(group,`Lot L · east lift door joint, ${label}`,dark,[cx-.012,b+.05],[cx+.012,b+.05],at(level)+.02,at(level)+2.12,.02);
    beam(group,`Lot L · east lift door frame, ${label}`,trim,[cx-.68,b+.012],[cx+.68,b+.012],at(level)+2.12,at(level)+2.24,.07);
  }
  // Flights, each from its upper to its lower end
  for (const { from, to, top_m:top, bottom_m:bottom, risers } of core.flights) {
    const rise=(top-bottom)/risers, length=to[1]-from[1], run=length/(risers-1), half=core.stair_width_m/2, x=from[0];
    const line=[], posts=[];
    for (let i=0;i<risers-1;i++) {
      const v=top-rise*(i+1), z=from[1]+run*(i+.5);
      const step=new THREE.Mesh(cube,deckConcrete);
      step.name='Lot L · east exterior stair tread';
      step.scale.set(half*2,rise+.2,Math.abs(run)+.02);
      step.position.set(x,at(v)-(rise+.2)/2,z);
      step.castShadow=step.receiveShadow=true;
      step.userData.walkSurface=step.userData.walkStair=true;
      group.add(step);
      const nosing=new THREE.Mesh(cube,panelJoint);
      nosing.name='Lot L · east stair nosing';
      nosing.scale.set(half*2,.012,.05);
      nosing.position.set(x,at(v)+.004,from[1]+run*i+Math.sign(run)*.03);
      group.add(nosing);
    }
    for (const side of [-1,1]) {
      const px=x+side*(half-.07);
      for (const h of [.5,.94]) line.push({ a:[px,from[1]], b:[px,to[1]], from:[at(top)+h-.02,at(top)+h+.02], to:[at(bottom)+h-.02,at(bottom)+h+.02], depth:.04 });
      for (let i=0;i<=3;i++) { const v=THREE.MathUtils.lerp(top,bottom,i/3), pz=THREE.MathUtils.lerp(from[1],to[1],i/3); posts.push({ a:[px-.02,pz], b:[px+.02,pz], from:[at(v)-.1,at(v)+.94], to:[at(v)-.1,at(v)+.94], depth:.04 }); }
    }
    pieces(group,'Lot L · east stair handrail',metal,line);
    pieces(group,'Lot L · east stair rail post',metal,posts);
  }
  for (const { ring_xz_m:ring, level_m:v, name } of core.landings) {
    const mesh=floor(ring,v,name);
    mesh.userData.walkSurface=true;
    bindGarageSurface(mesh,{ id:core.id+'/'+Math.round(v*10), mode:'walk', structure:'Lot L', level:name, source_ids:core.source_ids },ring);
    const xs=ring.map(([x])=>x), zs=ring.map(([,z])=>z), mid=(Math.min(...zs)+Math.max(...zs))/2;
    beam(group,'Lot L · east stair landing slab',concrete,[Math.min(...xs),mid],[Math.max(...xs),mid],at(v)-.24,at(v)-.01,Math.max(...zs)-Math.min(...zs));
  }
  // Walls: beside the garage, between the flights, beside the court, at the turn
  const [cl,ct,cr,cb]=core.court_xz_m, sl=core.stair_xz_m[0], sr=core.stair_xz_m[2], st=core.stair_xz_m[1], sb=core.stair_xz_m[3];
  wall([sl,core.lift_xz_m[3]],[sl,sb],core.lower_m,core.deck_m-.05);
  wall([sl,sb],[sr,sb],core.court_m,core.turn_m+1.05);
  wall([sr,sb],[sr,core.flights[0].to[1]],core.court_m,core.turn_m+1.05,'Lot L · east stair wall',.14);
  pieces(group,'Lot L · wall under the east stair flight',concrete,[{ a:[sr,st], b:[sr,core.flights[0].to[1]], from:[at(core.court_m),at(core.deck_m)-.35], to:[at(core.court_m),at(core.turn_m)-.2], depth:.14 }],true);
  const mid=(core.flights[0].from[0]+core.flights[1].from[0])/2;
  pieces(group,'Lot L · wall between the stair flights',concrete,[{ a:[mid,st], b:[mid,core.flights[0].to[1]], from:[at(core.upper_m)-.1,at(core.deck_m)-.25], to:[at(core.upper_m)-.1,at(core.turn_m)-.1], depth:.09 }],true);
  floor(rect(core.court_xz_m),core.court_m,'Lot L · sunken light court beside the stair');
  wall([cr,ct],[cr,cb],core.court_m-.2,core.court_rim_m);
  wall([cl,cb],[cr,cb],core.court_m-.2,core.court_rim_m-.4);
  // Doors from the upper landing into the garage: walking outdoors ends here
  const [dl,dt,dr,db]=[core.stair_xz_m[0],core.lift_xz_m[3],core.lift_xz_m[2],st];
  beam(group,'Lot L · door from the east stair into the upper parking level',dark,[dl+.13,(dt+db)/2-.95],[dl+.13,(dt+db)/2+.95],at(core.upper_m)+.02,at(core.upper_m)+2.2,.05).userData.walkBlocker=true;
  wall([dr,dt],[dr,db],core.upper_m-.2,core.deck_m-.4);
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
  const top = spec.head_m ? spec.head_m-terrain.referenceElevation : terrain.heightAt(...head)+.165;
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

/** Short stair from the LMU Drive sidewalk up to the upper parking level. Walking outdoors ends at its head. */
function addNorthStair(group, spec, terrain, tintRing, place='north') {
  if (!spec) return;
  const at=(v)=>v-terrain.referenceElevation, [foot,top]=spec.centerline_xz_m, low=at(spec.foot_m), high=at(spec.elevation_m);
  const length=Math.hypot(top[0]-foot[0],top[1]-foot[1]), dx=(top[0]-foot[0])/length, dz=(top[1]-foot[1])/length, half=spec.width_m/2;
  const point=(m,side)=>[foot[0]+dx*m-dz*side,foot[1]+dz*m+dx*side];
  group.add(buildMappedStairs({ centerline_xz_m:spec.centerline_xz_m }, {
    heightAt:(x,z) => (Math.hypot(x-foot[0],z-foot[1])<1e-4 ? low : high)-.25,
  }, { label:place==='north' ? 'Lot L · north stair from LMU Drive' : 'Lot L · west stair from Leavey Road', width_m:spec.width_m, model_treads:spec.treads, handrails:true }));
  const end=Math.hypot(spec.head_xz_m[0]-foot[0],spec.head_xz_m[1]-foot[1]);
  const ring=[point(length-.04,-half),point(length-.04,half),point(end,half),point(end,-half)];
  const landing=tintRing(ring,[],{ heightAt:()=>high },0,deckConcrete,`Lot L · head of the ${place} stair`);
  landing.userData.walkSurface=true;
  bindGarageSurface(landing,{ id:spec.id+'/head', mode:'walk', structure:'Lot L', level:'Upper parking floor, threshold', source_ids:spec.source_ids },ring);
  group.add(landing);
  beam(group,`Lot L · upper parking level behind the ${place} stair`,dark,point(end,-half),point(end,half),high-.05,high+2.35,.06).userData.walkBlocker=true;
  if (spec.down) {
    const down=spec.down, frame=stairFrame(down), start=at(down.head_m), bottom=at(down.elevation_m), w=down.width_m/2, last=down.width_m/2+.06;
    group.add(buildMappedStairs({ centerline_xz_m:down.centerline_xz_m }, {
      heightAt:(x,z) => (Math.hypot(x-frame.head[0],z-frame.head[1])<1e-4 ? start : bottom)-.25,
    }, { label:'Lot L · north stair down to the lower parking level', width_m:down.width_m, model_treads:down.treads, handrails:true }));
    const pad=[frame.point(frame.length-.04,-w),frame.point(frame.length-.04,w),frame.point(frame.end,w),frame.point(frame.end,-w)];
    const floor=tintRing(pad,[],{ heightAt:()=>bottom },0,deckConcrete,'Lot L · foot of the north stair down');
    floor.userData.walkSurface=true;
    bindGarageSurface(floor,{ id:spec.id+'/down-foot', mode:'walk', structure:'Lot L', level:'Lower parking floor, threshold', source_ids:down.source_ids },pad);
    group.add(floor);
    beam(group,'Lot L · doorway of the north stair down',dark,frame.point(frame.end+.02,-w),frame.point(frame.end+.02,w),bottom-.1,at(spec.elevation_m)-.5,.1).userData.walkBlocker=true;
    // The side towards the walk carries the walk and the stair up. The other side is a low edge that slopes with the bed.
    const walkSide=[-1,1].sort((i,j)=>Math.hypot(...frame.point(0,i*last).map((n,k)=>n-foot[k]))-Math.hypot(...frame.point(0,j*last).map((n,k)=>n-foot[k])))[0];
    const riseFrom=frame.length+down.landing_length_m-2.1, low0=bottom-.25, cheeks=[];
    const cheek=(side,p,q,hp,hq)=>cheeks.push({ a:frame.point(p,side*last), b:frame.point(q,side*last), from:[low0,hp], to:[low0,hq], depth:.12 });
    cheek(walkSide,-.05,riseFrom,start+.03,low+.03);
    cheek(walkSide,riseFrom,frame.end,low+.03,high+.03);
    cheek(-walkSide,-.05,frame.end,start+.16,at(down.cheek_low_m));
    pieces(group,'Lot L · concrete sides of the north stair down',concrete,cheeks,true);
  }
  if (spec.walk_xz_m) {
    // Level walk over the bank, with solid sides and rails up to the wall
    const [a,b]=spec.walk_xz_m, away=(m,side)=>point(m-Math.hypot(foot[0]-a[0],foot[1]-a[1]),side), long=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const from=1.6, start=terrain.heightAt(...a)+.165, level=(m)=>THREE.MathUtils.lerp(start,low,THREE.MathUtils.clamp(m/from,0,1));
    const ring=[away(.2,-half),away(.2,half),away(long,half),away(long,-half)];
    const slab=tintRing(ring,[],{ heightAt:(x,z)=>level((x-a[0])*dx+(z-a[1])*dz) },0,deckConcrete,`Lot L · level walk to the ${place} stair`);
    slab.userData.walkSurface=true;
    group.add(slab);
    const wallTo=long+length+.1, sides=[], bars=[], stands=[];
    for (const side of [-half-.07,half+.07]) {
      sides.push({ a:away(from,side), b:away(wallTo,side), from:[low-2.3,low-2.3], to:[low+.05,low+.05], depth:.14 });
      for (const h of [.55,1.12]) bars.push({ a:away(from,side), b:away(long,side), from:[low+h-.022,low+h+.022], to:[low+h-.022,low+h+.022], depth:.044 });
      for (let i=0;i<=3;i++) { const p=away(from+(long-from)*i/3,side); stands.push({ a:[p[0]-.022,p[1]], b:[p[0]+.022,p[1]], from:[low,low+1.13], to:[low,low+1.13], depth:.044 }); }
      sides.push({ a:away(long,side), b:away(wallTo,side), from:[low,low+1.15], to:[low,high+1.0], depth:.14 });
    }
    pieces(group,`Lot L · concrete sides of the ${place} stair`,concrete,sides,true);
    pieces(group,`Leavey Road · rails of the ${place} garage stair`,trim,bars,true);
    pieces(group,`Leavey Road · rail posts of the ${place} garage stair`,trim,stands,true);
    return;
  }
  for (const ring of spec.beds_xz_m ?? []) {
    const bed=tintRing(ring,[],terrain,.035,groundMaterial('soil',0x90765a),'LMU Drive · mulch bed at the north garage stair');
    bed.userData.walkSurface=true;
    group.add(bed);
  }
  // Level rails of the walk between the bed and the stair, and the rail at the kerb
  const rails=[], posts=[];
  for (const side of [-half-.08,half+.08]) {
    const a=point(-3.1,side), b=point(-.05,side), ga=terrain.heightAt(...a), gb=terrain.heightAt(...b);
    for (const h of [.25,.45,.65,.85,1.02]) rails.push({ a, b, from:[ga+h-.018,ga+h+.018], to:[gb+h-.018,gb+h+.018], depth:.035 });
    for (let i=0;i<=3;i++) { const p=lineBetween(a,b,i/3), y=terrain.heightAt(...p); posts.push({ a:[p[0]-.022,p[1]], b:[p[0]+.022,p[1]], from:[y-.1,y+1.03], to:[y-.1,y+1.03], depth:.044 }); }
  }
  const [a,b]=spec.street_rail_xz_m, y=(p)=>terrain.heightAt(...p)+.16;
  for (const h of [.52,1.02]) rails.push({ a, b, from:[y(a)+h-.022,y(a)+h+.022], to:[y(b)+h-.022,y(b)+h+.022], depth:.044 });
  for (let i=0;i<=4;i++) { const p=lineBetween(a,b,i/4); posts.push({ a:[p[0]-.024,p[1]], b:[p[0]+.024,p[1]], from:[y(p)-.1,y(p)+1.03], to:[y(p)-.1,y(p)+1.03], depth:.048 }); }
  pieces(group,'LMU Drive · rails of the north garage stair',trim,rails,true);
  pieces(group,'LMU Drive · rail posts of the north garage stair',trim,posts,true);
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
  bays(group,garage.street_wall_xz_m,garage.open_bays,lower,upper,roof,[garage.north_stair?.wall_m,garage.west_up?.wall_m].filter(Boolean));
  addNorthStair(group,garage.north_stair,terrain,tintRing);
  addNorthStair(group,garage.west_up,terrain,tintRing,'west');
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
      // The yard lies on the measured ground. Only the last metres rise to the garage floor.
      const near=approach.on_ground_beyond_m ? 1-THREE.MathUtils.smoothstep(Math.hypot(x-endX,z-endZ),approach.on_ground_beyond_m-4,approach.on_ground_beyond_m) : 1;
      const finishLift = approach===main && portal ? .085 : .227;
      const surfacing=THREE.MathUtils.lerp(.025,finishLift,THREE.MathUtils.smoothstep(Math.hypot(x-endX,z-endZ),.25,5));
      return THREE.MathUtils.lerp(terrain.heightAt(x,z),local(elevation),blend*near)+surfacing;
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
