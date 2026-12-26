import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { tintRing } from './campus-fields.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { signLettering } from './campus-sign-lettering.js';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: .88, side: THREE.DoubleSide });
const blue = groundMaterial('concrete', 0x5c7990);
const green = groundMaterial('concrete', 0x849064);
const white = material(0xf1efe8);
const steel = material(0x333936);
const red = material(0xa8363b);
const navy = material(0x272c3a);
const bannerBlue = material(0x39628f);
const screen = material(0x384a41);
const lamp = material(0xe2d8ac);
lamp.emissive.setHex(0xffdfa1);
lamp.emissiveIntensity = 0;
lamp.userData.nightGlow = 'evening';

export function addTennisWalk(data, layout) {
  const link = layout?.forecourt_link;
  if (!link || data.highways.some(({id}) => id === link.id)) return;
  const locate = (node) => {
    const way = data.highways.find(({osm_node_ids}) => osm_node_ids.includes(node));
    return way?.centerline_xz_m[way.osm_node_ids.indexOf(node)];
  };
  const start = locate(link.anchor_node), end = locate(link.end_node);
  if (!start || !end) return;
  data.highways.push({
    id: link.id, name: 'Gersten forecourt to Tennis Center exterior path',
    highway:'footway', pedestrian_candidate:true, vehicle_candidate:false, surface:'concrete',
    width:link.width_m, authored_pavement:true, reference_alignment:layout.source_ids,
    centerline_xz_m:[start,...link.intermediate_xz_m,end],
    osm_node_ids:[link.anchor_node,...link.intermediate_xz_m.map((_,i)=>link.id+'/'+i),link.end_node],
  });
  data.route_endpoints.walk.push(layout.walk_endpoint);
}

function wireMaterial(diagonal) {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = diagonal ? (x + y) % size : x;
      const b = diagonal ? (x - y + size) % size : y;
      const index = 4 * (y * size + x);
      data.set([255, 255, 255, a < 3 || b < 3 ? 255 : 0], index);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ color: 0x252c2c, map: texture,
    alphaTest: .22, side: THREE.DoubleSide, roughness: .93 });
}
const net = wireMaterial(false);
const chainLink = wireMaterial(true);

function rails(group) {
  const bars = new Map();
  const add = (finish, a, b, width, depth = width) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const axis = end.clone().sub(start);
    const geometry = new THREE.BoxGeometry(axis.length(), width, depth)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0), axis.normalize()))
      .translate(...start.lerp(end, .5));
    if (!bars.has(finish)) bars.set(finish, []);
    bars.get(finish).push(geometry);
  };
  const finish = () => {
    for (const [finish, parts] of bars) {
      const mesh = new THREE.Mesh(mergeBuildingSolids(parts), finish);
      mesh.name = 'Tennis Center · rails, furniture and fixtures';
      mesh.receiveShadow = mesh.castShadow = true;
      group.add(mesh);
    }
  };
  return { add, finish };
}

function meshPanel(group, name, finish, corners, repetitions, blocker = false) {
  const [a,b,c,d] = corners;
  const [steps, rows] = repetitions;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a,...b,...c,...c,...b,...d], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,steps,0,0,rows,0,rows,steps,0,steps,rows], 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, finish);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.userData.walkBlocker = blocker;
  group.add(mesh);
  return mesh;
}

function netAt(group, add, groundHeight, x0, x1, z) {
  const center = (x0+x1)/2;
  const sections = 12;
  const point = (part, top) => {
    const t = part / sections, x = THREE.MathUtils.lerp(x0,x1,t);
    const height = .914 + .156 * (2*t - 1) ** 2;
    return [x,groundHeight(x,z)+(top ? height : .036),z];
  };
  for (let i = 0; i < sections; i++) {
    const a = point(i,false), b = point(i+1,false);
    const c = point(i,true), d = point(i+1,true);
    meshPanel(group,'Tennis Center · open-weave court net',net,[a,b,c,d],[24,23],true);
    add(white,c,d,.047,.022);
  }
  for (const x of [x0,x1]) {
    const y = groundHeight(x,z);
    add(steel,[x,y,z],[x,y+1.09,z],.08,.08);
  }
  const y = groundHeight(center,z);
  add(white,[center,y+.025,z],[center,y+.914,z],.044,.019);
}

// West spectator terrace facing the Burns / Gersten forecourt. Side returns
// and aisle positions are fitted to the photo set, not surveyed entrances.
export const westTerrace = {
  north:137.8, south:169.8, depth:2.76, rise:.525, aisleWidth:1.64,
  aisles:[139.2,151.25,156.3,166.25],
};

function spectatorSteps(group,add,terrain,layout) {
  const [west] = layout.bounds_xz_m;
  const {north,south,depth,rise,aisleWidth,aisles} = westTerrace;
  const head=west-depth, back=head-4.4;
  const concrete=groundMaterial('concrete',0xd6ad90);
  const faces=material(0xb78169), clip=material(0x858584);
  const tops=[],walls=[],landing=[];
  const quad=(buf,a,b,c,d)=>buf.push(...a,...b,...c,...c,...b,...d);
  const foot=z=>terrain.heightAt(west,z)+.172;
  const cuts=[north,...aisles.flatMap(z=>[z-aisleWidth/2,z+aisleWidth/2]),south];
  // Shared stations keep adjacent runs and the top landing at the same elevation.
  for(let k=1;k<cuts.length;k++){
    const a=cuts[k-1], b=cuts[k], steps=k%2===0 ? 6 : 3;
    const count=Math.ceil((b-a)/.5);
    for(let j=0;j<count;j++){
      const s=a+(b-a)*j/count, t=a+(b-a)*(j+1)/count;
      const pt=(x,z,h)=>[x,foot(z)+h,z];
      const rear=z=>[back,terrain.heightAt(back,z)+.035,z];
      quad(landing,rear(s),rear(t),pt(head,s,rise),pt(head,t,rise));
      for(let n=0;n<steps;n++){
        const x=head+depth*n/steps, end=head+depth*(n+1)/steps;
        const top=rise*(steps-n)/steps, low=rise*(steps-n-1)/steps;
        quad(tops,pt(x,s,top),pt(x,t,top),pt(end,s,top),pt(end,t,top));
        quad(walls,pt(end,s,top),pt(end,t,top),pt(end,s,low),pt(end,t,low));
        if(steps===3 && j%4===2){
          const z=(s+t)/2;
          add(clip,pt(end-.085,z,top+.007),pt(end+.008,z,top+.007),.015,.055);
          add(clip,pt(end+.008,z,top),pt(end+.008,z,top-.09),.016,.055);
        }
      }
    }
    // A half-riser cheek at each junction between seating and stair treads.
    if(steps===6)for(const z of [a,b])for(let n=1;n<6;n+=2){
      const x=head+depth*n/6, end=x+depth/6, h=foot(z)+rise*(6-n)/6;
      quad(walls,[x,h,z],[end,h,z],[x,h+rise/6,z],[end,h+rise/6,z]);
    }
  }
  for(const z of [north,south]){
    let x=head;
    for(let n=0;n<3;n++){
      const end=x+depth/3, h=foot(z)+rise*(3-n)/3;
      quad(walls,[x,h,z],[end,h,z],[x,terrain.heightAt(x,z),z],[end,terrain.heightAt(end,z),z]);
      x=end;
    }
    quad(walls,[back,terrain.heightAt(back,z)+.035,z],[head,foot(z)+rise,z],
      [back,terrain.heightAt(back,z),z],[head,terrain.heightAt(head,z),z]);
  }
  // Two lawns between the ring round the planter and the terrace, on the slope of the landing
  const lawns=[];
  if(layout.plaza){
    const {centre_xz_m:[cx,cz],ring_radius_m:ring,west_x_m:left,east_x_m:right,lawns_z_m:spans}=layout.plaza;
    const at=(x,z)=>[x,Math.max(terrain.heightAt(x,z)+.05,x<back?-Infinity:THREE.MathUtils.lerp(terrain.heightAt(back,z)+.035,foot(z)+rise,(x-back)/(head-back))+.03),z];
    const start=z=>Math.abs(z-cz)<ring ? Math.max(left,cx+Math.sqrt(ring**2-(z-cz)**2)) : left;
    for(const [from,to] of spans)for(let j=0,n=Math.ceil((to-from)/.3);j<n;j++){
      const s=from+(to-from)*j/n,t=from+(to-from)*(j+1)/n,p=start(s),q=start(t);
      if(p>=right||q>=right)continue;
      for(let k=0;k<4;k++)quad(lawns,at(p+(right-p)*k/4,s),at(q+(right-q)*k/4,t),at(p+(right-p)*(k+1)/4,s),at(q+(right-q)*(k+1)/4,t));
    }
  }
  for(const [name,buf,finish] of [['plaza lawns',lawns,groundMaterial('grass',0x84a258)],['spectator treads',tops,concrete],
    ['riser faces',walls,faces],['west landing',landing,groundMaterial('concrete',0xd6c2ab)]]){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(buf,3));
    g.computeVertexNormals();
    setGroundUV(g);
    const mesh=new THREE.Mesh(g,finish);
    mesh.name='Tennis Center · '+name;
    mesh.receiveShadow=true;
    mesh.userData.placeId=layout.id;
    mesh.userData.walkSurface=buf!==walls;
    mesh.userData.walkStair=buf===tops;
    group.add(mesh);
  }
}

function perimeter(group, add, groundHeight, layout) {
  const [west,north,east,south] = layout.bounds_xz_m;
  const [gateNorth,gateSouth] = layout.east_gate_z_m;
  const [shelterWest,shelterEast] = layout.shelter_x_m;   // the walls of the shelter close the fence line here
  const edge = [
    [[west,north],[shelterWest,north]], [[shelterEast,north],[east,north]], [[east,north],[east,gateNorth]],
    [[east,gateNorth],[east,gateSouth]], [[east,gateSouth],[east,south]],
    [[east,south],[west,south]], [[west,south],[west,westTerrace.south]],
    [[west,westTerrace.north],[west,north]],
  ];
  for (const [i,[[x0,z0],[x1,z1]]] of edge.entries()) {
    const gate = i === 3, count = Math.ceil(Math.hypot(x1-x0,z1-z0)/(gate ? 1.8 : 3.75));
    const point = (t, offset) => {
      const x=THREE.MathUtils.lerp(x0,x1,t), z=THREE.MathUtils.lerp(z0,z1,t);
      return [x,groundHeight(x,z)+offset,z];
    };
    const height = gate ? 2.22 : layout.fence_height_m;
    for (let j=0; j<count; j++) {
      const start=j/count, end=(j+1)/count;
      const a=point(start,.035), b=point(end,.035), c=point(start,height), d=point(end,height);
      meshPanel(group, gate ? 'Tennis Center · east mesh gate leaves' : 'Tennis Center · chain-link enclosure',
        chainLink,[a,b,c,d],[Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])*10),Math.ceil(height*10)],true);
      add(steel,c,d,.047);
      add(steel,a,c,.067);
      if (gate) add(steel,a,b,.049);
    }
    add(steel,point(1,.03),point(1,height),.067);
  }
  const y = groundHeight(east,layout.scoreboard_z_m);
  const at = (z,dy) => [east-.14,y+dy,z];
  for (const [z0,z1,finish] of layout.east_panels_z_m.map(([a,b,tone]) => [a,b,tone==='red' ? red : bannerBlue])) {
    const y0 = Math.min(groundHeight(east,z0),groundHeight(east,z1))+.20;
    const footer = (z,dy) => [east-.055,y0+dy,z];
    meshPanel(group,'Tennis Center · colored windscreen',finish,
      [footer(z0,0),footer(z1,0),footer(z0,2.43),footer(z1,2.43)],[1,1]);
  }
  const [z0,z1]=layout.scoreboard_digits_z_m;
  add(navy,at(z0,4.32),at(z1,4.32),2.62,.14);
  add(red,at(z0+.04,4.28),at(z1-.04,4.28),1.84,.17);
  for (const z of [z0+.42,z1-.42]) add(steel,at(z,.00),at(z,5.55),.14);
  const span = (z1-z0)/6;
  for (let column=0; column<6; column++) {
    const start=z0+span*column+.11;
    for (const dy of [3.64,4.04,4.46,4.85]) add(navy,at(start,dy),at(start+span-.20,dy),.24,.20);
  }
  if (typeof document !== 'undefined') {
    const sign = (text,z,offset,width,height,serif=false) => {
      const label = signLettering(text,width,height,{ color:'#f7f3e8',serif });
      label.name = 'Tennis Center · '+(Array.isArray(text) ? text.join(' · ') : text);
      label.rotation.y = -Math.PI/2;
      label.position.set(east-.26,y+offset,z);
      group.add(label);
    };
    sign('LMU',layout.scoreboard_z_m,5.91,1.8,.63,true);
    sign('TENNIS',layout.scoreboard_z_m,5.40,2.1,.36);
    sign('LOYOLA MARYMOUNT UNIVERSITY',layout.scoreboard_z_m,3.11,z1-z0-.12,.27,true);
    sign(['TENNIS CENTER','HOME OF LIONS'],layout.banner_text_z_m,1.42,9.0,1.28);
  }
  for (const z of layout.east_bench_z_m) {
    const x=east-1.17, base=groundHeight(x,z);
    add(red,[x,base+.43,z-.77],[x,base+.43,z+.77],.081,.41);
    add(red,[x+.22,base+.73,z-.77],[x+.22,base+.73,z+.77],.22,.065);
    for (const end of [z-.60,z+.60]) add(steel,[x,base+.015,end],[x,base+.53,end],.045,.065);
  }
  // The western view down the row has seating on the court dividers
  // and small paired pennants facing the spectators.
  for(const x of [-36,-16.7,2.6,21,40.7]){
    for(const z of [151.9,158.1]){
      const y=groundHeight(x,z);
      add(red,[x,y+.44,z-.84],[x,y+.44,z+.84],.085,.4);
      add(red,[x+.18,y+.75,z-.84],[x+.18,y+.75,z+.84],.22,.065);
      for(const u of [z-.62,z+.62]){
        add(steel,[x,y,u],[x,y+.42,u],.052);
        add(steel,[x+.18,y+.43,u],[x+.18,y+.8,u],.04);
      }
    }
  }
  for(const z of [148.6,161.6]){
    const x=west+1.25,y=groundHeight(x,z);
    add(steel,[x,y,z],[x,y+5.5,z],.086);
    for(const s of [-1,1]){
      const a=z+.06*s,b=z+.66*s;
      add(steel,[x,y+4.93,a],[x,y+4.93,b],.045);
      meshPanel(group,'Tennis Center · west honors banner',z<155 ? red : bannerBlue,
        [[x,y+3.68,a],[x,y+3.68,b],[x,y+4.92,a],[x,y+4.92,b]],[1,1]);
      if(typeof document!=='undefined'){
        const title=signLettering(['LMU','TENNIS'],.48,.42,{color:'#faf5ee'});
        title.rotation.y=-Math.PI/2;
        title.position.set(x-.012,y+4.42,(a+b)/2);
        group.add(title);
      }
    }
  }
  for (const [x,z,direction] of layout.light_mast_xz_m) {
    const base=groundHeight(x,z);
    const tip=[x,base+6.3,z+direction*.66];
    add(steel,[x,base+.02,z],[x,base+6.0,z],.095);
    add(steel,[x,base+6.0,z],tip,.061);
    add(steel,tip,[x,tip[1],tip[2]+direction*.39],.25,.31);
    add(lamp,[x,tip[1]-.131,tip[2]],[x,tip[1]-.131,tip[2]+direction*.36],.014,.24);
  }
}

export function buildTennisCenter(terrain, courts, layout, approach) {
  const group = new THREE.Group();
  group.name = 'LMU Tennis Center';
  const { add, finish } = rails(group);
  const markings = [];
  const groundHeight=(x,z)=>terrain.heightAt(x,z)+.19;
  if (layout) {
    const [x0,z0,x1,z1]=layout.bounds_xz_m;
    const apron = tintRing([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],courts.map(({footprint_xz_m})=>footprint_xz_m),terrain,.172,green,
      'Tennis Center · green acrylic runoffs');
    setGroundUV(apron.geometry);
    apron.userData.walkSurface=true;
    apron.userData.placeId=layout.id;
    group.add(apron);
    spectatorSteps(group,add,terrain,layout);
  }
  if (approach) {
    const path = [];
    for (let i=1; i<approach.centerline_xz_m.length; i++) {
      drapedStrip(path,approach.centerline_xz_m[i-1],approach.centerline_xz_m[i],approach.width,terrain,.186);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(path,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const link = new THREE.Mesh(geometry,groundMaterial('concrete',0xbfb6a5));
    link.name = 'Gersten forecourt · concrete approach to Tennis Center';
    link.userData.walkSurface = true;
    link.receiveShadow = true;
    group.add(link);
  }
  for (const { id, footprint_xz_m: ring } of courts) {
    const [x0,z0]=ring[0], [x1,z1]=ring[2];
    const center = (x0+x1)/2, z = (z0+z1)/2;
    const playing = tintRing(ring,[],terrain,.19,blue,'Tennis Center · blue acrylic playing surface');
    setGroundUV(playing.geometry);
    playing.userData.walkSurface=true;
    playing.userData.placeId=id;
    group.add(playing);
    const line = (a,b) => drapedStrip(markings,a,b,.052,terrain,.205);
    for (const x of [x0+.04,x0+1.372,x1-1.372,x1-.04]) line([x,z0+.04],[x,z1-.04]);
    for (const end of [z0+.04,z1-.04]) {
      line([x0+.04,end],[x1-.04,end]);
      line([center,end],[center,end+Math.sign(z-end)*.11]);
    }
    for (const end of [z-6.4,z+6.4]) line([x0+1.372,end],[x1-1.372,end]);
    line([center,z-6.4],[center,z+6.4]);
    netAt(group,add,groundHeight,x0-.914,x1+.914,z);
  }
  const marks = new THREE.BufferGeometry();
  marks.setAttribute('position',new THREE.Float32BufferAttribute(markings,3));
  marks.computeVertexNormals();
  const stripes = new THREE.Mesh(marks,white);
  stripes.name = 'Tennis Center · baselines, service lines and singles alleys';
  stripes.receiveShadow = true;
  group.add(stripes);
  if (layout) perimeter(group,add,groundHeight,layout);
  finish();
  return group;
}
