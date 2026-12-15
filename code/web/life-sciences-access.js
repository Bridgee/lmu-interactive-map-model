import { bindGarageSurface } from './campus-mobility-areas.js';
import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { signLettering } from './campus-sign-lettering.js';

// CO Architects site plan items 5–7 and the two turning arrows at Ignatian Circle.
// B23 class 2 shows uninterrupted pavement at the old axis. The new
// opening under the west eave, drop and lower door are plan estimates.
const stair = { west: -131.43, east: -128.01, top: -4.9, foot: 2.7, landing: 6.95, treads: 19, drop: 3.12 };
const garage = { back: -102.86, edge: -88.7, north: -33.98, south: -19.02, drop: 2.15 };
const lanes = [
  { name: 'north entry', near: -33.8, far: -27.27, direction: -1 },
  { name: 'south exit', near: -26.26, far: -19.18, direction: 1 },
];
const stairAxis = (stair.west + stair.east) / 2;
const stairTop = [stairAxis, stair.top];
const stairBottom = [stairAxis, stair.landing - .62];
const junction = 9882092121;
const accessEndpoints = [
  { id: 'lsb-garage-stair-top', label: 'Life Sciences · Lot D pedestrian stair', node: 'lmu/lsb/garage-stair-top' },
  { id: 'lsb-garage-pedestrian', label: 'Life Sciences · lower parking landing', node: 'lmu/lsb/garage-stair-bottom' },
  { id: 'lsb-north-doors', label: 'Life Sciences · north courtyard doors', node: 'lmu/lsb/north-doors' },
  { id: 'lsb-roof-stair-foot', label: 'Life Sciences · green roof stair base', node: 'lmu/lsb/roof-stair-foot' },
];
const stairWay = 'lmu/lsb/lot-d-pedestrian-stair';
const approachWay = 'lmu/lsb/lot-d-pedestrian-approach';
const footPoints = [[-129.0,39.1],[-125.76,38.35]];
const northDoorPoints = [[-129.2,-15.7],[-113.96,-14.78]];
const inside = (x,z,west,north,east,south) => x>=west && x<=east && z>=north && z<=south;

export function addLifeSciencesAccess(data) {
  const ends = data.route_endpoints?.walk;
  if (!ends || ends.some(({ id }) => id === accessEndpoints[0].id)) return;
  const arc = data.highways.find(({ id }) => id === 'way/816941928');
  if (!arc) return;
  const anchor = (id) => arc.centerline_xz_m[arc.osm_node_ids.indexOf(id)];
  const courtWay = data.highways.find(({id})=>id==='way/816941932');
  if (!anchor(junction) || !courtWay) return;
  // The imported point is on the building corner. Follow the paved turn beyond
  // the facade so the two sidewalk legs clear it at pedestrian body width.
  const eastWalk=data.highways.find(({id})=>id==='way/1077827123');
  const corner=eastWalk?.osm_node_ids.indexOf(6604044570) ?? -1;
  if (corner>=0) eastWalk.centerline_xz_m[corner]=[-91.54,82.85];
  const forecourt = eastWalk?.osm_node_ids.indexOf(9882139603) ?? -1;
  if (forecourt >= 0 && eastWalk.osm_node_ids[forecourt + 1] === 9882139602) {
    // Keep the ground-level walk clear of the exterior stair and its supports.
    eastWalk.osm_node_ids.splice(forecourt + 1, 0, 'lmu/lsb/south-walk-east', 'lmu/lsb/south-walk-west');
    eastWalk.centerline_xz_m.splice(forecourt + 1, 0, [-121, 85.25], [-140.15, 85.25]);
    eastWalk.reference_alignment = [...new Set([...(eastWalk.reference_alignment ?? []), 'LSB-CO-ACCESS'])];
  }
  const connections = [
    [approachWay, [junction, accessEndpoints[0].node], [anchor(junction),stairTop], 'footway'],
    [stairWay, [accessEndpoints[0].node, accessEndpoints[1].node], [stairTop,stairBottom], 'steps'],
    ['lmu/lsb/north-door-approach', [9882040759,'lmu/lsb/prefunction-walk',accessEndpoints[2].node],
      [anchor(9882040759),...northDoorPoints], 'footway'],
    ['lmu/lsb/roof-stair-base-approach', [7629999400,'lmu/lsb/south-stair-court',accessEndpoints[3].node],
      [courtWay.centerline_xz_m[courtWay.osm_node_ids.indexOf(7629999400)],...footPoints], 'footway'],
  ];
  for (const [id,nodes,points,highway] of connections) {
    if (points.some(point=>!point)) continue;
    data.highways.push({
      id, highway, pedestrian_candidate:true, surface:'concrete', width:2.1,
      authored_pavement:true, osm_node_ids:nodes, centerline_xz_m:points,
      reference_alignment:['LSB-CO-ACCESS'],
    });
    const endpoint=accessEndpoints.find(({node})=>node===nodes.at(-1));
    if (endpoint) ends.push(endpoint);
  }
}

export function lifeSciencesVehicleOnly(terrain,x,z,feet) {
  return inside(x,z,garage.back,garage.north,garage.edge,garage.south)
    && feet < terrain.heightAt(x,z)+.50;
}

export function lifeSciencesRecess(x,z) {
  return inside(x,z,stair.west,stair.top,stair.east,stair.landing)
    || inside(x,z,garage.back,garage.north,garage.edge,garage.south);
}

export function maskLifeSciencesRecesses(material) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  const rectangle = (west,north,east,south) =>
    `if (lsbXZ.x > ${west.toFixed(3)} && lsbXZ.x < ${east.toFixed(3)}
      && lsbXZ.y > ${north.toFixed(3)} && lsbXZ.y < ${south.toFixed(3)}) discard;`;
  const cuts = rectangle(stair.west,stair.top,stair.east,stair.landing)
    + rectangle(garage.back,garage.north,garage.edge,garage.south);
  material.onBeforeCompile = (shader,renderer) => {
    compile(shader,renderer);
    shader.vertexShader = 'varying vec2 lsbXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlsbXZ = position.xz;');
    shader.fragmentShader = 'varying vec2 lsbXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n'+cuts);
  };
  material.customProgramCacheKey = () => key()+cuts;
}

function stairElevations(terrain) {
  const top = terrain.heightAt(...stairTop)+.12;
  const bottom = top-stair.drop;
  const run = (stair.foot-stair.top)/stair.treads;
  const heightAt = (x,z) => z <= stair.top ? top : top-stair.drop*THREE.MathUtils.clamp(Math.floor((z-stair.top)/run)+1,0,stair.treads)/stair.treads;
  return { top,bottom,run,heightAt };
}

export function lifeSciencesWalkProfiles(terrain) {
  const steps = stairElevations(terrain);
  return [
    { way_id:approachWay, profile:{ heightAt:(x,z)=>terrain.heightAt(x,z)+.12 } },
    { way_id:stairWay, profile:{ width:stair.east-stair.west, heightAt:steps.heightAt } },
  ];
}

const cube = new THREE.BoxGeometry(1,1,1);
const concrete = groundMaterial('concrete',0xbdb9ad);
const pavement = groundMaterial('asphalt',0x727273);
const metal = new THREE.MeshStandardMaterial({ color:0x7e8583,roughness:.46,metalness:.27 });
const backdrop = new THREE.MeshStandardMaterial({ color:0x222825,roughness:.95 });
const glass = new THREE.MeshStandardMaterial({ color:0x3a5a61,roughness:.42,metalness:.18 });
const stringer = new THREE.MeshStandardMaterial({color:0xd8d9d2,roughness:.47,metalness:.17});
const paint = new THREE.MeshStandardMaterial({ color:0xe0dcc7,roughness:.75,side:THREE.DoubleSide });

function block(group,name,material,position,dimensions,role) {
  const mesh=new THREE.Mesh(cube,material);
  mesh.name=name;
  mesh.position.set(...position);
  mesh.scale.set(...dimensions);
  mesh.receiveShadow=mesh.castShadow=true;
  if (role) mesh.userData[role]=true;
  group.add(mesh);
  return mesh;
}

function surface(group,name,material,[x1,z1,x2,z2],heightAt,travelArea,columns=1) {
  const vertices=[];
  for (let i=0;i<columns;i++) {
    const left=THREE.MathUtils.lerp(x1,x2,i/columns), right=THREE.MathUtils.lerp(x1,x2,(i+1)/columns);
    const [a,b,c,d]=[[left,z1],[left,z2],[right,z1],[right,z2]].map(([x,z])=>[x,heightAt(x,z),z]);
    vertices.push(...a,...b,...c,...c,...b,...d);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  if (material.map) setGroundUV(geometry);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.userData.walkSurface=true;
  mesh.receiveShadow=true;
  if (travelArea) bindGarageSurface(mesh, { ...travelArea, structure: 'Lot D', source_ids: ['LSB-CO-ACCESS'] },
    [[x1, z1], [x2, z1], [x2, z2], [x1, z2]]);
  group.add(mesh);
}

function rail(group,name,[x,y,z],[u,v,w],width=.045) {
  const axis=new THREE.Vector3(u-x,v-y,w-z);
  const member=block(group,name,metal,[(x+u)/2,(y+v)/2,(z+w)/2],[width,width,axis.length()]);
  member.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis.normalize());
}

function pairOfDoors(group,name,x,z,floor,width,material=glass) {
  block(group,name+' · paired glazing',material,[x,floor+1.14,z],[.105,2.28,width],'walkBlocker');
  for(const dz of [-width/2,0,width/2]) {
    block(group,name+' · vertical frame',metal,[x-.064,floor+1.18,z+dz],[.085,2.36,.065]);
    if (dz!==0) continue;
    for(const handle of [-.16,.16]) block(group,name+' · pull handle',metal,[x-.14,floor+1.07,z+handle],[.08,.34,.037]);
  }
  block(group,name+' · transom',metal,[x-.064,floor+2.35,z],[.09,.082,width+.09]);
  block(group,name+' · threshold',concrete,[x-.19,floor-.026,z],[.42,.082,width+.31],'walkSurface');
}

function buildSouthEntry(group,terrain) {
  const ground=terrain.heightAt(-137.2,83.52)+.12;
  const stairWidth=1.72;
  const flights=[
    { x1:-138.9,x2:-132.78,z:83.43,y1:ground,y2:ground+2.82,steps:17 },
    { x1:-131.06,x2:-123.94,z:83.43,y1:ground+2.82,y2:ground+5.94,steps:19 },
    { x1:-123.8,x2:-128.22,z:82.03,y1:ground+5.94,y2:ground+7.58,steps:10 },
  ];
  function landing(name,x,z,y,width,depth) {
    return block(group,name,concrete,[x,y-.135,z],[width,.27,depth],'walkSurface');
  }
  for (const [i,{x1,x2,z,y1,y2,steps}] of flights.entries()) {
    const label='South entry exterior stair · flight '+(i+1);
    const run=Math.abs(x2-x1)/steps;
    for(let j=0;j<steps;j++) {
      const treadX=THREE.MathUtils.lerp(x1,x2,(j+.5)/steps), treadY=THREE.MathUtils.lerp(y1,y2,(j+1)/steps);
      landing(label,treadX,z,treadY,run+.014,stairWidth);
      block(group,'South exterior stair · dark tread nosing',metal,
        [treadX-Math.sign(x2-x1)*(run/2-.027),treadY+.006,z],[.036,.014,stairWidth-.11]);
    }
    for(const side of [-.80,.80]) {
      rail(group,label+' handrail',[x1,y1+.96,z+side],[x2,y2+.96,z+side]);
      const a=new THREE.Vector3(x1,y1-.13,z+side), b=new THREE.Vector3(x2,y2-.13,z+side);
      const axis=b.clone().sub(a);
      const support=block(group,label+' painted steel stringer',stringer,a.lerp(b,.5).toArray(),[.124,.29,axis.length()]);
      support.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis.normalize());
      for(const t of [0,.25,.5,.75,1]) {
        block(group,label+' baluster',metal,[THREE.MathUtils.lerp(x1,x2,t),
          THREE.MathUtils.lerp(y1,y2,t)+.48,z+side],[.041,.96,.042]);
      }
    }
  }
  landing('South exterior stair · middle rest landing',-131.91,83.43,ground+2.82,1.78,1.82);
  for (const [foot, supports] of [[-132.98,[-134.61,-131.78]],[-125.10,[-126.12,-123.98]]]) {
    const y=terrain.heightAt(foot,82.83);
    const atLanding=foot>-128 ? ground+5.67 : ground+2.59;
    for (const x of supports) rail(group,'South exterior stair · paired steel brace',
      [foot,y+.115,82.83],[x,atLanding,83.87],.106);
  }
  landing('South exterior stair · turning landing',-123.33,82.83,ground+5.94,1.30,3.25);
  landing('South exterior stair · upper glass-edged platform',-129.3,82.53,ground+7.58,2.27,2.25);
  block(group,'South upper landing · glazed guard',glass,[-129.33,ground+8.01,83.62],[2.22,.79,.043],'walkBlocker');
  const doors=new THREE.Group();
  doors.name='Life Sciences · south entrance doors and sill';
  doors.position.set(-121.28,0,81.72);
  doors.rotation.y=Math.PI/2;
  pairOfDoors(doors,'South ground doors',0,0,terrain.heightAt(-121.28,82.5)+.09,2.7);
  group.add(doors);
}

export function buildLifeSciencesAccess(terrain) {
  const group=new THREE.Group();
  group.name='Life Sciences · outdoor thresholds and Lot D access';
  group.userData.featureId='way/703233794';
  buildSouthEntry(group,terrain);
  const {top,bottom,run,heightAt}=stairElevations(terrain);
  const center=(stair.west+stair.east)/2, width=stair.east-stair.west;
  const grade= (x,z) => terrain.heightAt(x,z)+.12;
  surface(group,'Seaver-side stair · top approach',concrete,[-139.42,-7.34,stair.east,stair.top+.014],grade,
    { id: 'lot-d-pedestrian-upper-landing', mode: 'walk', level: 'Upper outdoor landing', endpoint: 'lsb-garage-stair-top' },12);
  surface(group,'Seaver-side approach to Lot D · bottom landing',concrete,
    [stair.west,stair.foot-.018,stair.east,stair.landing+.014],()=>bottom,
    { id: 'lot-d-pedestrian-lower-landing', mode: 'walk', level: 'Lower outdoor landing', endpoint: 'lsb-garage-pedestrian' });
  for(let i=0;i<stair.treads;i++) {
    const z=stair.top+(i+.5)*run, topY=heightAt(center,z), depth=.26;
    block(group,'Seaver-side Lot D stair · concrete tread',concrete,[center,topY-depth/2,z],[width,depth,run+.021],'walkSurface');
    block(group,'Seaver-side Lot D stair · slip-resistant nosing',metal,[center,topY+.002,z+run/2-.035],[width-.14,.008,.028]);
  }
  for(const x of [stair.west,stair.east]) {
    const edge=(z)=>grade(x,z)+.235;
    for(let z=stair.top; z<stair.landing; z+=.68) {
      const next=Math.min(z+.68,stair.landing);
      const cap=Math.max(edge(z),edge(next));
      block(group,'Lot D stair opening · concrete sidewall',concrete,[x,(bottom+cap)/2,(z+next)/2],
        [.19,cap-bottom,next-z+.013],'walkBlocker');
    }
    // Keep the upper guard independent of the descending handrail.
    for(let i=0;i<=10;i++) {
      const z=THREE.MathUtils.lerp(stair.top,stair.landing,i/10);
      const next=THREE.MathUtils.lerp(stair.top,stair.landing,(i+1)/10);
      block(group,'Lot D upper guard post',metal,[x,edge(z)+.41,z],[.045,.86,.045]);
      if(i<10) for(const lift of [.42,.84])
        rail(group,'Lot D upper guard',[x,edge(z)+lift,z],[x,edge(next)+lift,next]);
    }
    // Seat the first descending post on the first tread, clear of the
    // landing. Estimated placement. The sidewall and upper guard stay put.
    for(let z=stair.top+run*.75;z<stair.landing-.18;z+=1.13) {
      const next=Math.min(z+1.13,stair.landing-.12);
      const first=heightAt(center,z)+.91, last=heightAt(center,next)+.91;
      const railX=x+(x<center?.21:-.21);
      rail(group,'Seaver-side stair · stainless handrail',[railX,first,z],[railX,last,next]);
      block(group,'Seaver-side stair · steel railing post',metal,[railX,first-.45,z],[.037,.91,.037]);
    }
  }
  for(const lift of [.42,.84]) rail(group,'Lot D upper guard',
    [stair.west,grade(stair.west,stair.landing)+.235+lift,stair.landing],
    [stair.east,grade(stair.east,stair.landing)+.235+lift,stair.landing]);
  block(group,'Lot D lower landing · return wall',concrete,[center,(bottom+top)/2,stair.landing],[width,top-bottom,.19],'walkBlocker');
  pairOfDoors(group,'Lot D lower pedestrian doors',stair.east-.12,stair.foot+2.43,bottom,2.0,backdrop);
  const [doorX,doorZ]=northDoorPoints.at(-1);
  const doorFloor=grade(doorX,doorZ);
  surface(group,'North building access · courtyard threshold walk',concrete,
    [-137.16,doorZ-1.35,-113.14,doorZ+1.35],grade);
  pairOfDoors(group,'North courtyard double doors',-113.35,doorZ,doorFloor,2.36);
  block(group,'North courtyard door overhead light',metal,[-113.59,doorFloor+2.54,doorZ],[.30,.055,1.27]);

  const midZ=(garage.north+garage.south)/2;
  const start=grade(garage.edge,midZ);
  const rampAt=(x)=>start-garage.drop*THREE.MathUtils.clamp((garage.edge-x)/(garage.edge-garage.back),0,1);
  const portal=-93.75;
  for(const lane of lanes) {
    const name='Lot D vehicle '+lane.name;
    surface(group,name+' · descending paved lane',pavement,[garage.back,lane.near,garage.edge+.02,lane.far],rampAt,
      { id: lane.direction < 0 ? 'lot-d-entry-ramp' : 'lot-d-exit-ramp', mode: 'drive',
        level: 'Vehicle ramp', endpoint: 'lot-d-approach' });
    const z=(lane.near+lane.far)/2, bayWidth=lane.far-lane.near;
    const lintel=rampAt(portal)+2.69;
    surface(group,name+' · driveway apron',concrete,[garage.edge-.02,lane.near,-84.4,lane.far],
      (x,zz)=>THREE.MathUtils.lerp(start,grade(x,zz),THREE.MathUtils.clamp((x-garage.edge)/4.30,0,1)));
    block(group,name+' · recessed dark end',backdrop,[garage.back+.04,(rampAt(garage.back)+lintel)/2,z],
      [.12,lintel-rampAt(garage.back)+.12,bayWidth],'walkBlocker');
    block(group,name+' · concrete entrance soffit',backdrop,[(portal+garage.back)/2,lintel+.07,z],
      [portal-garage.back+.28,.25,bayWidth]);
    for(const edge of [lane.near,lane.far]) block(group,name+' · inner cheek wall',concrete,
      [(portal+garage.back)/2,lintel-1.51,edge],[portal-garage.back,3.1,.13],'walkBlocker');
    block(group,name+' · clearance beam',backdrop,[portal,rampAt(portal)+2.57,z],[.28,.16,bayWidth]);
    for(const offset of [-1.25,0,1.25]){
      block(group,name+' · clearance stripe',paint,[portal+.145,rampAt(portal)+2.59,z+offset],[.014,.047,.53]);
    }
    const x=portal+2.3;
    const arrow=new THREE.BufferGeometry();
    const points=[[x+lane.direction*.84,z],[x-lane.direction*.65,z-.35],[x-lane.direction*.65,z+.35]];
    arrow.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(([a,b])=>[a,rampAt(a)+.015,b]),3));
    const marking=new THREE.Mesh(arrow,paint);
    marking.name=name+' · direction marking';
    group.add(marking);
  }
  for(const [z,widthM] of [[garage.north,.23],[-26.765,1.01],[garage.south,.23]]) {
    for(let x=garage.back; x<garage.edge; x+=.77) {
      const end=Math.min(x+.77,garage.edge);
      const topY=grade((x+end)/2,z)+.07, depth=topY-rampAt(x)+.095;
      block(group,'Lot D garage · retaining edge and median',concrete,[(x+end)/2,topY-depth/2,z],[end-x+.012,depth,widthM],'walkBlocker');
    }
  }
  if(typeof document!=='undefined') {
    const sign=signLettering('LOT D',.93,.23);
    sign.position.set(-89.74,start+1.62,garage.south-.03);
    sign.rotation.y=Math.PI/2;
    group.add(sign);
  }
  return group;
}
