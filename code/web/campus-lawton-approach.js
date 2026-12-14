import * as THREE from './vendor/three/three.module.min.js';
import { addTrees } from './landscape.js?v=street-survey-2';
import { drapedStrip } from './campus-terrain.js';
import { tintRing } from './campus-fields.js?v=lot-g-surface';
import { mappedStairProfile } from './campus-stairs.js';
import { surveyedCenterline } from './campus-streetscape.js?v=street-survey-2';

const finish = (color) => new THREE.MeshStandardMaterial({ color, roughness: .93, side: THREE.DoubleSide });
const concrete = finish(0xc2bbad);
const lightConcrete = finish(0xd0c8b7);
const asphalt = finish(0x807b70);
const red = finish(0x9f5145);
const paint = finish(0xf2eddf);
const joint = finish(0xa19a8d);
const metal = finish(0x6e706c);
const trim = finish(0x4f5350);
const boxGeometry = new THREE.BoxGeometry();

export function addLawtonRoutes(data, layout) {
  const spec = layout?.entrance;
  if (!spec || data.highways.some(({id}) => id === spec.way)) return;
  const parent = data.highways.find(({id}) => id === spec.parent_way);
  const i = parent?.osm_node_ids.indexOf(spec.between_nodes[0]) ?? -1;
  if (i < 0 || parent.osm_node_ids[i + 1] !== spec.between_nodes[1]) return;
  const way = data.highways.find(({id}) => id === layout.steps.way);
  if (!way) return;
  const [[x], ...after] = spec.xz_m;
  const [a,b] = parent.centerline_xz_m.slice(i,i + 2);
  const t = (x - a[0]) / (b[0] - a[0]);
  if (t <= 0 || t >= 1) return;
  const junction = [x,THREE.MathUtils.lerp(a[1],b[1],t)];
  parent.osm_node_ids.splice(i + 1,0,spec.junction_node);
  parent.centerline_xz_m.splice(i + 1,0,junction);
  data.highways.push({
    id: spec.way, name: spec.label, osm_node_ids: [spec.junction_node,spec.middle_node,spec.door_node],
    centerline_xz_m: [junction,...after], highway: 'footway', surface: 'concrete',
    width: String(spec.width_m), pedestrian_candidate: true, vehicle_candidate: false, source_ids: spec.source_ids,
  });
  way.modeled_stair_segments = [[way.osm_node_ids[0], way.osm_node_ids.at(-1)]];
  data.route_endpoints.walk.push(
    { id: 'hilton-south', label: spec.label, node: spec.door_node },
    { id: 'lawton-east', label: 'Lawton · east sidewalk from Ignatian Circle', node: layout.east_apron.nodes[1] },
  );
}

export function lawtonStairProfile(way, terrain, layout) {
  if (!way || !layout) return null;
  const [first,last] = layout.flight_fraction;
  const [low,high] = [way.centerline_xz_m[0],way.centerline_xz_m.at(-1)];
  const at = (t) => low.map((value,i) => THREE.MathUtils.lerp(value,high[i],t));
  const flightWay = { ...way, centerline_xz_m: [at(first),at(last)] };
  const floor = (x,z) => {
    const dx = high[0] - low[0], dz = high[1] - low[1];
    return ((x - low[0]) * dx + (z - low[1]) * dz) / (dx * dx + dz * dz);
  };
  const base = terrain.heightAt(...low), top = terrain.heightAt(...high);
  const landingHeight = (x,z) => floor(x,z) < (first + last) / 2 ? base : top;
  return mappedStairProfile(flightWay,{heightAt:landingHeight},5);
}

function box(group, name, mat, size, position, yaw = 0) {
  const mesh = new THREE.Mesh(boxGeometry,mat);
  mesh.name = name;
  mesh.scale.set(...size);
  mesh.position.set(...position);
  mesh.rotation.y = yaw;
  mesh.receiveShadow = true;
  mesh.castShadow = size[1] > .23;
  group.add(mesh);
  return mesh;
}
const up = new THREE.Vector3(0,1,0);
function rail(group,name,a,b,r = .031) {
  const x = new THREE.Vector3(...a), y = new THREE.Vector3(...b);
  const axis = y.clone().sub(x);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r,r,axis.length(),8),metal);
  mesh.name = name;
  mesh.position.copy(x).lerp(y,.5);
  mesh.quaternion.setFromUnitVectors(up,axis.normalize());
  mesh.castShadow = true;
  group.add(mesh);
}

function surface(group,name,vertices,mat) {
  if (!vertices.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function stairs(group,terrain,way,layout,width) {
  const profile = lawtonStairProfile(way,terrain,layout);
  if (!profile) return;
  const low = way.centerline_xz_m[0], high = way.centerline_xz_m.at(-1);
  const {length,run,count,elevation,pointAt} = profile;
  const bottoms = [], tops = [];
  const atDistance = (m,offset) => {
    const {x,z,dx,dz} = pointAt(m);
    return [x - dz * offset,z + dx * offset];
  };
  // Blend the raised tread ends into the adjacent pavement at both edges.
  function landing(vertices, start, end, y, ascending) {
    const dx=end[0]-start[0], dz=end[1]-start[1];
    const heightAt=(x,z)=>{
      const t=THREE.MathUtils.clamp(((x-start[0])*dx+(z-start[1])*dz)/(dx*dx+dz*dz),0,1);
      return THREE.MathUtils.lerp(terrain.heightAt(x,z)+.105,y,ascending?t:1-t);
    };
    drapedStrip(vertices,start,end,width,{heightAt},()=>0);
  }
  landing(bottoms,low,atDistance(0,0),elevation(0),true);
  landing(tops,atDistance(length,0),high,elevation(count-1),false);
  surface(group,'Hannon · bottom stair apron',bottoms,lightConcrete).userData.walkSurface = true;
  surface(group,'Hannon · upper stair landing',tops,lightConcrete).userData.walkSurface = true;
  const yaw = -Math.atan2(high[1]-low[1],high[0]-low[0]);
  for (let i=0;i<count;i++) {
    const xz = atDistance((i+.5)*run,0), y=elevation(i);
    const depth = Math.max(.26,y-terrain.heightAt(...xz)+.23);
    const tread = box(group,'Hannon · concrete tread',concrete,[run+.014,depth,width],[xz[0],y-depth/2,xz[1]],yaw);
    tread.userData.walkSurface = tread.userData.walkStair = true;
    box(group,'Hannon · stair nosing',joint,[.043,.021,width-.028],asPosition(atDistance(i*run+.044,0),y+.006),yaw);
  }
  const top = elevation(count-1)+layout.wall_height_m;
  for (const side of [-1,1]) {
    const offset = side * (width + layout.wall_width_m) / 2;
    const a=atDistance(0,offset), b=atDistance(length,offset);
    const mid=atDistance(length/2,offset);
    const floor=terrain.heightAt(...mid)-.1;
    box(group,'Hannon · concrete stair side wall',lightConcrete,[length+.29,top-floor,layout.wall_width_m],
      asPosition(mid,(top+floor)/2),yaw).userData.walkBlocker = true;
    const inner=side*(width/2-.086);
    rail(group,'Hannon · side-wall rail',asPosition(atDistance(.20,inner),elevation(0)+.74),
      asPosition(atDistance(length-.12,inner),elevation(count-1)+.74));
    for (const m of [length*.27,length*.76]) {
      box(group,'Hannon · recessed stair light',trim,[.107,.104,.015],
        asPosition(atDistance(m,side*(width/2-.007)),elevation(Math.floor(m/run))+.62),yaw);
    }
  }
  // Preserve a clear line of travel alongside the middle rail.
  const divide = .48;
  rail(group,'Hannon · center rail',asPosition(atDistance(.19,divide),elevation(0)+.82),
    asPosition(atDistance(length-.16,divide),elevation(count-1)+.82));
  for (const m of [.20,length*.53,length-.17]) {
    rail(group,'Hannon · center rail post',asPosition(atDistance(m,divide),elevation(Math.floor(m/run))),
      asPosition(atDistance(m,divide),THREE.MathUtils.lerp(elevation(0),elevation(count-1),m/length)+.82),.023);
  }
}

const asPosition = ([x,z], y) => [x,y,z];

function pavedWalk(group,terrain,points,width,spacing,label,aggregate = false) {
  const pavement=[], joints=[];
  let offset = 0;
  for(let i=1;i<points.length;i++){
    const [a,b]=points.slice(i-1,i+1);
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length<.01)continue;
    // Match the low library apron at the west end of the promenade.
    const lift=m=>aggregate && i===points.length-1 ? .11+.115*THREE.MathUtils.smoothstep(length-m,0,4) : .225;
    drapedStrip(pavement,a,b,width,terrain,t=>lift(t*length));
    const point=(m)=>a.map((value,j)=>THREE.MathUtils.lerp(value,b[j],m/length));
    for(let m=spacing-offset%spacing;m<length-.04;m+=spacing){
      drapedStrip(joints,point(m),point(m+.018),width-.035,terrain,t=>lift(m+t*.018)+.005);
    }
    offset+=length;
  }
  surface(group,label,pavement,aggregate?concrete:lightConcrete);
  surface(group,label+' · transverse joints',joints,joint);
}

function crossing(group,terrain,ways,record) {
  const line=surveyedCenterline(ways.get(record.road_way),record.nodes);
  if (!line) return;
  const pavement=[],curbs=[],layby=[],redEdge=[],markings=[];
  const {road_width_m: width, bar_width_m: barWidth, bar_length_m: barLength, separation_m: spacing} = record;
  const half = width/2;
  const middle=line.project(record.xz_m);
  const cushion=line.project(record.cushion_xz_m);
  const point=(m,u,lift)=>{
    const {x,z,dx,dz}=line.frame(m);
    const a=x-dz*u,b=z+dx*u;
    return [a,terrain.heightAt(a,b)+lift,b];
  };
  function lane(vertices,from,to,left,right,grade){
    const n=Math.ceil((to-from)/.7);
    for(let i=0;i<n;i++) {
      const a=THREE.MathUtils.lerp(from,to,i/n),b=THREE.MathUtils.lerp(from,to,(i+1)/n);
      const p=point(a,left,grade(a,left)),q=point(a,right,grade(a,right)),r=point(b,left,grade(b,left)),s=point(b,right,grade(b,right));
      vertices.push(...p,...r,...q,...q,...r,...s);
    }
  }
  const flat=()=>.208;
  lane(pavement,0,line.length,-half,half,flat);
  for(const side of [-1,1]){
    const outside=side*(half+.16);
    const apron=side*(half+1.78);
    const height=(m)=>.247+.105*THREE.MathUtils.smoothstep(Math.abs(m-middle),2.24,3.00);
    lane(curbs,0,line.length,side*half,outside,height);
    lane(layby,middle-5.25,middle+5.25,outside,apron,height);
    for(const [a,b] of [[0,middle-2.50],[middle+2.50,line.length]])lane(redEdge,a,b,side*(half-.011),side*(half+.072),(m)=>height(m)+.004);
    for(const [a,b] of [[0,middle-2.87],[middle+2.87,cushion-1.5],[cushion+1.5,line.length]]){
      if(b > a) lane(markings,a,b,side*.105,side*.177,()=>.223);
    }
  }
  surface(group,'Ignatian Circle · asphalt at the Lawton crossing',pavement,asphalt);
  surface(group,'Lawton crossing · modeled curb ramps',layby,lightConcrete);
  surface(group,'Lawton crossing · concrete curb',curbs,concrete);
  surface(group,'Lawton crossing · painted red curb',redEdge,red);
  surface(group,'Ignatian Circle · faded center lines',markings,finish(0xc7a356));
  const bars=[];
  for(let i=0;i<record.bar_count;i++){
    const m=middle+(i-(record.bar_count-1)/2)*spacing;
    lane(bars,m-barWidth/2,m+barWidth/2,-barLength/2,barLength/2,()=>.235);
  }
  surface(group,'Lawton crossing · long zebra bars',bars,paint);
  const bump=[],chevrons=[];
  const raised=(m)=>.227+.077*Math.max(0,1-Math.abs(m-cushion)/1.52);
  lane(bump,cushion-1.52,cushion+1.52,-half+.38,half-.38,raised);
  for(const side of [-1,1]){
    const u=side*width/4;
    const pts=[[cushion+side*.94,u],[cushion-side*.58,u-.83],[cushion-side*.58,u+.83]];
    for(let i=0;i<pts.length;i++){
      const [a,b]=pts[i], [c,d]=pts[(i+1)%pts.length];
      const A=point(a,b,raised(a)+.009), B=point(c,d,raised(c)+.009);
      drapedStrip(chevrons,[A[0],A[2]],[B[0],B[2]],.095,
        {heightAt:(x,z)=>terrain.heightAt(x,z)+raised(line.project([x,z]))},.009);
    }
  }
  surface(group,'Ignatian Circle · raised cushion',bump,finish(0x888075));
  surface(group,'Ignatian Circle · cushion chevrons',chevrons,paint);
}

export function buildLawtonApproach(terrain,ways,settings,stairSettings) {
  const group=new THREE.Group(), vegetation=new THREE.Group();
  group.name='Lawton · Hannon steps, Hilton approach, and Ignatian crossing';
  vegetation.name='Lawton · palm promenade';
  const routeStair=ways.get(settings.steps.way);
  stairs(group,terrain,routeStair,settings.steps,stairSettings.width_m);
  for(const [spec,label] of [[settings.promenade,'Lawton · aggregate promenade'],[settings.east_apron,'Lawton · east concrete walk']]){
    const way=ways.get(spec.way);
    if(!way)continue;
    const points=spec.nodes
      ? spec.nodes.map((node)=>way.centerline_xz_m[way.osm_node_ids.indexOf(node)])
      : way.centerline_xz_m;
    if(points.every(Boolean)) pavedWalk(group,terrain,points,spec.width_m,spec.joint_spacing_m,label,!spec.nodes);
  }
  pavedWalk(group,terrain,settings.entrance.xz_m,settings.entrance.width_m,2.6,'Hilton · south entry walk');
  crossing(group,terrain,ways,settings.crossing);
  const seat=finish(0x938575);
  for(const [x,z,w] of settings.seats_xz_m){
    const floor=terrain.heightAt(x,z);
    box(group,'Lawton · low concrete seat',concrete,[w,.39,.56],[x,floor+.23,z]);
    box(group,'Lawton · seat cap',seat,[w+.045,.073,.58],[x,floor+.45,z]);
  }
  for (const [x,z] of settings.lamps_xz_m){
    const floor=terrain.heightAt(x,z);
    rail(group,'Lawton · path lamp post',[x,floor+.14,z],[x,floor+3.87,z],.061);
    box(group,'Lawton · shallow lamp head',trim,[.29,.09,.53],[x,floor+3.79,z+.19]);
  }
  const [a,b]=settings.bike_hoop_line_xz_m;
  const curve=new THREE.CatmullRomCurve3([[0,0,0],[0,.61,0],[.14,.78,0],[.50,.78,0],[.64,.62,0],[.64,0,0]]
    .map((p)=>new THREE.Vector3(...p)));
  const hoop=new THREE.TubeGeometry(curve,16,.023,6);
  for(let i=0;i<9;i++){
    const [x,z]=a.map((v,j)=>THREE.MathUtils.lerp(v,b[j],i/8));
    const rack=new THREE.Mesh(hoop,metal);
    rack.name='Hannon · bicycle parking hoop';
    rack.position.set(x,terrain.heightAt(x,z)+.21,z);
    group.add(rack);
  }
  const groundcover = finish(0x6c8051);
  vegetation.add(tintRing(settings.lawn_xz_m, [], terrain, .08, finish(0x93a466), 'Lawton · mown north edge of lawn'));
  const mulch = finish(0x92856f);
  for (const bed of settings.beds_xz_m) {
    vegetation.add(tintRing(bed, [], terrain, .075, mulch, 'Lawton · Hilton planting verge'));
  }
  const shrub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2), groundcover, settings.shrubs_xz_m.length * 3);
  shrub.name = 'Lawton · clusters at Hilton approach';
  shrub.castShadow = shrub.receiveShadow = true;
  const pose = new THREE.Object3D();
  settings.shrubs_xz_m.forEach(([x,z,h,r],i) => {
    const y = terrain.heightAt(x,z) + .12;
    for(let j=0;j<3;j++) {
      const angle = i * 2.39996 + j * 2.0944;
      pose.position.set(x + Math.cos(angle)*r*.33,y+h*(.40+j*.09),z+Math.sin(angle)*r*.41);
      pose.scale.set(r*.75,h*.55,r*.60);
      pose.rotation.y = angle;
      pose.updateMatrix();
      shrub.setMatrixAt(i*3+j,pose.matrix);
    }
  });
  vegetation.add(shrub);
  const palms = settings.palms_xz_m.map(([x,z,height,radius]) => ({
    form:'palm',xz_m:[x,z],height_m:height,radius_m:radius,ground_m:terrain.heightAt(x,z),
  }));
  const fronds=addTrees(vegetation,palms,finish(0x728348));
  fronds.color.setHex(0x839755);
  return {group,vegetation};
}
