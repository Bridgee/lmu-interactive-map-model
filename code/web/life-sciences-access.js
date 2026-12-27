import { bindGarageSurface } from './campus-mobility-areas.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { gardenApronElevation } from './life-sciences-court.js?v=b8a';
import { gardenSoffit, gardenWest } from './life-sciences-garden.js?v=b8a';
import { partsFor, round } from './life-sciences-parts.js?v=b5m';
import { garageInterior, garageSoffit } from './garage-interior.js?v=b3g';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { signLettering } from './campus-sign-lettering.js';

// Open stair along the glass on the west side, down to the open parking level. The planted bank and the wall beside it are
// read from B23 ground returns, the stair from published photographs. Drop and depth of the parking level stay plan estimates.
const stair = { west: -130.9, east: -128.75, top: -10.3, foot: -2.6, landing: 8.9, treads: 19, drop: 3.12 };
const bank = { west: -134.2, east: stair.west-.12, glass: -128.3,
  wall: [[-10.3,45.62],[-9,45.45],[-7,45.05],[-5,44.75],[-3,44.45],[-1,44.2],[1,44.05],[4,44.08],[7,44.25],[8.3,44.7],[8.9,45.3]] };
const shelter = { north:12.85, south:17.4, mouth:15, west:-133.4, eave:-131.4, back:-121.7, level:45.55 };
const garage = { back: -102.86, edge: -88.7, north: -38.75, south: -30.3, drop: 2.15 };
const lanes = [
  { name: 'north entry', near: -38.6, far: -35.1, direction: -1 },
  { name: 'south exit', near: -34.5, far: -30.45, direction: 1 },
];
const stairAxis = (stair.west + stair.east) / 2;
const stairTop = [stairAxis, stair.top];
const stairBottom = [stairAxis, 3.4];
const stairTurn = [-133.4, -14.2];
const junction = 9882092121;
const accessEndpoints = [
  { id: 'lsb-garage-stair-top', label: 'Life Sciences · Lot D pedestrian stair', node: 'lmu/lsb/garage-stair-top' },
  { id: 'lsb-garage-pedestrian', label: 'Life Sciences · lower parking landing', node: 'lmu/lsb/garage-stair-bottom' },
  { id: 'lsb-north-doors', label: 'Life Sciences · north courtyard doors', node: 'lmu/lsb/north-doors' },
  { id: 'lsb-roof-stair-foot', label: 'Life Sciences · green roof stair base', node: 'lmu/lsb/roof-stair-forecourt' },
];
const stairWay = 'lmu/lsb/lot-d-pedestrian-stair';
const approachWay = 'lmu/lsb/lot-d-pedestrian-approach';
const footPoints = [[-124.4,34.72],[-121.78,34.45]];
const northDoorPoints = [[-129.2,-15.7],[-111.26,-14.78]];
const inside = (x,z,west,north,east,south) => x>=west && x<=east && z>=north && z<=south;

export function addLifeSciencesAccess(data) {
  const ends = data.route_endpoints?.walk;
  if (!ends || ends.some(({ id }) => id === accessEndpoints[0].id)) return;
  const arc = data.highways.find(({ id }) => id === 'way/816941928');
  if (!arc) return;
  const anchor = (id) => arc.centerline_xz_m[arc.osm_node_ids.indexOf(id)];
  const courtWay = data.highways.find(({id})=>id==='way/816941932');
  const terraceSteps = data.highways.find(({id})=>id==='way/816941933');
  if (!anchor(junction) || !courtWay) return;
  // The imported point is on the building corner. Follow the paved turn beyond
  // the facade so the two sidewalk legs clear it at pedestrian body width.
  const eastWalk=data.highways.find(({id})=>id==='way/1077827123');
  const corner=eastWalk?.osm_node_ids.indexOf(6604044570) ?? -1;
  if (corner>=0) eastWalk.centerline_xz_m[corner]=[-91.54,82.85];
  const forecourt = eastWalk?.osm_node_ids.indexOf(9882139603) ?? -1;
  if (forecourt >= 0 && eastWalk.osm_node_ids[forecourt + 1] === 9882139602) {
    // Keep the ground-level walk on the south sidewalk, clear of the planting around the canopy columns.
    eastWalk.osm_node_ids.splice(forecourt + 1, 0, 'lmu/lsb/south-walk-east', 'lmu/lsb/south-walk-west');
    eastWalk.centerline_xz_m.splice(forecourt + 1, 0, [-121, 85.25], [-140.15, 85.25]);
    eastWalk.reference_alignment = [...new Set([...(eastWalk.reference_alignment ?? []), 'LSB-CO-ACCESS'])];
  }
  // The mapped ramp runs along the low wall; keep it on the paving between that wall and the glass.
  const ramp=data.highways.find(({id})=>id==='way/1077819729');
  if (ramp?.centerline_xz_m.length===4 && !ramp.osm_node_ids.includes('lmu/lsb/ramp-foot')) {
    ramp.osm_node_ids.splice(2,0,'lmu/lsb/ramp-head','lmu/lsb/ramp-foot');
    ramp.centerline_xz_m.splice(2,0,[-133.6,-20.5],[-133.6,-37]);
    ramp.reference_alignment=[...new Set([...(ramp.reference_alignment ?? []),'LSB-CO-ACCESS'])];
  }
  const connections = [
    [approachWay, [junction, 'lmu/lsb/garage-stair-turn', accessEndpoints[0].node], [anchor(junction),stairTurn,stairTop], 'footway'],
    [stairWay, [accessEndpoints[0].node, accessEndpoints[1].node], [stairTop,stairBottom], 'steps'],
    ['lmu/lsb/north-door-approach', [9882040759,'lmu/lsb/prefunction-walk',accessEndpoints[2].node],
      [anchor(9882040759),...northDoorPoints], 'footway'],
    ['lmu/lsb/roof-stair-base-approach', [7629999405,'lmu/lsb/roof-stair-turn',accessEndpoints[3].node],
      [terraceSteps?.centerline_xz_m[terraceSteps.osm_node_ids.indexOf(7629999405)],...footPoints], 'footway'],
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

const inShelter = (x,z) => inside(x,z,shelter.west,shelter.north,shelter.back,x<shelter.eave?shelter.mouth:shelter.south);

export function lifeSciencesRecess(x,z) {
  return inside(x,z,bank.west,stair.top,bank.glass,stair.landing) || inside(x,z,bank.glass-.01,-1.5,-122.55,stair.landing) || inShelter(x,z)
    || inside(x,z,garage.back,garage.north,garage.edge,garage.south);
}

export function maskLifeSciencesRecesses(material) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  const rectangle = (west,north,east,south) =>
    `if (lsbXZ.x > ${west.toFixed(3)} && lsbXZ.x < ${east.toFixed(3)}
      && lsbXZ.y > ${north.toFixed(3)} && lsbXZ.y < ${south.toFixed(3)}) discard;`;
  const cuts = rectangle(bank.west,stair.top,bank.glass,stair.landing)
    + rectangle(bank.glass-.01,-1.5,-122.55,stair.landing)
    + rectangle(shelter.west,shelter.north,shelter.eave,shelter.mouth)
    + rectangle(shelter.eave-.01,shelter.north,shelter.back,shelter.south)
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
    { way_id:'lmu/lsb/roof-stair-base-approach', profile:{ heightAt:(x,z)=>gardenApronElevation(x,z)-terrain.referenceElevation+.01 } },
    { way_id:stairWay, profile:{ width:stair.east-stair.west, heightAt:steps.heightAt } },
  ];
}

const cube = new THREE.BoxGeometry(1,1,1);
const concrete = groundMaterial('concrete',0xbdb9ad);
const pavement = groundMaterial('asphalt',0x727273);
const metal = new THREE.MeshStandardMaterial({ color:0x7e8583,roughness:.46,metalness:.27 });
const backdrop = new THREE.MeshStandardMaterial({ color:0x222825,roughness:.95 });
const glass = new THREE.MeshStandardMaterial({ color:0x3a5a61,roughness:.42,metalness:.18 });
const mulch = groundMaterial('soil',0x74604b);
const shrubLeaf = new THREE.MeshStandardMaterial({ color:0x65713f,roughness:.96 }), russet = new THREE.MeshStandardMaterial({ color:0x75603f,roughness:.96 });
const crown = new THREE.IcosahedronGeometry(1,1);
const stairLight = new THREE.MeshStandardMaterial({ color:0xd9c39a,emissive:0xffc98c,emissiveIntensity:0,roughness:.6 });
stairLight.userData.nightGlow='evening';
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

export function buildLifeSciencesAccess(terrain,walkEast) {
  const walkSide=(z)=>walkEast ? walkEast(z)+.07 : z<14 ? -137.5 : z<30 ? -137 : -138.1;
  const group=new THREE.Group();
  group.name='Life Sciences · outdoor thresholds and Lot D access';
  group.userData.featureId='way/703233794';
  const {top,bottom,run,heightAt}=stairElevations(terrain);
  const center=(stair.west+stair.east)/2, width=stair.east-stair.west;
  const grade= (x,z) => terrain.heightAt(x,z)+.12;
  buildOpenStair();
  const [doorX,doorZ]=northDoorPoints.at(-1);
  const doorFloor=grade(doorX,doorZ);
  surface(group,'North building access · courtyard threshold walk',concrete,
    [-137.16,doorZ-1.35,-110.44,doorZ+1.35],grade);
  pairOfDoors(group,'North courtyard double doors',-110.65,doorZ,doorFloor,2.36);
  block(group,'North courtyard door overhead light',metal,[-110.89,doorFloor+2.54,doorZ],[.30,.055,1.27]);

  function buildOpenStair() {
    const at=(elevation)=>elevation-terrain.referenceElevation, parts=partsFor(group);
    const line=(table,z)=>{ const k=Math.max(1,table.findIndex(([v])=>v>=z)); const [a,u]=table[k-1], [b,v]=table[k]; return THREE.MathUtils.lerp(u,v,THREE.MathUtils.clamp((z-a)/(b-a),0,1)); };
    const wallTop=(z)=>at(line(bank.wall,z))+.12;
    surface(group,'Seaver-side stair · top approach',concrete,[-139,-18.4,-128.5,-12.1],(x,z)=>grade(x,z)-.012,
      { id: 'lot-d-pedestrian-upper-landing', mode: 'walk', level: 'Upper outdoor landing', endpoint: 'lsb-garage-stair-top' },10);
    // B23 returns on the ramp: 45.00 m at the north end, 45.72 m at the head
    const rampAt=(z)=>45.09-terrain.referenceElevation+.72*THREE.MathUtils.clamp((z+37)/18,0,1);
    for (const [z1,z2] of [[-37,-28],[-28,-19],[-19,-17.4]]) surface(group,'Ramp beside the glass · paving',concrete,[-134.5,z1,-132.62,z2],(x,z)=>Math.max(rampAt(z),z>-17.5||z<-36.9?grade(x,z)-.03:-99));
    surface(group,'Ramp beside the glass · foot',concrete,[-134.8,-42.3,-132.7,-37],(x,z)=>terrain.heightAt(x,z)+.09,undefined,2);
    surface(group,'North-west corner · paving',concrete,[-132.7,-39.9,-129.99,-36.7],(x,z)=>terrain.heightAt(x,z)+.09,undefined,3);
    surface(group,'Covered passage · paving',concrete,[-134.5,-21.5,-110.6,-11.25],(x,z)=>grade(x,z)-.03,undefined,12);
    surface(group,'Covered passage · paving to the west walk',concrete,[-137.7,-15.9,-134.5,-11.55],(x,z)=>grade(x,z)-.03,undefined,3);
    surface(group,'Open space under the roof · paving',concrete,[-121.5,-11.3,-110.6,6.3],(x,z)=>grade(x,z)-.03,undefined,8);
    surface(group,'Seaver-side stair · head of the stair',concrete,[-131.8,-12.1,bank.glass,stair.top+.01],()=>top);
    block(group,'Lot D stair · footing below the head',concrete,[center,(top+bottom)/2-.05,stair.top-.05],[width,top-bottom,.1],'walkBlocker');
    surface(group,'Open parking level · paving at the stair foot',concrete,[bank.east,stair.foot-.02,-122.6,stair.landing],()=>bottom,
      { id: 'lot-d-pedestrian-lower-landing', mode: 'walk', level: 'Lower outdoor landing', endpoint: 'lsb-garage-pedestrian' });
    for(let i=0;i<stair.treads;i++) {
      const z=stair.top+(i+.5)*run, topY=heightAt(center,z), depth=.4;
      block(group,'Seaver-side Lot D stair · concrete tread',concrete,[center,topY-depth/2,z],[width,depth,run+.021],'walkSurface');
      block(group,'Seaver-side Lot D stair · slip-resistant nosing',metal,[center,topY+.002,z+run/2-.035],[width-.14,.008,.028]);
      if (i%3===1) block(group,'Lot D stair · step light',stairLight,[stair.east-.02,topY+.35,z],[.05,.07,.2]);
    }
    // Wall towards the planted bank with a steel mesh guard; concrete wall under the glass
    const guardLine=[];
    for (let z=stair.top;z<stair.landing-.01;z+=.6) {
      const next=Math.min(z+.6,stair.landing), y=Math.max(wallTop(z),wallTop(next));
      block(group,'Lot D stair opening · concrete sidewall',concrete,[bank.east,(bottom+y)/2,(z+next)/2],[.2,y-bottom,next-z+.01],'walkBlocker');
      guardLine.push([bank.east,y,z+.05]);
    }
    guardLine.push([bank.east,wallTop(stair.landing),stair.landing-.05]);
    parts.guard(guardLine); parts.meshPanels('Lot D stair guard · steel mesh');
    const floor=at(46.3);
    block(group,'Lot D stair · concrete wall below the glass',concrete,[(stair.east+bank.glass)/2,(bottom+floor)/2,(stair.top+stair.foot+1.1)/2],[bank.glass-stair.east,floor-bottom,stair.foot+1.1-stair.top],'walkBlocker');
    block(group,'Parking level · south end wall',concrete,[(bank.east-122.7)/2,(bottom+floor)/2-.1,stair.landing+.1],[-122.5-bank.east,floor-bottom-.2,.2],'walkBlocker');
    for (const x of [stair.west+.1,stair.east-.08]) {
      const z1=stair.top+.1, z2=stair.foot-.1;
      rail(group,'Seaver-side stair · stainless handrail',[x,top+.9,z1],[x,bottom+run*.3+.98,z2]);
      for (let i=0;i<=6;i++) { const z=THREE.MathUtils.lerp(z1,z2,i/6), y=heightAt(center,z); block(group,'Seaver-side stair · steel railing post',metal,[x,y+.45,z],[.037,.9,.037]); }
    }
    // Parking level behind: lit deck picture, soffit, round columns
    const front=[-1.45,stair.landing], deep=-122.6, mid=(front[0]+front[1])/2;
    for (const [n,z1,z2] of [[0,front[0],mid],[1,mid,front[1]]])
      block(group,'Lot D parking level · lit deck behind the open front',garageInterior(n),[deep,(bottom+floor)/2,(z1+z2)/2],[.12,floor-bottom,z2-z1],'walkBlocker');
    block(group,'Lot D parking level · north wall',garageSoffit,[(deep+bank.glass)/2,(bottom+floor)/2,front[0]-.05],[deep-bank.glass,floor-bottom,.1],'walkBlocker');
    block(group,'Lot D parking level · soffit',garageSoffit,[(deep+bank.glass)/2,floor-.03,mid],[deep-bank.glass,.06,front[1]-front[0]]);
    for (const [x,z] of [[-127.6,.9],[-127.6,5.6]]) block(group,'Lot D parking level · round column',concrete,[x,(bottom+floor)/2,z],[.6,floor-bottom,.6],'walkBlocker').geometry=round;
    // Planted bank down to the wall, and the bed between walk and roof edge
    const soilAt=(x,z)=>THREE.MathUtils.lerp(terrain.heightAt(bank.west,z)+.05,wallTop(z)-.14,THREE.MathUtils.clamp((x-bank.west)/(bank.east-bank.west),0,1));
    const shrubs=[], tufts=[];
    const bed=(x1,x2,z1,z2,height)=>{
      const list=[], nz=Math.ceil((z2-z1)/.8), nx=4;
      for (let i=0;i<nz;i++) for (let k=0;k<nx;k++) {
        const za=z1+(z2-z1)*i/nz, zb=z1+(z2-z1)*(i+1)/nz, p=(t,z)=>{ const [l,r]=[x1(z),x2(z)], x=THREE.MathUtils.lerp(l,r,t); return [x,height(x,z),z]; };
        const a=p(k/nx,za), b=p(k/nx,zb), c=p((k+1)/nx,za), d=p((k+1)/nx,zb); list.push(...a,...b,...c,...c,...b,...d);
      }
      const geometry=new THREE.BufferGeometry(); geometry.setAttribute('position',new THREE.Float32BufferAttribute(list,3)); geometry.computeVertexNormals(); setGroundUV(geometry);
      const mesh=new THREE.Mesh(geometry,mulch); mesh.name='West bank · mulch planting bed'; mesh.receiveShadow=true; mesh.userData.walkSurface=true; group.add(mesh);
      let n=0;
      for (let z=z1+.5;z<z2-.3;z+=.85) for (let x=x1(z)+.45;x<x2(z)-.3;x+=.95) {
        const s=Math.sin(++n*12.9898)*43758.5453, r=s-Math.floor(s), px=x+.4*(r-.5), pz=z+.5*(((r*7)%1)-.5);
        if (r>.24) (r>.88?tufts:shrubs).push([px,height(px,pz)+.1,pz,.3+.24*((r*3)%1),.2+.2*((r*5)%1),.3+.2*((r*11)%1)]);
      }
    };
    bed(()=>bank.west,()=>bank.east-.1,stair.top,stair.landing,soilAt);
    bed(walkSide,()=>bank.west,-8.6,12.7,(x,z)=>terrain.heightAt(x,z)+.05);
    bed(()=>bank.west,()=>-131.9,stair.landing,12.5,(x,z)=>terrain.heightAt(x,z)+.05);
    bed(()=>bank.west,()=>-131.9,-11.9,stair.top,(x,z)=>terrain.heightAt(x,z)+.05);
    bed(walkSide,(z)=>gardenWest(z)+.25,15.3,33.4,(x,z)=>terrain.heightAt(x,z)+.05);
    parts.many('West bank · low shrubs',crown,shrubLeaf,shrubs);
    parts.many('West bank · russet shrubs',crown,russet,tufts);
    // Edges that close the ground beside the openings
    for (const [x1,x2,z] of [[bank.west-.05,bank.east,stair.top],[bank.west-.05,bank.east,stair.landing],[shelter.west-.05,shelter.eave,shelter.north],[shelter.eave,bank.glass,shelter.north],[shelter.west-.05,shelter.eave,shelter.mouth]])
      for (let x=x1;x<x2-.01;x+=.7) {
        const end=Math.min(x+.7,x2), y=Math.max(terrain.heightAt(x,z),terrain.heightAt(end,z))+.045;
        block(group,'Opening edge · concrete curb',concrete,[(x+end)/2,y-.6,z],[end-x+.01,1.2,.1]);
      }
    // Path under the eave to a sheltered space with cycle racks; walls and racks are read off a photograph
    const level=at(shelter.level), soffit=(x,z)=>at(gardenSoffit(x,z));
    surface(group,'Path under the west eave',concrete,[walkEast ? walkEast(13.9)-.12 : -137.2,13.0,shelter.west+.01,14.85],(x,z)=>Math.max(level,terrain.heightAt(x,z)+.06),undefined,4);
    surface(group,'Sheltered space under the roof · paving',concrete,[shelter.west,shelter.north,shelter.eave,shelter.mouth],()=>level);
    surface(group,'Sheltered space under the roof · paving',concrete,[shelter.eave,shelter.north,shelter.back,shelter.south],()=>level);
    const wall=(name,x1,z1,x2,z2)=>{                         // up to the sloping soffit, in short pieces
      const n=Math.ceil(Math.hypot(x2-x1,z2-z1)/.7);
      for (let i=0;i<n;i++) {
        const a=[THREE.MathUtils.lerp(x1,x2,i/n),THREE.MathUtils.lerp(z1,z2,i/n)], b=[THREE.MathUtils.lerp(x1,x2,(i+1)/n),THREE.MathUtils.lerp(z1,z2,(i+1)/n)];
        const head=Math.min(soffit(...a),soffit(...b))+.12;
        block(group,name,concrete,[(a[0]+b[0])/2,(level-.3+head)/2,(a[1]+b[1])/2],[Math.max(.2,Math.abs(b[0]-a[0])+.01),head-level+.3,Math.max(.2,Math.abs(b[1]-a[1])+.01)],'walkBlocker');
      }
    };
    wall('Sheltered space · back wall',shelter.back,shelter.north,shelter.back,shelter.south);
    wall('Sheltered space · south wall',shelter.eave,shelter.south,shelter.back,shelter.south);
    wall('Sheltered space · wall beside the bank',shelter.eave,shelter.mouth,shelter.eave,shelter.south);
    block(group,'Path under the west eave · low retaining wall',concrete,[(shelter.west+shelter.eave)/2,level+.2,shelter.mouth+.09],[2,.75,.18],'walkBlocker');
    block(group,'Sheltered space · warm wall light',stairLight,[shelter.back-.12,level+2.1,15.1],[.05,.1,1.1]);
    for (let x=-129.6;x<-123;x+=1.15) {
      for (const z of [15.6,16.5]) block(group,'Cycle rack',metal,[x,level+.42,z],[.05,.84,.05]);
      block(group,'Cycle rack',metal,[x,level+.84,16.05],[.05,.05,.95]);
    }
  }

  const midZ=(garage.north+garage.south)/2;
  const start=grade(garage.edge,midZ);
  const rampAt=(x)=>start-garage.drop*THREE.MathUtils.clamp((garage.edge-x)/(garage.edge-garage.back),0,1);
  const portal=-97.4;
  for(const lane of lanes) {
    const name='Lot D vehicle '+lane.name;
    surface(group,name+' · descending paved lane',pavement,[garage.back,lane.near,garage.edge+.02,lane.far],rampAt,
      { id: lane.direction < 0 ? 'lot-d-entry-ramp' : 'lot-d-exit-ramp', mode: 'drive',
        level: 'Vehicle ramp', endpoint: 'lot-d-approach' });
    const z=(lane.near+lane.far)/2, bayWidth=lane.far-lane.near;
    const lintel=rampAt(portal)+2.69;
    surface(group,name+' · driveway apron',concrete,[garage.edge-.02,lane.near,-84.4,lane.far],
      (x,zz)=>THREE.MathUtils.lerp(start,grade(x,zz),THREE.MathUtils.clamp((x-garage.edge)/4.30,0,1)));
    block(group,name+' · lit parking level behind',garageInterior(lane.direction>0?1:0,true),[garage.back+.04,(rampAt(garage.back)+lintel)/2,z],
      [.12,lintel-rampAt(garage.back)+.12,bayWidth],'walkBlocker');
    block(group,name+' · concrete entrance soffit',garageSoffit,[(portal+garage.back)/2,lintel+.07,z],
      [portal-garage.back+.28,.25,bayWidth]);
    for(const edge of [lane.near,lane.far]) block(group,name+' · inner cheek wall',concrete,
      [(portal+garage.back)/2,lintel-1.51,edge],[portal-garage.back,3.1,.13],'walkBlocker');
    block(group,name+' · clearance beam',garageSoffit,[portal,rampAt(portal)+2.57,z],[.28,.16,bayWidth]);
    for(const offset of [-1,0,1]){
      block(group,name+' · clearance stripe',paint,[portal+.145,rampAt(portal)+2.59,z+offset],[.014,.047,.53]);
    }
    const x=portal+2.3;
    const arrow=new THREE.BufferGeometry();
    const points=[[x+lane.direction*.84,z],[x-lane.direction*.65,z-.35],[x-lane.direction*.65,z+.35]];
    arrow.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(([a,b])=>[a,rampAt(a)+.015,b]),3));
    arrow.setAttribute('normal',new THREE.Float32BufferAttribute(points.flatMap(()=>[0,1,0]),3));
    const marking=new THREE.Mesh(arrow,paint);
    marking.name=name+' · direction marking';
    group.add(marking);
  }
  for(const [z,widthM] of [[garage.north,.23],[-34.8,.58],[garage.south,.23]]) {
    for(let x=garage.back; x<garage.edge; x+=.77) {
      const end=Math.min(x+.77,garage.edge);
      const topY=grade((x+end)/2,z)+(x>-89.6 ? .07 : .62), depth=topY-rampAt(x)+.095;
      block(group,'Lot D garage · retaining edge and median',concrete,[(x+end)/2,topY-depth/2,z],[end-x+.012,depth,widthM],'walkBlocker');
    }
  }
  const doors=new THREE.Group();
  doors.name='Life Sciences · south entrance doors and sill';
  doors.position.set(-121.28,0,81.72);
  doors.rotation.y=Math.PI/2;
  pairOfDoors(doors,'South ground doors',0,0,terrain.heightAt(-121.28,82.5)+.09,2.7);
  group.add(doors);
  return group;
}
