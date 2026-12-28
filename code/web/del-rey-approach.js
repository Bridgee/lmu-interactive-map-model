import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b8a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { buildMappedStairs, mappedStairProfile, walkCornerTriangle } from './campus-stairs.js';
import { addTrees } from './landscape.js?v=b8a';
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
const leafBall = new THREE.IcosahedronGeometry(1, 1);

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

/** Level ground on both sides of the garage wall. The fall between them lies just behind the wall, under the planted edge. */
export function gradeDelReyTerrace(layout, reference) {
  const spec = layout?.terrace_grade;
  if (!spec) return null;
  const smooth=THREE.MathUtils.smoothstep, lerp=THREE.MathUtils.lerp;
  const lines=spec.walls.map((n)=>{ const [a,b]=layout.retaining_walls_xz_m[n], run=Math.hypot(b[0]-a[0],b[1]-a[1]); return { a, run, ux:(b[0]-a[0])/run, uz:(b[1]-a[1])/run }; });
  const knots=spec.front_xzy_m;
  const front=(x,z)=>{
    const { ux, uz }=lines[0], key=([p,q])=>p*ux+q*uz, at=key([x,z]);
    let i=1;
    while (i<knots.length-1 && key(knots[i])<at) i++;
    const [p,q]=[knots[i-1],knots[i]], t=THREE.MathUtils.clamp((at-key(p))/(key(q)-key(p)),0,1);
    return lerp(p[2],q[2],t)-reference;
  };
  // The court stair stands at the start of the wall. The 1 m ground model draws it as a ramp that lies above the treads
  const { stair }=layout, [foot,top]=stair.xz_m, rise=Math.hypot(top[0]-foot[0],top[1]-foot[1]), sx=(top[0]-foot[0])/rise, sz=(top[1]-foot[1])/rise;
  const low=front(...foot), high=stair.upper_elevation_m-reference;
  const underStair=(x,z,ground)=>{
    const s=(x-foot[0])*sx+(z-foot[1])*sz, across=Math.abs((x-foot[0])*sz-(z-foot[1])*sx);
    return s>.16 && s<rise && across<stair.width_m/2 ? Math.min(ground,lerp(low,high,s/rise)-.2) : ground;
  };
  return (x,z,mapped)=>{
    const ground=underStair(x,z,mapped);
    for (const [n,{ a, run, ux, uz }] of lines.entries()) {
      const s=(x-a[0])*ux+(z-a[1])*uz, d=(x-a[0])*uz-(z-a[1])*ux;
      if (s<0 && n===0 ? s<-6 || d<-.2 : s<0 || s>run+(n===lines.length-1 ? 3 : 0) || d<-spec.back_m[1] || d>spec.front_to_m+1.4) continue;
      if (d<-spec.back_m[1] || d>spec.front_to_m+1.4) continue;
      const ends=(n===0 ? smooth(s,-6,-3) : 1)*(n===lines.length-1 ? 1-smooth(s,run,run+3) : 1);
      const goal=d>-.75 ? front(x,z) : lerp(front(x,z),spec.terrace_m-reference,smooth(-d,.75,1.9));
      const near=d>0 ? 1-smooth(d,spec.front_to_m,spec.front_to_m+1.4) : 1-smooth(-d,...spec.back_m);
      return lerp(ground,goal,ends*near);
    }
    return ground;
  };
}

/** Ground of the map that would stand inside the vehicle entrance or on the steps to the door for people. */
export function delReyGarageCuts(layout) {
  const { garage_portal:portal, garage_door:door }=layout ?? {}, cuts=[];
  if (portal) { const [a,b]=portal.ends_xz_m; cuts.push({ a, b, near:-.05, far:portal.depth_m }); }
  if (door) { const [,a,,b]=door.walk_xz_m; cuts.push({ a, b, near:-door.width_m/2, far:door.width_m/2 }); }
  return cuts;
}

export function maskDelReyGarageGround(material, layout) {
  const cuts=delReyGarageCuts(layout);
  if (!cuts.length) return;
  const n=(v)=>v.toFixed(4), body=cuts.map(({ a, b, near, far })=>{
    const run=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/run, uz=(b[1]-a[1])/run;
    return `{ vec2 q=delReyGarage-vec2(${n(a[0])},${n(a[1])}); float s=dot(q,vec2(${n(ux)},${n(uz)})), d=dot(q,vec2(${n(-uz)},${n(ux)}));
      if (s>0.0 && s<${n(run)} && d>${n(near)} && d<${n(far)}) discard; }`;
  }).join('\n');
  const key=material.customProgramCacheKey.bind(material), prepare=material.onBeforeCompile.bind(material);
  material.onBeforeCompile=(shader,renderer)=>{
    prepare(shader,renderer);
    shader.vertexShader='varying vec2 delReyGarage;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndelReyGarage = position.xz;');
    shader.fragmentShader='varying vec2 delReyGarage;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+body);
  };
  material.customProgramCacheKey=()=>key()+body;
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
  const portal=layout.garage_portal, door=layout.garage_door;
  for (const [n,[a,b]] of ledges.entries()) {
    const run=Math.hypot(b[0]-a[0],b[1]-a[1]), top=layout.wall_top_m?.[n]-terrain.referenceElevation;
    const along=(p)=>((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/run/run;
    // Solid wall between the openings, each with the height above sea level where the wall over it starts
    const gaps=[portal,door].filter(o=>o?.wall===n).map(o=>[...o.ends_xz_m.map(along),o.floor_m+(o.clear_m ?? 2.1)-terrain.referenceElevation]);
    const parts=[];
    let last=0;
    for (const [from,to] of gaps) { parts.push([last,from]); last=to; }
    parts.push([last,1]);
    const step=layout.low_wall?.wall===n ? layout.low_wall : null, drop=step ? step.from_m/run : 2;
    const crown=(x,z)=>step && along([x,z])>drop-1e-6 ? step.top_m-terrain.referenceElevation : Number.isFinite(top) ? top : modelBase(x,z)+2.575;
    for (const [from,to] of parts) {
      const count=Math.max(1,Math.ceil((to-from)*run/3.25));
      const at=(i,h)=>{
        const [x,z]=pointAt(a,b,from+(to-from)*i/count);
        return [x,h(x,z),z];
      };
      for(let i=0;i<count;i++){
        const [x,,z]=at(i+.5,crown), low=modelBase(x,z)-.55, height=crown(x,z)-low;
        beam(group,'Del Rey · garage terrace retaining wall',stucco,at(i,(u,v)=>crown(u,v)-height/2),at(i+1,(u,v)=>crown(u,v)-height/2),height,.42);
      }
    }
    for (const [from,to,head] of gaps) {
      const [p,q]=[pointAt(a,b,from),pointAt(a,b,to)], over=crown(...pointAt(a,b,(from+to)/2)), middle=(head+over)/2;
      beam(group,'Del Rey · garage wall above an opening',stucco,[p[0],middle,p[1]],[q[0],middle,q[1]],over-head,.42);
    }
    const rails=Math.ceil(run*Math.min(1,drop)/3.25), rail=(i)=>{ const [x,z]=pointAt(a,b,Math.min(1,drop-1e-3)*i/rails); return [x,crown(x,z)+.195,z]; };
    for(let i=0;i<rails;i++){
      beam(group,'Del Rey · low platform rail',metal,rail(i),rail(i+1),.047,.037);
      const [x,y,z]=rail(i);
      box(group,'Del Rey · rail post',metal,[x,y-.07,z],[.035,.26,.041]);
    }
  }
  if (layout.terrace_grade) terraceEdge(group,terrain,layout);
  if (portal) garagePortal(group,terrain,portal);
  if (door) garageDoor(group,terrain,door);
  if (layout.gate_steps) gateSteps(group,terrain,layout.gate_steps);
  for(const { ends_xz_m:[a,b] } of layout.vents){
    const at=([x,z],h)=>[x,modelBase(x,z)+h,z];
    beam(group,'Del Rey · low garage vent recess',grille,at(a,.46),at(b,.46),.57,.062);
    for(let i=0;i<6;i++) beam(group,'Del Rey · garage vent louver',metal,at(a,.24+i*.093),at(b,.24+i*.093),.028,.034);
  }
}

/** Planted edge on top of the garage behind the wall, and the bed with hedges at its foot. */
function terraceEdge(group,terrain,layout) {
  const spec=layout.terrace_grade, level=spec.terrace_m-terrain.referenceElevation, portal=layout.garage_portal;
  for (const n of spec.walls) {
    const [a,b]=layout.retaining_walls_xz_m[n], run=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/run, uz=(b[1]-a[1])/run;
    // The bed ends beside the court stair, which stands at an angle to the wall
    const { xz_m:[foot,top], width_m:wide }=layout.stair, climb=Math.hypot(top[0]-foot[0],top[1]-foot[1]);
    const beside=([x,z])=>Math.abs((x-foot[0])*(top[1]-foot[1])-(z-foot[1])*(top[0]-foot[0]))/climb>wide/2+.12;
    const at=(s,d)=>[a[0]+ux*s-uz*d,a[1]+uz*s+ux*d], clear=(s,d)=>{ while (s<4 && Math.hypot(at(s,d)[0]-foot[0],at(s,d)[1]-foot[1])<climb+2 && !beside(at(s,d))) s+=.05; return at(s,d); };
    const lay=(s0,s1,depth)=>{
      const mesh=tintRing([clear(s0,0),at(s1,0),at(s1,depth),clear(s0,depth)],[],{ heightAt:()=>level },.03,planterSoil,'Del Rey · planted edge above the garage');
      mesh.userData.walkSurface=true;
      group.add(mesh);
    };
    if (portal?.wall===n) {
      const [p,q]=portal.ends_xz_m.map(([x,z])=>(x-a[0])*ux+(z-a[1])*uz);
      lay(0,p-.2,2.3); lay(p-.2,q+.2,portal.depth_m+.3); lay(q+.2,run,2.3);
    } else lay(0,run,2.3);
    if (!beside(at(0,2.3))) {
      const [p,q]=[clear(0,.1),clear(0,2.3)], mid=level-.95;
      beam(group,'Del Rey · end wall of the planted edge',stucco,[p[0],mid,p[1]],[q[0],mid,q[1]],2,.12);
    }
  }
  const leaves=[finish(0x4d6638),finish(0x5c7342)];
  for (const { wall, from_m:from, to_m:to } of layout.wall_beds ?? []) {
    const [a,b]=layout.retaining_walls_xz_m[wall], run=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/run, uz=(b[1]-a[1])/run;
    for (let s=from,i=0;s<to-.3;s+=.85,i++) {
      const x=a[0]+ux*(s+.42)+uz*(.72+.08*Math.sin(i*2.1)), z=a[1]+uz*(s+.42)-ux*(.72+.08*Math.sin(i*2.1)), tall=.82+.14*Math.sin(i*1.7);
      const bush=new THREE.Mesh(leafBall,leaves[i%2]);
      bush.name='Whelan Lane · hedge at the garage wall';
      bush.position.set(x,terrain.heightAt(x,z)+tall*.42,z);
      bush.scale.set(.62,tall*.62,.55);
      bush.rotation.y=i;
      bush.castShadow=true;
      group.add(bush);
    }
  }
}

/** The vehicle entrance on Whelan Lane: apron, side walls, a dark interior, and the signs that drivers see. */
function garagePortal(group,terrain,spec) {
  const [a,b]=spec.ends_xz_m, run=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/run, uz=(b[1]-a[1])/run;
  const inward=[-uz,ux], floor=spec.floor_m-terrain.referenceElevation, head=floor+spec.clear_m;
  const at=(s,depth,y)=>[a[0]+ux*s+inward[0]*depth,y,a[1]+uz*s+inward[1]*depth];
  const quad=(name,material,p,q,r,t)=>surface(group,name,[...p,...q,...r,...p,...r,...t],material);
  const inside=finish(0x8b877d), deep=finish(0x4a4a46), depth=spec.depth_m;
  quad('Del Rey garage · drive floor',paving,at(0,0,floor),at(run,0,floor),at(run,depth,floor),at(0,depth,floor));
  quad('Del Rey garage · deck soffit',deep,at(0,0,head),at(run,0,head),at(run,depth,head),at(0,depth,head));
  quad('Del Rey garage · side wall',inside,at(0,0,floor),at(0,depth,floor),at(0,depth,head),at(0,0,head));
  quad('Del Rey garage · side wall',inside,at(run,0,floor),at(run,depth,floor),at(run,depth,head),at(run,0,head));
  quad('Del Rey garage · parking level beyond the entrance',grille,at(0,depth,floor),at(run,depth,floor),at(run,depth,head),at(0,depth,head));
  for (const s of [run*.3,run*.7]) beam(group,'Del Rey garage · ceiling light',warning,at(s-.6,depth*.6,head-.05),at(s+.6,depth*.6,head-.05),.04,.12);
  const stop=beam(group,'Del Rey garage · walking ends at the entrance',grille,at(0,.05,floor+.9),at(run,.05,floor+.9),1.8,.05);
  stop.visible=false;
  stop.userData.walkBlocker=true;
  // The apron crosses the sidewalk down to the gutter
  const [c,d]=spec.kerb_xz_m, mix=(p,q,t)=>pointAt(p,q,t), rows=8, columns=6, apron=[];
  const height=(p,t)=>Math.max(terrain.heightAt(...p)+(t<.92 ? .2 : .06),t<.08 ? floor : -Infinity)+(t<.08 ? 0 : .012);
  const spot=(i,j)=>{ const t=i/rows, p=mix(mix(a,c,t),mix(b,d,t),j/columns); return [p[0],height(p,t),p[1]]; };
  for (let i=0;i<rows;i++) for (let j=0;j<columns;j++) apron.push(...spot(i,j),...spot(i+1,j),...spot(i,j+1),...spot(i,j+1),...spot(i+1,j),...spot(i+1,j+1));
  surface(group,'Del Rey garage · driveway apron',apron,paving).userData.walkSurface=true;
  // Signs face the street
  const angle=Math.atan2(-inward[0],-inward[1]);
  const plate=(name,s,y,w,h,lines,back,color)=>{
    const panel=new THREE.Group();
    panel.name=name;
    panel.position.set(...at(s,-.24,y));
    panel.rotation.y=angle;
    if (back) box(panel,name+' · board',back,[0,0,0],[w,h,.03]);
    if (typeof document!=='undefined') { const label=signLettering(lines,w*.9,h*.84,{ color }); label.position.z=.02; panel.add(label); }
    group.add(panel);
  };
  plate("Del Rey garage · clearance 8'2\"",run*.72,head+.17,1.5,.22,["8'-2\" CLEARANCE"],null,'#5d5a50');
  plate('Del Rey garage · head in parking only',-.45,floor+2.0,.62,.62,['HEAD IN','PARKING','ONLY'],finish(0xe9e7df),'#3c3c38');
}

/** The way in on foot: a level walk behind a low wall, a few steps down and a dark doorway. */
function garageDoor(group,terrain,spec) {
  const at=(v)=>v-terrain.referenceElevation, upper=at(spec.upper_m), lower=at(spec.floor_m), wallTop=at(spec.low_wall_top_m);
  const line=spec.low_wall_xz_m;
  for (let i=1;i<line.length;i++) {
    const y=(wallTop+lower-.2)/2;
    beam(group,'Del Rey garage · low wall beside the walk',stucco,[line[i-1][0],y,line[i-1][1]],[line[i][0],y,line[i][1]],wallTop-lower+.2,.22).userData.walkBlocker=true;
  }
  const [start,edge,toe,end]=spec.walk_xz_m, half=spec.width_m/2, run=Math.hypot(toe[0]-edge[0],toe[1]-edge[1]), ux=(toe[0]-edge[0])/run, uz=(toe[1]-edge[1])/run;
  const slab=(name,p,q,y)=>{
    const flat=[];
    drapedStrip(flat,p,q,spec.width_m,{ heightAt:()=>y },0);
    surface(group,name,flat,paving).userData.walkSurface=true;
  };
  slab('Del Rey garage · walk behind the low wall',start,edge,upper);
  slab('Del Rey garage · floor at the door',toe,end,lower);
  const [p,q]=spec.pad_xz_m, pad=[];
  drapedStrip(pad,[p[0]+ux*.8,p[1]+uz*.8],[q[0]+ux*.8,q[1]+uz*.8],1.6,{ heightAt:(x,z)=>Math.max(upper,terrain.heightAt(x,z)+.2) },.01);
  surface(group,'Del Rey garage · walk from the sidewalk',pad,paving).userData.walkSurface=true;
  const rise=(upper-lower)/spec.risers, tread=run/(spec.risers-1);
  for (let i=0;i<spec.risers-1;i++) {
    const y=upper-rise*(i+1), m=tread*(i+.5);
    const step=beam(group,'Del Rey garage · step down to the door',paving,[edge[0]+ux*(m-tread/2-.005),y-.15,edge[1]+uz*(m-tread/2-.005)],[edge[0]+ux*(m+tread/2+.005),y-.15,edge[1]+uz*(m+tread/2+.005)],.3,half*2);
    step.userData.walkSurface=step.userData.walkStair=true;
  }
  const [c,d]=spec.ends_xz_m, inward=[-uz,ux], depth=.12;
  const tall=spec.clear_m ?? 2.1, y=lower+tall/2;
  beam(group,'Del Rey garage · doorway for people',grille,[c[0]+inward[0]*depth,y,c[1]+inward[1]*depth],[d[0]+inward[0]*depth,y,d[1]+inward[1]*depth],tall,.08).userData.walkBlocker=true;
}

/** The line with a point every half metre, so that a slab follows the ground. */
const finely=(line)=>line.flatMap((b,i)=>{
  if (!i) return [b];
  const a=line[i-1], n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.5));
  return Array.from({length:n},(_,k)=>pointAt(a,b,(k+1)/n));
});
const strip=(terrain,a,b,width,lift)=>{ const out=[]; drapedStrip(out,a,b,width,terrain,lift); return out; };

/** Steps up beside the east end of the garage wall, with the gate post. */
function gateSteps(group,terrain,spec) {
  const [a,b]=[spec.foot_xz_m,spec.top_xz_m], run=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/run, uz=(b[1]-a[1])/run;
  const from=terrain.heightAt(...a)+.16, rise=(spec.top_m-terrain.referenceElevation-from)/spec.risers, tread=run/spec.risers;
  for(let i=0;i<spec.risers;i++){
    const m=tread*(i+.5), y=Math.max(from+rise*(i+1),terrain.heightAt(a[0]+ux*m,a[1]+uz*m)+.12);
    beam(group,'Del Rey · steps beside the garage wall',paving,[a[0]+ux*(m-tread/2),y-.4,a[1]+uz*(m-tread/2)],[a[0]+ux*(m+tread/2+.03),y-.4,a[1]+uz*(m+tread/2+.03)],.8,spec.width_m).userData.walkSurface=true;
  }
  const [x,z]=spec.post_xz_m, y=terrain.heightAt(x,z);
  box(group,'Del Rey · gate post at the steps',stucco,[x,y+1.05,z],[.42,2.1,.42]).userData.walkBlocker=true;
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
  const corner=layout.sidewalk_corner, gutter=[];
  if (corner) {
    const line=finely(corner.xz_m), half=corner.width_m/2, side=line.map((p,i)=>{
      const q=line[Math.max(0,i-1)], r=line[Math.min(line.length-1,i+1)], run=Math.hypot(r[0]-q[0],r[1]-q[1]);
      return [-(r[1]-q[1])/run*half,(r[0]-q[0])/run*half];
    });
    const at=(i,k)=>{ const x=line[i][0]+side[i][0]*k, z=line[i][1]+side[i][1]*k; return [x,sidewalkHeight(terrain,x,z),z]; };
    for(let i=1;i<line.length;i++) slab.push(...at(i-1,1),...at(i-1,-1),...at(i,1),...at(i,1),...at(i-1,-1),...at(i,-1));
    for(let i=1;i<corner.curb_xz_m.length;i++) curbs.push(...strip(terrain,corner.curb_xz_m[i-1],corner.curb_xz_m[i],.17,.247));
  }
  // Smooth asphalt along the kerb. The ground there is a 1 m grid and would show a ragged edge
  const kerbs=[...layout.red_curb_xz_m.slice(2,4),...(corner?.curb_xz_m ?? []).slice(1).map((q,i)=>[corner.curb_xz_m[i],q])];
  // The red kerb stops at the way into the garage. The asphalt does not
  if (layout.garage_portal) kerbs.push([layout.red_curb_xz_m[2][1],layout.red_curb_xz_m[3][0]]);
  for(const [a,b] of kerbs){
    const run=Math.hypot(b[0]-a[0],b[1]-a[1]), out=[(b[1]-a[1])/run*.52,-(b[0]-a[0])/run*.52];
    drapedStrip(gutter,[a[0]+out[0],a[1]+out[1]],[b[0]+out[0],b[1]+out[1]],.94,terrain,.168);
  }
  if (gutter.length) surface(group,'Whelan Lane · asphalt along the kerb',gutter,groundMaterial('asphalt'));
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
      // Where the lawn lies higher than the tread, the side face goes up to it
      const lip=(j)=>{ const [x,,z]=edge(j,0), [u,,v]=[x+side*nx*.12,0,z+side*nz*.12]; return Math.max(top,Math.min(top+.7,terrain.heightAt(u,v)+.03)); };
      const a=edge(i,floor), b=edge(i+1,floor), c=edge(i,lip(i)), d=edge(i+1,lip(i+1));
      cheeks.push(...a,...c,...b,...b,...c,...d);
    }
  }
  surface(group,'Del Rey courtyard stairs · concrete side faces',cheeks,paving);
  beam(group,'Del Rey courtyard stairs · center handrail',metal,point(0,.91),point(1,.91),.052,.054);
  for(const t of [0,.24,.47,.72,1]) box(group,'Del Rey courtyard stairs · center rail post',metal,point(t,.45),[.046,.90,.051]);
  const platform=[];
  const upper=profile.elevation(profile.count-1);
  drapedStrip(platform,to,spec.platform_extend_xz_m,spec.width_m,{heightAt:()=>upper},0);
  // The ground is cut straight on from the stair, the landing turns a little: fill what is left between them
  const deep=Math.hypot(to[0]-spec.platform_extend_xz_m[0],to[1]-spec.platform_extend_xz_m[1]);
  drapedStrip(platform,to,to.map((v,i)=>v+(to[i]-from[i])/profile.length*deep),spec.width_m,{heightAt:()=>upper-.015},0);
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
