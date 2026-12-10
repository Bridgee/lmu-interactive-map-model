import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=lot-l-approach';
import { drapedStrip } from './campus-terrain.js?v=walk-site-review';
import { groundMaterial } from './campus-ground-material.js?v=walk-site-review';

const cube = new THREE.BoxGeometry(1,1,1);
const finish = (color,roughness=.82) => new THREE.MeshStandardMaterial({color,roughness});
const sheet = finish(0xd5d3c9);
const seam = finish(0xafb0a9);
const cap = finish(0xe0ded5,.65);
const gray = finish(0x9a9f99,.58);
const dark = finish(0x4d5251,.68);
const back = finish(0x333230);
const entranceGlazing = finish(0x35454a,.47);
const weatheredSteel = finish(0xb3b7b2,.72);
const asphalt = groundMaterial('asphalt',0x686560);
const concrete = groundMaterial('concrete',0xbab2a1);
const paintedWhite = finish(0xe0ddce);
const islandSoil = groundMaterial('soil',0x8b775b);
const bollardGeometry = new THREE.CylinderGeometry(.054,.054,1,12);
const buffer = finish(0xd6c285);
const glazing = finish(0x687984,.40);
glazing.userData.windowLight = true;
const lamp = new THREE.MeshStandardMaterial({color:0xd1cfbc,emissive:0xffdb9b,emissiveIntensity:0});
lamp.userData.nightGlow = 'evening';

function box(group,name,mat,[x,y,z],[w,h,d]) {
  const mesh = new THREE.Mesh(cube,mat);
  mesh.name = 'East Hall · '+name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow = mat!==seam && mat!==lamp;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function faceFrame(group,a,b) {
  const dx = b[0]-a[0], dz=b[1]-a[1], length = Math.hypot(dx,dz);
  const ux = dx/length, uz = dz/length;
  function point(t,y,out) { return [a[0]+ux*t-uz*out,y,a[1]+uz*t+ux*out]; }
  function block(name,mat,t,y,out,w,h,d) {
    const mesh = box(group,name,mat,point(t,y,out),[w,h,d]);
    mesh.rotation.y = -Math.atan2(dz,dx);
    return mesh;
  }
  return {point,block,length};
}

function addShallowAwning(wall,x,y,width) {
  wall.block('projecting sheet-metal rain hood',cap,x,y,.38,width,.105,.75).rotateX(.23);
  for (let u=-width/2+.09;u<width/2;u+=.199) {
    wall.block('raised hood seam',seam,x+u,y+.071,.375,.023,.034,.75).rotateX(.23);
  }
  wall.block('rolled awning lip',gray,x,y-.036,.722,width,.078,.072);
  wall.block('entry ceiling lamp',lamp,x,y-.059,.263,.122,.026,.128);
}

export function finishEastHall(group, terrain, base, layout) {
  const elevation = (y)=>y-terrain.referenceElevation-base;
  const eave = elevation(layout.eave_elevation_m);
  const ridge = elevation(layout.roof_elevation_m);
  const annexEave = elevation(layout.lower_roof_elevation_m);
  const ground = (wall,t,out) => {
    const [x,,z] = wall.point(t,0,out);
    return terrain.heightAt(x,z)-base;
  };
  for (const face of layout.frontages) {
    const wall = faceFrame(group,...face.edge_xz_m);
    const {length,block} = wall;
    const gabled = face.shape === 'gable';
    const topAt = (x)=>gabled ? THREE.MathUtils.lerp(eave,ridge,1-2*Math.abs(x/length-.5)) : face.shape==='annex' ? annexEave : eave;
    const groundAt = (t) => ground(wall,t,.14);
    for (let x=.18;x<length;x+=.265) {
      const grade = groundAt(x);
      const top = topAt(x)-.07;
      block('standing-seam wall field',sheet,x,(grade+top)/2,.056,.273,top-grade+.14,.109);
      const skip = face.apertures?.find(({at,width})=>Math.abs(at-x)<width/2+.02);
      for (const [low,high] of skip ? [[grade-.045,grade+skip.sill],[grade+skip.sill+skip.height,top]] : [[grade-.045,top]]) {
        if (high-low>.042) block('vertical seam in metal siding',seam,x,(low+high)/2,.118,.022,high-low,.043);
      }
    }
    block('dark plinth flashing',gray,length*.5,groundAt(length*.5)+.092,.114,length,.093,.084);
    for (const s of [.12,length-.12]) {
      const low = groundAt(s);
      block('edge trim and downspout',cap,s,(topAt(s)+low)/2,.126,.091,topAt(s)-low,.098);
      if (face.downspout) block('round corner drain',gray,s+.08,(topAt(s)+low)/2,.205,.051,topAt(s)-low-.10,.044);
    }
    if (gabled) {
      for(const [f,s] of [[0,1],[.5,-1]]) {
        const half = length/2;
        const bar = block('sloping gable edge flashing',cap,(f+.25)*length,(eave+ridge)/2,.19,
          Math.hypot(half,ridge-eave)+.095,.13,.23);
        bar.rotateZ(s*Math.atan2(ridge-eave,half));
      }
    } else block('continuous metal eave gutter',cap,length*.5,topAt(length*.5)-.045,.15,length+.09,.146,.207);

    for (const opening of face.apertures ?? []) {
      const {type,at,width,height,sill} = opening;
      const y = groundAt(at)+sill;
      const frame = (color) => block(type+' casing',color,at,y+height/2,.149,width+.10,height+.105,.166);
      if (type==='louver') {
        frame(cap);
        block('louver dark recess',dark,at,y+height/2,.246,width-.09,height-.085,.036);
        for(let h=.08;h<height-.06;h+=.079) block('downward metal louver blade',gray,at,y+h,.277,width-.105,.035,.042);
      } else if (type==='paired window') {
        frame(cap);
        block('parking-side paired glazing',glazing,at,y+height/2,.241,width-.115,height-.12,.045);
        block('vertical window mullion',cap,at,y+height/2,.281,.044,height-.079,.038);
        block('metal drip sill',cap,at,y+.006,.292,width+.12,.072,.168);
      } else if (type==='main entrance') {
        frame(gray);
        block('shaded north entry surround',back,at,y+height/2,.237,width-.05,height-.035,.064);
        block('north entrance glazing',entranceGlazing,at,y+height/2+.09,.276,width-.19,height-.26,.035);
        block('entry center frame',gray,at,y+height/2,.305,.041,height-.056,.045);
        block('entry horizontal rail',gray,at,y+.98,.306,width-.17,.056,.049);
        block('entry lower metal kickplate',dark,at,y+.105,.306,width-.16,.164,.046);
        for (const side of [-1,1]) block('north entry pull',cap,at+side*.085,y+1.075,.34,.025,.26,.035);
        block('thin continuous head flashing',cap,at,y+height+.14,.33,width+.66,.065,.61);
        block('north entrance threshold',cap,at,y-.035,.39,width+.26,.085,.64).userData.walkSurface=true;
      } else if (type==='steel door') {
        frame(dark);
        block('metal entrance door',gray,at,y+height/2,.246,width-.10,height-.075,.08);
        block('door lite',glazing,at,y+1.43,.297,width*.62,.78,.035);
        block('pedestrian-door pull',dark,at+width*.31,y+.985,.315,.034,.253,.071);
        addShallowAwning(wall,at,y+height+.20,width+.43);
        block('exterior entrance threshold',cap,at,y-.028,.41,width+.15,.058,.63).userData.walkSurface = true;
      } else {
        frame(cap);
        block('workshop bay dark recess',back,at,y+height/2,.244,width-.10,height-.056,.048);
        const open = type==='open shop bay';
        for(let h=open?height-.23:.084;h<height-.064;h+=.105) {
          block('workshop shutter horizontal rib',gray,at,y+h,.283,width-.119,.090,.045);
        }
        if (open) {
          for(const [u,h] of [[-.30,.685],[.34,1.03]]) {
            block('shaded workshop shelf',dark,at+u*width,y+h,.282,width*.29,.087,.060);
          }
        }
        for (const side of [-1,1]) block('yellow workshop door jamb guard',buffer,at+side*(width/2+.06),y+.443,.31,.076,.89,.080);
      }
    }
    for (const t of face.wall_lamps ?? []) {
      const y=groundAt(t)+2.95;
      block('exterior wall bulkhead',gray,t,y,.150,.254,.21,.188);
      block('exterior bulkhead lens',lamp,t,y,.266,.212,.135,.055);
    }
    for (const [start,end] of face.guards ?? []) {
      const middle=(start+end)/2;
      const y=ground(wall,middle,.63);
      for (const level of [.35,.76]) block('pale yellow workshop barrier',buffer,middle,y+level,.64,end-start,.080,.084);
      const count=Math.ceil((end-start)/2.12);
      for(let i=0;i<=count;i++) {
        const t=THREE.MathUtils.lerp(start,end,i/count);
        block('shop rail post',buffer,t,ground(wall,t,.64)+.43,.64,.076,.865,.09).userData.walkBlocker=true;
      }
    }
    if (face.long_canopy) {
      const [a,b]=face.long_canopy;
      const mid=(a+b)/2;
      block('broad service canopy',cap,mid,topAt(mid)-.33,.6,b-a,0.18,1.27);
      block('service canopy front gutter',gray,mid,topAt(mid)-.40,1.25,b-a,.13,.085);
      for(let t=a+.16;t<b;t+=1.75) block('canopy exposed purlin',seam,t,topAt(mid)-.45,.61,.074,.107,1.24);
    }
  }
  if (layout.north_court) addContainerWorkshop(group,terrain,base,layout.north_court.workshop);
}

function addContainerWorkshop(group,terrain,base,{ bounds_xz_m, height_m }) {
  const [west,north,east,south] = bounds_xz_m;
  const x = (west+east)/2, z = (north+south)/2;
  const length = east-west, depth = south-north;
  const floor = terrain.heightAt(x,z)-base+.09;
  const wall = box(group,'north yard container workshop',weatheredSteel,
    [x,floor+height_m/2,z],[length,height_m,depth]);
  wall.userData.walkBlocker = wall.userData.walkSolid = true;
  const roof = floor+height_m;
  box(group,'container roof with projecting drip edge',cap,[x,roof+.033,z],[length+.14,.07,depth+.12]);
  for (const h of [floor+.105,roof-.083]) {
    box(group,'container horizontal frame',gray,[x,h,north-.019],[length,.164,.076]);
    box(group,'container end frame',gray,[east-.012,h,z],[.102,.164,depth]);
  }
  for (let u=west+.16;u<east-.12;u+=.21) {
    box(group,'container wall corrugation',seam,[u,floor+height_m/2,north-.029],
      [.064,height_m-.27,.084]);
  }
  for (const end of [west,east]) {
    for (let v=north+.18;v<south-.16;v+=.21) {
      box(group,'container end-wall corrugation',seam,[end,floor+height_m/2,v],[.089,height_m-.27,.065]);
    }
    for (const v of [north,south]) {
      box(group,'container corner casting and post',gray,[end,floor+height_m/2,v],[.15,height_m,.16]);
    }
  }
  for (const v of [z-.50,z+.50]) {
    box(group,'container cargo locking bar',dark,[east+.073,floor+height_m/2,v],[.06,height_m-.45,.045]);
  }
}

export function addEastHallNorthWalk(data,court) {
  if (!court) return;
  const {anchor, branch, endpoint} = court.walk;
  const path = data.highways.find(({id}) => id===anchor.way_id);
  const [before,after] = anchor.between_nodes;
  const index = path?.osm_node_ids.indexOf(before) ?? -1;
  if (index<0 || path.osm_node_ids[index+1]!==after || data.route_endpoints.walk.some(({id})=>id===endpoint.id)) return;
  const [start,end] = path.centerline_xz_m.slice(index,index+2);
  const junction = start.map((value,axis)=>THREE.MathUtils.lerp(value,end[axis],anchor.fraction));
  path.osm_node_ids.splice(index+1,0,anchor.node);
  path.centerline_xz_m.splice(index+1,0,junction);
  data.highways.push({
    id:'lmu/path/east-hall-north-main-entrance', highway:'footway', pedestrian_candidate:true,
    vehicle_candidate:false, centerline_xz_m:[junction,branch.xz_m],
    osm_node_ids:[anchor.node,branch.node], width:'1.35', surface:'concrete', authored_pavement:true,
    reference_alignment:court.source_ids,
  });
  data.route_endpoints.walk.push(endpoint);
}

function oval([x,z],[rx,rz],segments=24) {
  return Array.from({length:segments},(_,i)=>{
    const angle = i*2*Math.PI/segments;
    return [x+rx*Math.cos(angle),z+rz*Math.sin(angle)];
  });
}

export function buildEastHallNorthCourt(terrain,court) {
  const group = new THREE.Group();
  group.name = 'East Hall · north entrance and Engineering Design Center court';
  const islandRings = court.tree_islands.map(({center_xz_m,radii_m})=>oval(center_xz_m,radii_m));
  group.add(tintRing(court.asphalt_xz_m,islandRings,terrain,.104,asphalt,'North court weathered asphalt'));
  group.add(tintRing(court.entry_apron_xz_m,[],terrain,.164,concrete,'East Hall north door concrete apron'));
  const stripeVertices = [];
  for (const [from,to] of court.paint_lines_xz_m) drapedStrip(stripeVertices,from,to,.084,terrain,.126);
  for (let i=0;i<6;i++) {
    const x = court.hatch_origin_xz_m[0]+.44*i;
    const z = court.hatch_origin_xz_m[1];
    drapedStrip(stripeVertices,[x,z],[x+.42,z+1.08],.073,terrain,.128);
  }
  const stripes = new THREE.BufferGeometry();
  stripes.setAttribute('position',new THREE.Float32BufferAttribute(stripeVertices,3));
  stripes.computeVertexNormals();
  const paint = new THREE.Mesh(stripes,paintedWhite);
  paint.name = 'North court white stall dividers and striped buffer';
  paint.receiveShadow = true;
  group.add(paint);
  court.tree_islands.forEach(({center_xz_m,radii_m},index)=>{
    const inner = oval(center_xz_m,radii_m.map(value=>value-.135));
    group.add(tintRing(islandRings[index],[inner],terrain,.225,concrete,'Raised concrete tree island curb'));
    group.add(tintRing(inner,[],terrain,.17,islandSoil,'Tree island soil'));
    const [x,z] = center_xz_m;
    const trunk = new THREE.Mesh(bollardGeometry,dark);
    trunk.name = 'Tree trunk collision at the center of its planter';
    trunk.visible = false;
    trunk.position.set(x,terrain.heightAt(x,z)+.93,z);
    trunk.scale.set(2.75,1.85,2.75);
    trunk.userData.walkBlocker = trunk.userData.walkSolid = true;
    group.add(trunk);
  });
  for (const [x,z] of court.bollards_xz_m) {
    const post = new THREE.Mesh(bollardGeometry,paintedWhite);
    post.name = 'North court white bollard';
    post.position.set(x,terrain.heightAt(x,z)+.58,z);
    post.scale.y = .94;
    post.castShadow = true;
    post.userData.walkBlocker = post.userData.walkSolid = true;
    group.add(post);
    box(group,'bollard base plate',gray,[x,terrain.heightAt(x,z)+.113,z],[.18,.027,.18]);
  }
  for (const [x,z] of court.wheel_stops_xz_m) {
    box(group,'white parking wheel stop',paintedWhite,[x,terrain.heightAt(x,z)+.157,z],[1.34,.108,.20]);
  }
  return group;
}
