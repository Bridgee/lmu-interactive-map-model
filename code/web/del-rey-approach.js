import { indexParkingPaint, stallBands } from './campus-parking-stalls.js';
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=lot-g-surface';
import { drapedStrip } from './campus-terrain.js';
import { buildMappedStairs, mappedStairProfile, walkCornerTriangle } from './campus-stairs.js';
import { addTrees } from './landscape.js?v=street-survey-2';
import { signLettering } from './campus-sign-lettering.js';

const finish = (color) => new THREE.MeshStandardMaterial({ color, roughness: .93, side: THREE.DoubleSide });
const asphalt = finish(0x837f76);
const paving = finish(0xc8c1b3);
const stucco = finish(0xc2bba9);
const stroke = finish(0xe9e2d0);
const metal = finish(0x636965);
const grille = finish(0x3c4039);
const joint = finish(0xa39c90);
const fireRed = finish(0xad5246);
const grass = finish(0x849366);
const planterSoil = finish(0x97886e);
const paintedSign = finish(0x882f39);
const warning = finish(0xe2b54e);
const block = new THREE.BoxGeometry(1, 1, 1);

function pathRecord(row, elevations) {
  return {
    id: row.id, name: row.label,
    centerline_xz_m: row.xz_m, osm_node_ids: row.nodes,
    surface: row.highway === 'footway' && row.footway === 'crossing' ? 'asphalt' : 'concrete',
    highway: row.highway, footway: row.footway, step_count: row.treads,
    handrail: row.highway === 'steps' ? 'yes' : undefined,
    modeled_stair_segments: row.highway === 'steps' ? [[row.nodes[0], row.nodes.at(-1)]] : undefined,
    authored_pavement: row.id===elevations.sidewalk.id,
    width: String(row.width_m),
    pedestrian_candidate: true, vehicle_candidate: false, source_ids: elevations.source_ids,
  };
}

export function addDelReyRoutes(data, layout) {
  if (!layout || data.highways.some(({ id }) => id === layout.stair.id)) return;
  for (const row of [layout.crossing, layout.sidewalk, layout.stair]) data.highways.push(pathRecord(row, layout));
  data.route_endpoints.walk.push(...layout.endpoints);
}

function sidewalkHeight(terrain, x, z) {
  // The curb-offset sample alone runs underground at the stair toe.
  return Math.max(terrain.heightAt(x,z)+.045, terrain.heightAt(x + .91, z - .96) + .19);
}

function stairTerrain(terrain, spec) {
  return {
    heightAt(x, z) {
      const [a,b] = spec.xz_m;
      const chooseToe = Math.hypot(x-a[0],z-a[1]) <= Math.hypot(x-b[0],z-b[1]);
      return chooseToe
        ? sidewalkHeight(terrain, ...a) - .25
        : spec.upper_elevation_m - terrain.referenceElevation - .25;
    },
  };
}

export function delReyWalkProfiles(layout, terrain) {
  if (!layout) return [];
  return [
    // The lower link crosses both the Founders return and the Del Rey slab.
    ...(layout.lower_return ? [{ way_id:layout.lower_return.id, profile:{
      width:layout.lower_return.width_m,
      heightAt:(x,z)=>terrain.heightAt(x,z)+(x<layout.lower_return.xz_m[2][0] ? .227 : .19),
    } }] : []),
    { way_id: layout.sidewalk.id, profile: { heightAt: (x, z) => sidewalkHeight(terrain, x, z) } },
    { way_id: layout.stair.id, profile: mappedStairProfile(pathRecord(layout.stair,layout),stairTerrain(terrain,layout.stair)) },
  ];
}

// The DEM smooths the staircase into a ramp. Cut only the rendered ground
// under the stair and landing so the modeled treads remain exposed.
export function maskDelReyStairGround(material, spec) {
  if (!spec) return;
  const [base, top] = spec.xz_m;
  const delta=top.map((point,i)=>point-base[i]);
  const length=Math.hypot(...delta);
  const [ux,uz]=delta.map(n=>n/length);
  const landing=Math.hypot(...top.map((point,i)=>point-spec.platform_extend_xz_m[i]));
  const key=material.customProgramCacheKey();
  const prepare=material.onBeforeCompile.bind(material);
  const scalar=(n)=>n.toFixed(5);
  material.onBeforeCompile=(shader,renderer)=>{
    prepare(shader,renderer);
    shader.vertexShader='varying vec2 delReyGround;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ndelReyGround = position.xz;');
    const cut=`vec2 stairOffset = delReyGround - vec2(${scalar(base[0])},${scalar(base[1])});
      float stairAlong = dot(stairOffset, vec2(${scalar(ux)},${scalar(uz)}));
      float stairAcross = abs(dot(stairOffset, vec2(${scalar(-uz)},${scalar(ux)})));
      if (stairAlong > 0.01 && stairAlong < ${scalar(length+landing-.03)} &&
          stairAcross < ${scalar(spec.width_m/2-.018)}) discard;`;
    shader.fragmentShader='varying vec2 delReyGround;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n'+cut);
  };
  material.customProgramCacheKey=()=>key+JSON.stringify([base,top,landing,spec.width_m]);
}

function box(group,label,material,position,dimensions) {
  const mesh = new THREE.Mesh(block, material);
  mesh.name=label;
  mesh.position.set(...position);
  mesh.scale.set(...dimensions);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function beam(group,label,material,a,b,height,depth) {
  const from = new THREE.Vector3(...a), to=new THREE.Vector3(...b);
  const axis=to.clone().sub(from);
  const mesh=box(group,label,material,from.lerp(to,.5).toArray(),[axis.length(),height,depth]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.normalize());
  return mesh;
}

function surface(group,name,positions,material) {
  if (!positions.length) return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function pointAt(a,b,t) {
  return [THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t)];
}

function parking(group,terrain,layout,sourceIds) {
  for (const ring of layout.asphalt_rings_xz_m) {
    group.add(tintRing(ring,[],terrain,.202,asphalt,'Lot H · continuous surface parking'));
  }
  const marks=[], hatch=[], red=[];
  const stalls = [];
  for (const [row, { front_xz_m:[a,b], back_xz_m:[c,d], spacing_m:spacing }] of layout.rows.entries()) {
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const count=Math.max(1,Math.round(length/spacing));
    const dividers = Array.from({ length: count + 1 }, (_, i) => [pointAt(a,b,i/count), pointAt(c,d,i/count)]);
    for (const [front, back] of dividers) drapedStrip(marks,front,back,.081,terrain,.266);
    stalls.push(...stallBands(dividers, `row-${row + 1}`));
    drapedStrip(marks,a,b,.08,terrain,.259);
  }
  for (const { ends_xz_m:[a,b], width_m:width } of layout.island_hatching) {
    drapedStrip(hatch,a,b,.085,terrain,.270);
    const dx=b[0]-a[0], dz=b[1]-a[1], run=Math.hypot(dx,dz);
    const across=[-dz*width/run,dx*width/run];
    const outer=(point)=>[point[0]+across[0],point[1]+across[1]];
    drapedStrip(hatch,outer(a),outer(b),.079,terrain,.270);
    for(let offset=0;offset<=run-.42;offset+=.66){
      const point=pointAt(a,b,offset/run);
      drapedStrip(hatch,point,outer(pointAt(a,b,(offset+.35)/run)),.073,terrain,.271);
    }
  }
  for (const [a,b] of layout.fire_line_xz_m) drapedStrip(red,a,b,.128,terrain,.263);
  const paint = surface(group,'Lot H · oblique parking bays',marks,stroke);
  indexParkingPaint(paint, 'way/299220256', sourceIds, stalls, 'lot-h');
  surface(group,'Lot H · painted no-parking noses',hatch,stroke);
  if(red.length) surface(group,'Lot H · fire lane marking',red,fireRed);
  for(const [x,z,h] of layout.light_posts_xz_m){
    const y=terrain.heightAt(x,z);
    box(group,'Lot H · pole base',paving,[x,y+.27,z],[.49,.50,.49]);
    box(group,'Lot H · metal parking light',metal,[x,y+h/2+.20,z],[.108,h,.108]);
    box(group,'Lot H · parking light head',metal,[x-.18,y+h+.20,z],[.51,.10,.25]);
  }
}

function crossing(group,terrain,spec) {
  const [a,b]=spec.xz_m;
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const paint=[];
  for(let m=spec.curb_inset_m; m<length-spec.curb_inset_m-.22; m+=.65){
    drapedStrip(paint,pointAt(a,b,m/length),pointAt(a,b,(m+.36)/length),spec.width_m,terrain,.253);
  }
  surface(group,'Whelan Lane · striped crossing',paint,stroke);
}

function walls(group,terrain,layout) {
  const modelBase=(x,z)=>terrain.heightAt(x+2.2,z-2.1)+.14;
  const ledges=layout.retaining_walls_xz_m;
  for (const [a,b] of ledges) {
    const count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3.25);
    const at=(i,h)=>{
      const [x,z]=pointAt(a,b,i/count);
      return [x,modelBase(x,z)+h,z];
    };
    for(let i=0;i<count;i++){
      beam(group,'Del Rey · garage terrace retaining wall',stucco,at(i,1.27),at(i+1,1.27),2.61,.42);
      beam(group,'Del Rey · low platform rail',metal,at(i,2.77),at(i+1,2.77),.047,.037);
      box(group,'Del Rey · rail post',metal,at(i,2.70),[.035,.26,.041]);
    }
  }
  for(const { ends_xz_m:[a,b] } of layout.vents){
    const at=([x,z],h)=>[x,modelBase(x,z)+h,z];
    beam(group,'Del Rey · low garage vent recess',grille,at(a,.46),at(b,.46),.57,.062);
    for(let i=0;i<6;i++) beam(group,'Del Rey · garage vent louver',metal,at(a,.24+i*.093),at(b,.24+i*.093),.028,.034);
  }
}

function sidewalk(group,terrain,layout) {
  const slab=[],joints=[],curbs=[];
  const highSide={heightAt:(x,z)=>sidewalkHeight(terrain,x,z)};
  for(const [a,b] of layout.sidewalk_runs_xz_m){
    const west = layout.lower_return && a[0]<layout.lower_return.xz_m[0][0];
    const grade = west ? terrain : highSide;
    const lift = west ? .19 : 0;
    drapedStrip(slab,a,b,1.79,grade,()=>lift);
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(let m=1.16;m<length-.27;m+=2.64){
      drapedStrip(joints,pointAt(a,b,m/length),pointAt(a,b,(m+.018)/length),1.76,grade,lift+.011);
    }
  }
  // Fill only the outside wedges between the three sets of square-ended
  // paving strips. Use the same alignment and elevations as their edges.
  const line=layout.lower_return?.xz_m;
  if (line) for (const [i,first,last] of [[1,.895,.895],[2,.895,.82],[3,.82,.82]]) {
    const turn=walkCornerTriangle(line[i-1],line[i],line[i+1],first,last);
    for(const [j,[x,z]] of turn.entries()) {
      const lift=i===1?.19:i===3?.227:[.207,.19,.227][j];
      slab.push(x,terrain.heightAt(x,z)+lift,z);
    }
  }
  // Carry the lower sidewalk to the first riser, without the generic
  // terrain-following path overlay crossing this landing.
  const toe=layout.stair.xz_m[0];
  drapedStrip(slab,layout.sidewalk.xz_m.at(-2),toe,1.5,highSide,()=>0);
  for(const [a,b] of layout.red_curb_xz_m) drapedStrip(curbs,a,b,.163,terrain,.247);
  surface(group,'Whelan Lane · Del Rey sidewalk',slab,paving).userData.walkSurface=true;
  surface(group,'Whelan Lane · sidewalk control joints',joints,joint);
  surface(group,'Whelan Lane · red curb segments',curbs,fireRed);
}

function stair(group,terrain,layout) {
  const spec=layout.stair, way=pathRecord(spec,layout);
  const custom=stairTerrain(terrain,spec);
  group.add(buildMappedStairs(way,custom,spec));
  const profile=mappedStairProfile(way,custom);
  const [from,to]=spec.xz_m;
  const point=(t,h)=>{
    const [x,z]=pointAt(from,to,t);
    return [x+.58*nx,profile.elevation(t*(profile.count-1))+h,z+.58*nz];
  };
  const cheeks=[];
  const [nx,nz]=[to[1]-from[1],from[0]-to[0]].map(d=>d/profile.length);
  for (const side of [-1,1]) {
    const edge=(i,y)=>{
      const [x,z]=pointAt(from,to,i/profile.count);
      return [x+side*nx*(spec.width_m/2-.01),y,z+side*nz*(spec.width_m/2-.01)];
    };
    for (let i=0;i<profile.count;i++){
      const top=profile.elevation(i);
      const floor=profile.elevation(0)-.34;
      const a=edge(i,floor), b=edge(i+1,floor), c=edge(i,top), d=edge(i+1,top);
      cheeks.push(...a,...c,...b,...b,...c,...d);
    }
  }
  surface(group,'Del Rey courtyard stairs · concrete side faces',cheeks,paving);
  beam(group,'Del Rey courtyard stairs · center handrail',metal,point(0,.91),point(1,.91),.052,.054);
  for(const t of [0,.24,.47,.72,1]) box(group,'Del Rey courtyard stairs · center rail post',metal,point(t,.45),[.046,.90,.051]);
  const platform=[];
  const upper=profile.elevation(profile.count-1);
  drapedStrip(platform,to,spec.platform_extend_xz_m,spec.width_m,{heightAt:()=>upper},0);
  surface(group,'Del Rey · upper outdoor landing',platform,paving);
}

function lotSigns(signs,terrain,spec) {
  const [x,z]=spec.xz_m, y=terrain.heightAt(x,z);
  const panel=new THREE.Group();
  panel.name='Del Rey North Parking · Lot H';
  panel.position.set(x,y,z);
  panel.rotation.y=Math.PI-THREE.MathUtils.degToRad(spec.heading_degrees);
  for(const dx of [-.37,.37]) box(panel,'Lot H · roadside sign post',metal,[dx,.85,0],[.054,1.7,.054]);
  box(panel,'Lot H · burgundy sign face',paintedSign,[0,1.32,0],[.91,.78,.059]);
  const diamond=box(panel,'Whelan Lane · cross traffic ahead',warning,[.65,1.56,.08],[.46,.46,.045]);
  diamond.rotation.z=Math.PI/4;
  if (typeof document!=='undefined'){
    const label=signLettering(['DEL REY NORTH','PARKING','LOT H'],.78,.55,{color:'#fff2db'});
    label.position.set(0,1.34,.038);
    const traffic=signLettering(['CROSS','TRAFFIC','AHEAD'],.34,.30);
    traffic.position.set(.65,1.56,.11);
    panel.add(label,traffic);
  }
  signs.add(panel);
}

export function addDelReyApproach(group,signs,vegetation,terrain,layout) {
  parking(group,terrain,layout.lot,layout.source_ids);
  crossing(group,terrain,layout.crossing);
  walls(group,terrain,layout);
  sidewalk(group,terrain,layout);
  stair(group,terrain,layout);
  lotSigns(signs,terrain,layout.lot_sign);
  for (const ring of layout.planting_islands_xz_m) {
    vegetation.add(tintRing(ring,[],terrain,.214,planterSoil,'Lot H · tree and grass island'));
  }
  const trees=layout.trees_xz_m.map(([x,z,height,radius,form])=>({
    xz_m:[x,z],height_m:height,radius_m:radius,form,ground_m:terrain.heightAt(x,z),
  }));
  addTrees(vegetation,trees,grass);
}
