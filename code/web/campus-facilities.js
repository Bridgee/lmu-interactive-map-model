import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js';
import { chainLinkFinish } from './campus-eastern-aisle.js?v=chain-link-finish';
import { signLettering } from './campus-sign-lettering.js';

const shape = new THREE.BoxGeometry();
const finish = (color, roughness = .86) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
const panel = finish(0xd4d4ca);
const textureJoints = finish(0xb1b3ad);
const annexJoints = finish(0xc9ccc3);
const glass = finish(0x63868b, .49);
const frame = finish(0xc2c5bd,.63);
const dark = finish(0x455451);
const cap = finish(0xd2cebe);
const metal = finish(0xa5aaa5,.56);
const hedge = finish(0x667a47);
const paint = finish(0xe6e4d4);
const amber = finish(0xceb467);
const blue = finish(0x4f75a3);

function box(group, name, m, at, size) {
  const mesh = new THREE.Mesh(shape,m);
  mesh.name = name;
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.receiveShadow = true;
  mesh.castShadow = size[1] > .18;
  group.add(mesh);
  return mesh;
}

function rail(group, name, m, from, to, height, width) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const v = b.clone().sub(a);
  const mesh = box(group,name,m,a.lerp(b,.5).toArray(),[v.length(),height,width]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),v.normalize());
}

function mappedSurface(group, name, material, ring, terrain, lift) {
  const mesh = tintRing(ring,[],terrain,lift,material,name);
  setGroundUV(mesh.geometry);
  group.add(mesh);
  return mesh;
}

function marks(group, name, material, positions) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function marking(group,text,width,height,at,rotation=0) {
  if (typeof document === 'undefined') return;
  const mesh = signLettering(text,width,height,{color:'#e7e5d8'});
  mesh.name = text;
  mesh.position.set(...at);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.x = -Math.PI/2;
  mesh.rotation.y = rotation;
  group.add(mesh);
}

function accessibility(group,terrain,layout) {
  const [a,b,c,d] = layout.bounds_xz_m;
  const [p,q,r,s] = layout.aisle_xz_m;
  const positions=[];
  for (const [x,z,u,v] of [[a,b,c,b],[c,b,c,d],[c,d,a,d],[a,d,a,b],[p,q,r,q],[r,q,r,s],[r,s,p,s],[p,s,p,q]]) {
    drapedStrip(positions,[x,z],[u,v],.093,terrain,.265);
  }
  for (let x=p;x<r+s-q;x+=.63) {
    const x1 = Math.max(p,x-(s-q));
    const x2 = Math.min(r,x);
    drapedStrip(positions,[x1,q+x-x1],[x2,q+x-x2],.063,terrain,.265);
  }
  marks(group,'Engineering precinct · blue bay and aisle hatch',blue,positions);
  const x=(a+c)/2,z=(b+d)/2;
  const patch = [[x-.62,z-.53],[x+.62,z-.53],[x+.62,z+.53],[x-.62,z+.53],[x-.62,z-.53]];
  mappedSurface(group,'Engineering precinct · painted blue space marker',blue,patch,terrain,.255);
  marking(group,'♿',.90,.83,[x,terrain.heightAt(x,z)+.282,z],-Math.PI/2);
}

export function buildFacilitiesGround(terrain,spec) {
  const group = new THREE.Group();
  group.name = 'Facilities Lane · graded pavement and markings';
  const asphalt=groundMaterial('asphalt',0x817b70);
  for (const ring of [spec.service_paving_xz_m,spec.office_yard_xz_m,spec.service_margin_xz_m]) {
    mappedSurface(group,'Facilities Lane · textured asphalt',asphalt,ring,terrain,.211);
  }
  const centre = [];
  for (const z of [70.59,70.78]) drapedStrip(centre,[-54.74,z],[-6.94,z+.26],.095,terrain,.245);
  marks(group,'Facilities Lane · double yellow centerline',amber,centre);
  const stripes=[];
  const [bays,[a,b]]=spec.parking_bays_xz_m;
  for (const x of bays) drapedStrip(stripes,[x,a],[x,b],.088,terrain,.245);
  drapedStrip(stripes,[bays[0],b],[bays.at(-1),b],.086,terrain,.245);
  drapedStrip(stripes,...spec.stop_line_xz_m,.24,terrain,.253);
  for (const z of spec.office_row_z_m) drapedStrip(stripes,[53.96,z],[58.82,z],.095,terrain,.25);
  marks(group,'Facilities Lane · white parking stripes and stop bar',paint,stripes);
  const [x,z]=spec.stop_mark_xz_m;
  marking(group,'STOP',2.2,1.65,[x,terrain.heightAt(x,z)+.268,z],-Math.PI/2);
  const groove=[];
  const stone=[];
  for (let i=1;i<spec.drain_xz_m.length;i++) {
    const [a,b]=spec.drain_xz_m.slice(i-1,i+1);
    drapedStrip(stone,a,b,.46,terrain,.237);
    drapedStrip(groove,a,b,.087,terrain,.243);
  }
  marks(group,'Facilities Lane · concrete drainage way',cap,stone);
  marks(group,'Facilities Lane · recessed linear drain',dark,groove);
  const hump=[];
  const [start,end] = spec.hump_xz_m;
  const profile = [[-.38,.216],[-.22,.249],[.22,.249],[.38,.216]];
  for (let i=1; i<profile.length; i++) {
    const [lo,y0]=profile[i-1], [hi,y1]=profile[i];
    const point=([x,z],offset,y)=>[x+offset,terrain.heightAt(x+offset,z)+y,z];
    const a=point(start,lo,y0),b=point(end,lo,y0);
    const c=point(start,hi,y1),d=point(end,hi,y1);
    hump.push(...a,...b,...c,...c,...b,...d);
  }
  marks(group,'Facilities Lane · raised amber speed cushion',amber,hump);
  for (const layout of [spec.annex_accessible,spec.east_hall_accessible]) accessibility(group,terrain,layout);
  if (spec.annex_side_hatch_xz_m) {
    const [a,b,c,d] = spec.annex_side_hatch_xz_m;
    const lines = [];
    for (const x of [a,c]) drapedStrip(lines,[x,b],[x,d],.085,terrain,.258);
    for (let z=b; z<d+c-a; z+=.76) {
      const start = Math.max(b,z-(c-a));
      const end = Math.min(d,z);
      drapedStrip(lines,[a+z-start,start],[a+z-end,end],.071,terrain,.258);
    }
    marks(group,'Pereira Annex · blue clearance hatch',blue,lines);
  }
  if (spec.annex_rear_approach) buildAnnexRearApproach(group,terrain,spec.annex_rear_approach);
  return group;
}

export function finishPereiraAnnex(group,top,grade,spec) {
  const [a,b,c,d]=spec.bounds_xz_m;
  const height=top-.10;
  for (const x of [a-.037,c+.037]) {
    for (let z=b+.42;z<d-.18;z+=.41) {
      box(group,'Pereira Annex · vertical panel seam',annexJoints,[x,(height+.45)/2,z],[.046,height-.45,.014]);
    }
  }
  for (const x of [a-.057,c+.057]) {
    box(group,'Pereira Annex · long fascia and base trim',panel,[x,height-.205,(b+d)/2],[.11,.27,d-b]);
    box(group,'Pereira Annex · long lower metal skirt',panel,[x,.325,(b+d)/2],[.114,.36,d-b]);
  }
  for (const z of [b-.04,d+.04]) {
    box(group,'Pereira Annex · end cap drip edge',cap,[(a+c)/2,height-.105,z],[c-a+.15,.12,.151]);
    box(group,'Pereira Annex · end skirt panel',panel,[(a+c)/2,.26,z],[c-a+.05,.42,.103]);
    for (const x of [a+.056,c-.050]) {
      box(group,'Pereira Annex · folded corner sleeve',frame,[x,(height+.04)/2,z],[.116,height-.04,.177]);
    }
    for (let x=a+.35;x<c-.14;x+=.45) {
      box(group,'Pereira Annex · end panel seams',annexJoints,[x,(height+.45)/2,z],[.014,height-.45,.046]);
    }
  }
  for (const z of [-22.32,-19.57,-16.61,-13.66,-10.51,-7.42]) {
    const y=grade(c,z)+1.91;
    box(group,'Pereira Annex · window casing',frame,[c+.10,y,z],[.15,.92,1.52]);
    box(group,'Pereira Annex · paired east glazing',glass,[c+.188,y,z],[.055,.76,1.36]);
    box(group,'Pereira Annex · sash',frame,[c+.225,y,z],[.046,.76,.05]);
    box(group,'Pereira Annex · east window sill cap',cap,[c+.193,y-.411,z],[.214,.078,1.68]);
    box(group,'Pereira Annex · dark skirt vent',dark,[c+.137,grade(c,z)+.36,z+.02],[.070,.135,.98]);
  }
  // RP-A4 looking northwest: both windows on the south end are visible from the aisle.
  for (const x of [7.18,11.37]) {
    const y=grade(x,d)+1.88;
    box(group,'Pereira Annex · south window casing',frame,[x,y,d+.094],[1.56,.94,.16]);
    box(group,'Pereira Annex · south paired glazing',glass,[x,y,d+.184],[1.39,.77,.042]);
    box(group,'Pereira Annex · south window mullion',frame,[x,y,d+.213],[.045,.79,.046]);
    box(group,'Pereira Annex · south sill',panel,[x,y-.46,d+.14],[1.64,.062,.19]);
    box(group,'Pereira Annex · south skirt vent',dark,[x,grade(x,d)+.36,d+.101],[.38,.14,.083]);
  }
  for (const z of spec.western_windows_z_m ?? []) {
    const x = THREE.MathUtils.lerp(a,a+.13,(z-b)/(d-b));
    const y = grade(x,z)+1.89;
    box(group,'Pereira Annex · west window casing',frame,[x-.092,y,z],[.15,.91,1.48]);
    box(group,'Pereira Annex · west divided glazing',glass,[x-.174,y,z],[.039,.75,1.32]);
    box(group,'Pereira Annex · west sash',frame,[x-.200,y,z],[.034,.76,.041]);
    box(group,'Pereira Annex · west projecting sill',cap,[x-.141,y-.413,z],[.18,.059,1.53]);
  }
  for (const x of spec.north_wall_fixtures_x_m ?? []) {
    box(group,'Pereira Annex · north wall hood mount',annexJoints,[x,height-.42,b-.066],[.67,.23,.15]);
    box(group,'Pereira Annex · deep north wall hood',panel,[x,height-.40,b-.166],[.63,.19,.163]);
    box(group,'Pereira Annex · shaded hood opening',dark,[x,height-.491,b-.167],[.53,.024,.115]);
    box(group,'Pereira Annex · north weatherproof splice plate',panel,[x-.26,height-1.13,b-.021],[.13,.22,.051]);
  }
  if (spec.north_wall_fixtures_x_m) {
    box(group,'Pereira Annex · north end panel head flashing',panel,[(a+c)/2,height-.40,b-.059],[c-a,.092,.087]);
    box(group,'Pereira Annex · standing roof membrane seam',frame,[(a+c)/2,height+.111,(b+d)/2],[.055,.029,d-b-.22]);
  }
  if (typeof document !== 'undefined') {
    const text = signLettering(['PEREIRA ANNEX','COASTAL RESEARCH INSTITUTE'],4.50,.66,{color:'#393d37'});
    text.name='Pereira Annex · Coastal Research Institute sign';
    text.position.set(c+.161,height-.53,d-3.25);
    text.rotation.y=Math.PI/2;
    group.add(text);
  }
}

function pairWindow(group,orientation,wall,axis,height,wide=1.57) {
  const north=orientation==='north', west=orientation==='west';
  const direction=north||west?-1:1;
  const point=(offset)=>west?[wall+direction*offset,height,axis]:[axis,height,wall+direction*offset];
  const size=(width,h,depth)=>west?[depth,h,width]:[width,h,depth];
  box(group,'Facilities Management · window frame',frame,point(.061),size(wide+.14,1.30,.13));
  box(group,'Facilities Management · paired blue glazing',glass,point(.142),size(wide,1.14,.050));
  box(group,'Facilities Management · glazing mullion',frame,point(.183),size(.052,1.16,.04));
}

function officeFacade(group,spec,ground) {
  const z=spec.north_z_m,x=spec.west_x_m,door=spec.door_x_m;
  for (const a of spec.north_window_x_m) {
    pairWindow(group,'north',z,a,ground(a,z)+5.33);
    if (Math.abs(a-door)>2.64) pairWindow(group,'north',z,a,ground(a,z)+1.30);
  }
  for (const b of spec.west_window_z_m) {
    pairWindow(group,'west',x,b,ground(x,b)+5.30,1.39);
    if (b<81 || b>86) pairWindow(group,'west',x,b,ground(x,b)+1.23,1.26);
  }
  for (const a of spec.south_window_x_m) {
    for (const height of [1.28,5.07]) pairWindow(group,'south',91.63,a,ground(a,91.63)+height,1.26);
  }
  const base=ground(door,z);
  box(group,'Facilities Management · deep central door glazing',glass,[door,base+1.5,z-.12],[4.55,2.76,.27]);
  box(group,'Facilities Management · entrance canopy',metal,[door,base+3.02,z-.49],[5.06,.23,1.13]);
  for (const offset of [-2.24,-.70,.54,2.20]) box(group,'Facilities Management · storefront frame',frame,
    [door+offset,base+1.51,z-.28],[.065,2.72,.062]);
  box(group,'Facilities Management · recessed threshold',cap,[door,base+.09,z-.45],[4.58,.18,.91]);
  for (const [a,b] of [[8.60,21.47],[26.69,38.62]]) {
    const center=(a+b)/2;
    box(group,'Facilities Management · white concrete planter wall',cap,
      [center,ground(center,z-.57)+.225,z-.64],[b-a,.46,1.00]);
    box(group,'Facilities Management · clipped hedge in planter',hedge,
      [center,ground(center,z-.58)+.54,z-.66],[b-a-.14,.31,.73]);
  }
  for (const height of [2.94,4.46,6.94]) {
    box(group,'Facilities Management · north panel course',textureJoints,[23.73,base+height,z-.04],[30.01,.019,.064]);
    box(group,'Facilities Management · west panel course',textureJoints,[x-.04,base+height,83.08],[.062,.019,16.80]);
  }
  if (typeof document !== 'undefined') {
    const name = signLettering('Facilities Management',4.42,.34,{color:'#4e4c43'});
    name.name='Facilities Management · north canopy lettering';
    name.position.set(door,base+2.85,z-1.072);
    name.rotation.y=Math.PI;
    group.add(name);
  }
  const stair=spec.side_stair;
  const run=(stair.lower_z_m-stair.upper_z_m)/stair.stops;
  const stairY=ground(stair.x_m,stair.lower_z_m)+.09;
  for (let i=0;i<stair.stops;i++) {
    const zAt=stair.lower_z_m-(i+.5)*run;
    const y=stairY+(i+1)*stair.height_m/stair.stops;
    box(group,'Facilities Management · external steel stair tread',metal,[stair.x_m+1.24,y-.067,zAt],[1.25,.14,run+.03]);
  }
  for (const xAt of [stair.x_m+.69,stair.x_m+1.79]) {
    const a=[xAt,stairY+1.05,stair.lower_z_m],b=[xAt,stairY+stair.height_m+1.05,stair.upper_z_m];
    rail(group,'Facilities Management · stair handrail',dark,a,b,.054,.052);
    for (let i=0;i<=5;i++) {
      const t=i/5, h=stairY+t*stair.height_m;
      box(group,'Facilities Management · stair posts',metal,[xAt,h+.52,THREE.MathUtils.lerp(stair.lower_z_m,stair.upper_z_m,t)],[.052,1.04,.052]);
    }
  }
  box(group,'Facilities Management · east stair landing',metal,
    [stair.x_m+1.12,stairY+stair.height_m-.08,stair.upper_z_m-.68],[2.13,.162,1.36]);
}

function workshopFace(group,spec,ground,top) {
  if (spec.kind==='craft') {
    for (const x of spec.canopy_x_m) {
      const y=ground(x,spec.south_z_m);
      box(group,'Craft Shops · sheltered workshop bay',panel,[x,y+2.53,spec.south_z_m+1.39],[2.95,.15,2.72]);
      box(group,'Craft Shops · workshop door',metal,[x,y+1.16,spec.south_z_m+.09],[2.34,2.28,.16]);
      for (const dx of [-1.35,1.35]) box(group,'Craft Shops · canopy post',metal,
        [x+dx,y+1.28,spec.south_z_m+2.59],[.093,2.56,.103]);
    }
    for (let x=9.13;x<44.07;x+=.66) box(group,'Craft Shops · north corrugated seams',textureJoints,
      [x,1.27,spec.north_z_m-.045],[.028,2.54,.048]);
  } else {
    for (const x of spec.roof_extract_x_m) {
      box(group,'Transportation shed · roof vent',metal,[x,top+.14,132.07],[.69,.29,.61]);
      box(group,'Transportation shed · service wall bay',metal,[x,ground(x,spec.north_z_m)+1.21,spec.north_z_m-.065],[2.65,2.40,.13]);
    }
  }
}

export function finishFacilitiesBuilding(group,spec,ground,top) {
  if (spec.kind) workshopFace(group,spec,ground,top);
  else officeFacade(group,spec,ground);
}

function annexRampHeight(x,z,terrain) {
  const blend=THREE.MathUtils.smoothstep(-z,24.28,25.18);
  return terrain.heightAt(x,z)+THREE.MathUtils.lerp(.182,.262,blend);
}

export function addPereiraAnnexApproach(data, layout) {
  const link=layout?.walk_link;
  const highway=link && data.highways.find(way=>way.id===link.join_way);
  const endpoints=data.route_endpoints?.walk;
  if (!highway || !endpoints || endpoints.some(({id})=>id===link.endpoint.id)) return;
  const [left,right]=link.join_segment;
  const index=highway.osm_node_ids.findIndex((node,i)=>node===left && highway.osm_node_ids[i+1]===right);
  if (index<0) return;
  const join='lmu/pereira-annex/aisle-join';
  const path=link.centerline_xz_m;
  const [from,to]=highway.centerline_xz_m.slice(index,index+2);
  const t=(path[0][1]-from[1])/(to[1]-from[1]);
  const joinPoint=[THREE.MathUtils.lerp(from[0],to[0],t),path[0][1]];
  highway.osm_node_ids.splice(index+1,0,join);
  highway.centerline_xz_m.splice(index+1,0,joinPoint);
  const nodes=path.map((_,i)=>'lmu/pereira-annex/route-'+i);
  nodes[0]=join;
  nodes[nodes.length-1]=link.endpoint.node;
  data.highways.push({
    id:link.id, name:'Pereira Annex · north curb ramp and garden walk', highway:'footway',
    surface:'concrete', centerline_xz_m:[joinPoint,...path.slice(1)], osm_node_ids:nodes,
    width:1.2, pedestrian_candidate:true, authored_pavement:true,
  });
  endpoints.push(link.endpoint);
}

export function pereiraAnnexWalkProfile(layout,terrain) {
  const link=layout?.walk_link;
  if (!link) return null;
  return { way:link.id,width:1.2,heightAt:(x,z)=>annexRampHeight(x,z,terrain) };
}

function buildAnnexRearApproach(group,terrain,layout) {
  const lift=.262;
  const paving=groundMaterial('concrete',0xc6c1b2);
  if (layout.parking_ring_xz_m) {
    mappedSurface(group,'Pereira Annex · charcoal asphalt parking apron',
      groundMaterial('asphalt',0x8a8379),layout.parking_ring_xz_m,terrain,.207).userData.gradeSupport=true;
  }
  const levels={heightAt:(x,z)=>annexRampHeight(x,z,terrain)};
  mappedSurface(group,'Pereira Annex · curved north garden path',paving,layout.walk_ring_xz_m,terrain,lift)
    .userData.walkSurface=true;
  mappedSurface(group,'Pereira Annex · curb ramp apron',paving,layout.ramp_xz_m,levels,.006)
    .userData.walkSurface=true;
  mappedSurface(group,'Pereira Annex · light gravel below utility fence',groundMaterial('gravel',0xa8a192),
    layout.service_yard_xz_m,terrain,.181);
  mappedSurface(group,'Pereira Annex · detectable warning at southern curb',amber,layout.south_tactile_strip_xz_m,terrain,.232);
  const [px,pz]=layout.south_bollard_xz_m,py=terrain.heightAt(px,pz)+.22;
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.052,.054,.91,10),blue);
  post.position.set(px,py+.455,pz);
  post.name='Pereira Annex · blue protection bollard';
  post.castShadow=true;
  post.userData.walkBlocker=true;
  group.add(post);
  box(group,'Pereira Annex · bollard cap',metal,[px,py+.91,pz],[.085,.035,.085]);

  const curbRed=finish(0x99514b);
  for (const [route,material] of [[layout.painted_curb_xz_m,curbRed],[layout.unpainted_curb_xz_m,cap]]) {
    for (let i=1;i<route.length;i++) {
      const [a,b]=[route[i-1],route[i]];
      rail(group,'Pereira Annex · north raised curb',material,
        [a[0],terrain.heightAt(...a)+.222,a[1]],[b[0],terrain.heightAt(...b)+.222,b[1]],.192,.14);
    }
  }

  const meshFinish=chainLinkFinish();
  const ring=layout.service_yard_xz_m;
  const height=layout.fence_height_m;
  for (let i=1;i<ring.length;i++) {
    const [a,b]=[ring[i-1],ring[i]];
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const groundA=terrain.heightAt(...a)+.18,groundB=terrain.heightAt(...b)+.18;
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(length,height),meshFinish);
    if (meshFinish.map) {
      const uv=panel.geometry.attributes.uv;
      for(let index=0;index<uv.count;index++) uv.setXY(index,uv.getX(index)*length*8,uv.getY(index)*height*8);
    }
    panel.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);
    panel.position.set((a[0]+b[0])/2,(groundA+groundB+height)/2,(a[1]+b[1])/2);
    panel.name='Pereira Annex · utility chain-link enclosure';
    panel.userData.walkBlocker=true;
    group.add(panel);
    box(group,'Pereira Annex · galvanized fence post',metal,[a[0],groundA+height*.52,a[1]],[.077,height+.067,.077]);
    rail(group,'Pereira Annex · tubular top fence rail',metal,[a[0],groundA+height,a[1]],
      [b[0],groundB+height,b[1]],.055,.052);
    if(i===ring.length-1) box(group,'Pereira Annex · galvanized gate post',metal,
      [b[0],groundB+height*.52,b[1]],[.082,height+.076,.082]);
  }
}
