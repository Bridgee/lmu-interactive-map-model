import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { addTrees } from './landscape.js?v=quality';
import { buildMappedStairs, mappedStairProfile } from './campus-stairs.js';

const cube = new THREE.BoxGeometry(1, 1, 1);
const concrete = groundMaterial('concrete', 0xc9c7bd);
const footing = new THREE.MeshStandardMaterial({ color: 0xb5b4a9, roughness: .96 });
const metal = new THREE.MeshStandardMaterial({ color: 0x6d7878, roughness: .52, metalness: .28 });
const wood = new THREE.MeshStandardMaterial({ color: 0x95735a, roughness: .86 });
const leaf = new THREE.MeshStandardMaterial({ color: 0x617248, roughness: .94 });
const soil = groundMaterial('soil', 0x776452);
const stairLamp = new THREE.MeshStandardMaterial({color:0xb6a587,roughness:.6,emissive:0xffc98c,emissiveIntensity:0});
stairLamp.userData.nightGlow='evening';
stairLamp.userData.glowStrength=1.56;

function part(parent, name, material, [x,y,z], [wide,high,deep]) {
  const object = new THREE.Mesh(cube, material);
  object.name = name;
  object.position.set(x,y,z);
  object.scale.set(wide,high,deep);
  object.castShadow = high > .14;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function slab(parent,name,finish,[x1,z1,x2,z2],heightAt) {
  const vertices = [
    x1,heightAt(x1,z1),z1, x1,heightAt(x1,z2),z2, x2,heightAt(x2,z1),z1,
    x2,heightAt(x2,z1),z1, x1,heightAt(x1,z2),z2, x2,heightAt(x2,z2),z2,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry,finish);
  mesh.name = name;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

const lowerCourt = (x) => 46.025+.017*(x+138.1);
const upperCourt = (x) => 46.706+.007*(x+123.9);
const steps = 3;

function flight(court) {
  return [court.grade_x_elevation_m[3][0], court.upper_paving_xz_m[0]];
}

function mainTread(x,court) {
  const [mainStart,mainEnd]=flight(court);
  if(x < mainStart) return lowerCourt(x);
  if(x >= mainEnd) return upperCourt(x);
  const index=Math.floor((x-mainStart)*steps/(mainEnd-mainStart))+1;
  return THREE.MathUtils.lerp(lowerCourt(mainStart),upperCourt(mainEnd),index/steps);
}

// Upper paving at the foot of the roof garden stair. Three risers lead down to the lower court on its south side and turn
// the corner to run on as the main courtyard steps. Levels and riser lines: B23 ground returns.
const apron = { west:-130, east:-119.6, north:33.55, south:39.42, inner:-121.4, level:46.80, edge:46.66, head:36.65, going:.45, side:-123.267, turn:.467 };
const apronInside = (x,z) => x>apron.west && x<apron.east && z>apron.north && z<apron.south;
const apronTop = (x,z) => {                                  // the paving falls gently towards the steps
  const down=THREE.MathUtils.clamp((z-apron.north)/(apron.head-apron.north),0,1), across=THREE.MathUtils.clamp((apron.inner-x)/(apron.inner-apron.side),0,1);
  return THREE.MathUtils.lerp(apron.level,apron.edge,down*across);
};
const apronStep = (k,x) => THREE.MathUtils.lerp(apron.edge,lowerCourt(x),k/steps);
export function gardenApronElevation(x,z) {
  const k = Math.min(steps,Math.max(0,Math.min(Math.floor((z-apron.head)/apron.going),Math.floor((apron.side-x)/apron.turn))+1));
  return k ? apronStep(k,x) : apronTop(x,z);
}

export function hannonCourtProfiles(data,terrain,court) {
  if (!court) return [];
  const floor={ heightAt:(x,z)=>terrain.heightAt(x,z)-.218 };
  const ways = ['way/816941931','way/816941933'];
  const profiles=ways.flatMap((way_id)=>{
    const way = data.highways.find(({id})=>id===way_id);
    return way?[{way_id,profile:way_id==='way/816941933'
      ? { heightAt:(x,z)=>gardenApronElevation(x,z)-terrain.referenceElevation+.01 } : mappedStairProfile(way,floor,4)}]:[];
  });
  return [...profiles,{way_id:'lmu/hannon-court/entry-stairs',profile:{
    heightAt:(x)=>mainTread(x,court)-terrain.referenceElevation,
  }}];
}

function rail(parent,from,to) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const vector = b.clone().sub(a);
  const bar = part(parent,'Court stainless handrail',metal,a.lerp(b,.5).toArray(),[.035,.035,vector.length()]);
  bar.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),vector.normalize());
}

// North steps beside the auditorium and the open passage behind it. The public terrain has no ground returns under the
// roof and lies up to 1.5 m low there. B23 shows 45.05 m rising to a level 46.80 m walk; the fall to the south is interpolated.
export const northSteps = { foot:-130, going:1.1, risers:12, low:45.05, high:46.80, north:-39.95, south:-36.82 };
function passageGround(x,z,height) {
  const { foot,going,risers,low,high,north,south }=northSteps, head=foot+going*(risers-1);
  if (z>north+.3 && z<south+.4 && x>foot && x<head) return Math.max(low,THREE.MathUtils.lerp(low,high,(x-foot)/(head-foot))-.2);
  const edge=z>-36.1 ? -121.8 : head;                     // level ground in front of the lobby doors too
  if (x<edge || x>-103.1 || z<north+.3 || z>-17) return null;
  return THREE.MathUtils.lerp(height,THREE.MathUtils.lerp(high,height,THREE.MathUtils.smoothstep(z,-34,-17))-.03,THREE.MathUtils.smoothstep(x,edge,edge+.8));
}

export function gradeHannonCourt(court,datum) {
  if (!court || !Number.isFinite(datum)) return null;
  const [west,north,east,south] = court.bounds_xz_m;
  const profile = court.grade_x_elevation_m;
  return (x,z,height) => {
    const passage=passageGround(x,z,height+datum);
    if (passage!==null) return passage-datum;
    // The authored slabs and steps stand on this ground, low around the steps so none of it shows between them.
    if (apronInside(x,z)) return (z>apron.head-1.4 && x<apron.side+1.4 ? lowerCourt(Math.min(x,-123.4))-.03 : apron.edge-.06)-datum;
    // Low under the last flights of the garden stair, whose landings are at 48.25, 47.78, 47.31 and 46.80 m
    if (x>apron.west && x<-120.4 && z>22.5 && z<=apron.north) return Math.min(height,THREE.MathUtils.clamp(THREE.MathUtils.mapLinear(z,22.5,31,48,46.55),46.55,48)-datum);
    if (x>=apron.east && x<east && z>apron.north && z<39.4) return apron.level-.09-datum;
    if (x <= west || x >= east || z <= north || z >= south) return height;
    const i = profile.findIndex(([end])=>end >= x);
    const [start,y1]=profile[i-1], [end,y2]=profile[i];
    const built = THREE.MathUtils.lerp(y1,y2,(x-start)/(end-start))-datum;
    const edge = Math.min(x-west,east-x,z-north,south-z);
    return THREE.MathUtils.lerp(height,built,THREE.MathUtils.smoothstep(edge,0,.72));
  };
}

export function addHannonCourtRoutes(data,court) {
  if (!court || !data.route_endpoints?.walk || data.route_endpoints.walk.some(({id})=>id===court.endpoint.id)) return;
  const branch = data.highways.find(({id})=>id==='way/816941932');
  const anchor = branch?.osm_node_ids.indexOf(court.branch_node) ?? -1;
  if (anchor < 0) return;
  for(const way of data.highways.filter(({id})=>['way/816941932','way/816941931','way/816941933'].includes(id))) {
    way.authored_pavement=true;
  }
  const [top,door] = court.walk_tail_xz_m;
  const landing = 'lmu/hannon-court/stair-landing', finish = 'lmu/hannon-court/threshold';
  data.highways.push({
    id:'lmu/hannon-court/entry-stairs',name:'Hannon Courtyard main stairs',highway:'steps',surface:'concrete',
    width:'4',handrail:'yes',pedestrian_candidate:true,vehicle_candidate:false,authored_pavement:true,
    osm_node_ids:[court.branch_node,landing],centerline_xz_m:[branch.centerline_xz_m[anchor],top],
  },{
    id:'lmu/hannon-court/entry-walk',name:'Hannon Courtyard forecourt',highway:'footway',surface:'concrete',
    width:'2',pedestrian_candidate:true,vehicle_candidate:false,authored_pavement:true,
    osm_node_ids:[landing,finish],centerline_xz_m:[top,door],
  });
  data.route_endpoints.walk.push({id:'arc-of-time-south',label:'Arc of Time · south walk',node:9882139596},
    {...court.endpoint,node:finish});
}

export function buildHannonCourt(terrain,court) {
  const group = new THREE.Group(), vegetation = new THREE.Group();
  group.name = 'William H. Hannon Courtyard · terraces, entry and seating';
  vegetation.name = 'William H. Hannon Courtyard · tree beds and low understory';
  const level = (y) => y-terrain.referenceElevation;
  const lower = (x) => level(lowerCourt(x));
  const upper = (x) => level(upperCourt(x));
  const [start,end]=flight(court);
  const north = 39.4, south = 57.15;
  slab(group,'Light scored lower court',concrete,[-138.05,38.87,start,56.61],lower);

  const treadCount = steps;
  const yBottom = lower(start), yTop = upper(end);
  const rise = (yTop-yBottom)/treadCount, run = (end-start)/treadCount;
  for (let i=0;i<treadCount;i++) {
    const x = start+run*(i+.5), y = yBottom+rise*(i+1);
    part(group,'Continuous precast courtyard stair tread',footing,[x,y-.18,(north+south)/2],[run+.01,.36,south-north]).userData.walkSurface=true;
    if (i!==1) for(const z of [41.73,46.19,50.76,55.27]) {
      part(group,'Recessed precast stair light housing',metal,[x-run/2-.009,y-.092,z],[.026,.074,.194]);
      part(group,'Warm evening stair riser light',stairLamp,[x-run/2-.023,y-.089,z],[.015,.045,.126]);
    }
    slab(group,'Scored tread cap',concrete,[x-run/2,north,x+run/2,south],()=>y+.004);
  }
  for (const z of [41.8,54.7,56.5]) {
    const base = start-.26, top = end+.29;
    rail(group,[base,yBottom+.88,z],[top,yTop+.92,z]);
    for(const [x,y] of [[base,yBottom],[top,yTop]]){
      part(group,'Court main stair handrail post',metal,[x,y+.44,z],[.04,.89,.04]);
    }
  }
  // Side steps surveyed in the OSM walk graph stay distinct from the wide eastern flight.
  for(const [a,b,width,label] of [
    [[-140.494,45.477],[-138.045,45.421],4.4,'West approach flight'],
  ]) group.add(buildMappedStairs({centerline_xz_m:[a,b],step_count:4,handrail:'yes'},{heightAt:(x,z)=>terrain.heightAt(x,z)-.218},{width_m:width,label}));

  const solid=([w,n,e,f],y,name)=>{
    part(group,name,footing,[(w+e)/2,y-.45,(n+f)/2],[e-w,.89,f-n]).userData.walkSurface=true;
    slab(group,name+' · scored paving',concrete,[w,n,e,f],()=>y);
  };
  const paved=(name,[w,n,e,f],heightAt)=>{                   // sloping top on a solid footing
    const low=Math.min(heightAt(w,n),heightAt(e,n),heightAt(w,f),heightAt(e,f))-.02;
    part(group,name,footing,[(w+e)/2,low-.44,(n+f)/2],[e-w,.88,f-n]).userData.walkSurface=true;
    slab(group,name+' · scored paving',concrete,[w,n,e,f],heightAt);
  };
  const fall=(x,z)=>level(apronTop(x,z));
  paved('Roof garden forecourt',[apron.west,apron.north,apron.side,apron.head],fall);
  paved('Roof garden forecourt',[apron.side,apron.north,apron.inner,apron.head],fall);
  paved('Roof garden forecourt',[apron.side,apron.head,apron.inner,apron.south],fall);
  paved('Roof garden forecourt',[apron.inner,apron.north,apron.east,apron.south],fall);
  solid([apron.east,33.9,court.upper_paving_xz_m[2],39.42],level(apron.level)-.012,'Upper court beside the north wing');
  for (let k=1;k<steps;k++) {
    const x=apron.side-k*apron.turn, z=apron.head+(k-1)*apron.going, on=(a)=>level(apronStep(k,a));
    paved('Steps to the roof garden forecourt',[apron.west,z,x+apron.turn,z+apron.going],on);
    paved('Steps to the roof garden forecourt',[x,z+apron.going,x+apron.turn,apron.south],on);
  }
  slab(group,'Lower court at the garden steps',concrete,[apron.west,apron.head+(steps-1)*apron.going,apron.side-(steps-1)*apron.turn,38.88],(x)=>lower(x)+.004);
  for (const x of [apron.west+.12,-128.15]) {
    const z1=apron.head-.3, z2=apron.head+(steps-1)*apron.going+.3, y1=level(apronTop(x,z1)), y2=lower(x);
    rail(group,[x,y1+.9,z1],[x,y2+.9,z2]);
    for (const [y,z] of [[y1,z1],[y2,z2]]) part(group,'Garden steps handrail post',metal,[x,y+.45,z],[.04,.9,.04]);
  }
  const [x1,z1,x2,z2] = court.upper_paving_xz_m;
  const holes=court.tree_beds_xz_m.filter(([x,,w])=>x-w/2>x1);
  const outline = [[x1,z1],[x1,z2],[x2,z2],[x2,z1]].map(([x,z])=>new THREE.Vector2(x,z));
  const voids = holes.map(([x,z,w,d])=>[
    [x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],
  ].map(([a,b])=>new THREE.Vector2(a,b)));
  const indexed = [...outline,...voids.flat()];
  const position = THREE.ShapeUtils.triangulateShape(outline,voids)
    .flatMap((triangle)=>triangle.reverse().flatMap((i)=>{const {x,y:z}=indexed[i];return [x,upper(x),z];}));
  const pavingGeometry = new THREE.BufferGeometry();
  pavingGeometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  pavingGeometry.computeVertexNormals();
  setGroundUV(pavingGeometry);
  const paving = new THREE.Mesh(pavingGeometry,concrete);
  paving.name='Upper entry court · scored concrete and open tree beds';
  paving.receiveShadow = true;
  group.add(paving);

  for (const [x,z,w,d] of court.tree_beds_xz_m) {
    const y=x>=end?upper(x):terrain.heightAt(x,z)+.055;
    slab(vegetation,'Dark mulched tree bed',soil,[x-w/2,z-d/2,x+w/2,z+d/2],()=>y-.014);
    for (const [px,pz,dx,dz] of [[x-w/2,z,.083,d],[x+w/2,z,.083,d],[x,z-d/2,w,.083],[x,z+d/2,w,.083]]) {
      part(group,'Flush metal tree bed edging',metal,[px,y+.011,pz],[dx,.041,dz]);
    }
    for(let i=0;i<Math.floor(w*d*3);i++){
      const turn=i*2.39996, s=i*.4142%1, t=i*.618%1;
      const planter=part(vegetation,'Low shrub below court tree',leaf,[x+(s-.5)*w*.86,y+.085,z+(t-.5)*d*.86],[.27,.23,.25]);
      planter.rotation.y=turn;
    }
  }

  for (const [x,z,len] of court.benches_xz_m) {
    const y = x>=end?upper(x):terrain.heightAt(x,z)+.055;
    for (let i=0;i<3;i++) part(group,'Hannon Courtyard timber seat slat',wood,
      [x,y+.43,z+i*.162],[len,.039,.144]);
    part(group,'Hannon Courtyard timber seat back',wood,[x,y+.78,z+.47],[len,.132,.044]);
    for (const t of [-.37,0,.37]) {
      part(group,'Bench steel pedestal',metal,[x+len*t,y+.207,z+.15],[.13,.414,.43]);
      part(group,'Bench back support',metal,[x+len*t,y+.635,z+.46],[.043,.31,.042]);
    }
  }
  const foliage = new THREE.MeshStandardMaterial({color:0x65884c,roughness:.92});
  addTrees(vegetation,court.trees.map(([x,z,height,radius])=>({
    xz_m:[x,z],ground_m:x>=end?upper(x):terrain.heightAt(x,z)+.055,height_m:height,radius_m:radius,form:'broadleaf',
  })),foliage);
  return {group,vegetation};
}
