import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { addTrees } from './landscape.js?v=street-survey-2';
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
const beamShadow = new THREE.MeshStandardMaterial({color:0x788080,roughness:.58,metalness:.25});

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

export function hannonCourtProfiles(data,terrain,court) {
  if (!court) return [];
  const floor={ heightAt:(x,z)=>terrain.heightAt(x,z)-.218 };
  const ways = ['way/816941931','way/816941933'];
  const profiles=ways.flatMap((way_id)=>{
    const way = data.highways.find(({id})=>id===way_id);
    return way?[{way_id,profile:mappedStairProfile(way,floor,4)}]:[];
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

export function gradeHannonCourt(court,datum) {
  if (!court || !Number.isFinite(datum)) return null;
  const [west,north,east,south] = court.bounds_xz_m;
  const profile = court.grade_x_elevation_m;
  return (x,z,height) => {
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
    [[-126.992,38.19],[-126.964,34.906],2.28,'North planting terrace stair'],
  ]) group.add(buildMappedStairs({centerline_xz_m:[a,b],step_count:4,handrail:'yes'},{heightAt:(x,z)=>terrain.heightAt(x,z)-.218},{width_m:width,label}));

  slab(group,'Concrete branch to the north terrace',concrete,[-128.08,38.18,-126.06,44.98],
    (x,z)=>terrain.heightAt(x,z)+.045);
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

export function buildLifeSciencesCourtGlazing(referenceElevation) {
  const group = new THREE.Group();
  group.name = 'Life Sciences · Hannon Courtyard curtain walls';
  const levels = [46.81,50.22,53.72,57.27,60.82].map((y)=>y-referenceElevation);
  const finishes = [0x55787b,0x547477,0x74918b,0x416568,0x607b7e].map((color)=>
    new THREE.MeshStandardMaterial({color,roughness:.36,metalness:.19}));
  for (const [i,glass] of finishes.entries()) {
    glass.emissive.setHex(0xd5a77d);
    glass.emissiveIntensity=0;
    glass.userData.nightGlow='evening';
    glass.userData.glowStrength=[.198,.142,.249,.093,.176][i];
  }
  const transomLight = new THREE.MeshStandardMaterial({color:0x7d8276,roughness:.61,emissive:0xffd09c,emissiveIntensity:0});
  transomLight.userData.nightGlow='evening';
  transomLight.userData.glowStrength=.75;
  const blind = new THREE.MeshStandardMaterial({color:0x7d9288,roughness:.78});
  const zinc = new THREE.MeshStandardMaterial({color:0x849a9d,roughness:.53,metalness:.31});
  const glazing = [
    {along:'z',wall:-112.818,from:34.08,to:60.75,direction:-1,name:'East atrium'},
    {along:'x',wall:33.867,from:-124.4,to:-112.82,direction:1,name:'North wing'},
    {along:'x',wall:60.845,from:-137.81,to:-112.82,direction:-1,name:'South wing'},
  ];
  for (const {along,wall,from,to,direction,name} of glazing) {
    const east = along==='z';
    const count = Math.round((to-from)/1.38), step = (to-from)/count;
    const place = (suffix,finish,s,y,span,h,depth,rel=0) => part(group,`${name} · ${suffix}`,finish,
      east?[wall+direction*rel,y,s]:[s,y,wall+direction*rel],
      east?[depth,h,span]:[span,h,depth]);
    for (let i=0;i<count;i++) {
      const s=from+step*(i+.5);
      for (let tier=0;tier<levels.length-1;tier++){
        const low=levels[tier], high=levels[tier+1], height=high-low;
        const variant = (i*3+tier*7)%finishes.length;
        place('grey-green glass panel',finishes[variant],s,(low+high)/2,step+.013,height+.018,.11,.057);
        if (tier!==0 && (i+tier)%4!==0) place('interior blind strip',blind,s,low+.68,step-.08,.74,.027,.12);
        if ((i*2+tier)%7<2) place('faint light at the studio ceiling',transomLight,s,high-.52,
          step*.38,.041,.040,.116);
        place('glazing transom',metal,s,low+1.12,step+.013,.048,.10,.15);
      }
      place('vertical curtain-wall mullion',metal,from+step*i,(levels[0]+levels.at(-1))/2,
        .065,levels.at(-1)-levels[0],.11,.15);
    }
    for (const y of levels) place('horizontal curtain-wall rail',metal,(from+to)/2,y,to-from,.112,.13,.15);
    if(name==='North wing') for (const y of levels.slice(1,-1)) {
      place('thin external zinc visor',zinc,(from+to)/2,y+.2,to-from-.18,.085,.89,.51);
      for(let p=from+.39;p<to;p+=1.38) {
        place('zinc visor projecting mounting arm',beamShadow,p,y+.129,.048,.075,.91,.51);
      }
    }
  }
  const screenY=(levels[1]+levels.at(-1))/2;
  const screenTone=new THREE.MeshStandardMaterial({color:0x9aaeb1,roughness:.44,metalness:.36});
  const blades=new THREE.InstancedMesh(cube,screenTone,117);
  const pose=new THREE.Object3D();
  for(let i=0;i<blades.count;i++){
    pose.position.set(-113.36,screenY,40.17+i*.135);
    pose.scale.set(.26,levels.at(-1)-levels[1]+.32,.028);
    pose.updateMatrix();
    blades.setMatrixAt(i,pose.matrix);
  }
  blades.name='Atrium vertical zinc screen blades';
  blades.receiveShadow=true;
  group.add(blades);
  for(const y of [levels[1],levels[2],levels[3],levels.at(-1)]){
    part(group,'Atrium screen transom',zinc,[-113.23,y,48.02],[.25,.074,16.13]);
  }
  for(const z of [40.19,45.56,50.94,55.98]){
    part(group,'Atrium · vertical screen suspension post',beamShadow,[-113.36,screenY,z],
      [.287,levels.at(-1)-levels[1]+.35,.079]);
    part(group,'Atrium · short horizontal frame anchor',beamShadow,[-113.09,levels.at(-1)-.13,z],[.59,.056,.075]);
  }
  for(const y of [levels[1]+1.74,levels[2]+1.75,levels[3]+1.76]){
    part(group,'Atrium · intermediate metal support strip',zinc,[-113.31,y,48.08],[.132,.036,15.99]);
  }
  const doorBase=levels[0];
  for(const z of [47.1,48.01]){
    part(group,'Glazed courtyard entry door',finishes[3],[-113.03,doorBase+1.2,z],[.065,2.37,.86]);
    part(group,'Door rail and handle',zinc,[-113.13,doorBase+1.13,z-.24],[.045,.061,.33]);
    part(group,'Door vertical stile',metal,[-113.08,doorBase+1.2,z-.44],[.08,2.4,.046]);
  }
  const batches=new Map();
  for(const member of group.children) {
    if(member.geometry!==cube) continue;
    const key=member.name+'/'+member.material.uuid;
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(member);
  }
  for(const parts of batches.values()){
    if(parts.length<3) continue;
    const material=parts[0].material;
    const merged=new THREE.InstancedMesh(cube,material,parts.length);
    merged.name=parts[0].name;
    merged.castShadow=parts[0].castShadow && !merged.name.includes('glass');
    merged.receiveShadow=true;
    parts.forEach((member,i)=>{
      member.updateMatrix();
      merged.setMatrixAt(i,member.matrix);
    });
    group.remove(...parts);
    group.add(merged);
  }
  return group;
}
