import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js';
import { tintRing } from './campus-fields.js?v=burns-aquatics';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { signLettering } from './campus-sign-lettering.js';
import { buildMappedStairs } from './campus-stairs.js';
import { addTrees } from './landscape.js?v=chapel-garden-seats';

const paint = (color, roughness = .85) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
const beam = paint(0xd3d0c8);
const blue = paint(0x2c527c, .67);
const crimson = paint(0x81545a);
crimson.side = THREE.FrontSide;
const underside = paint(0xbab9ad,.82);
underside.side = THREE.BackSide;
const metal = paint(0xa2a7a3, .66);
const roofLight = paint(0xdddbbb, .58);
const dark = paint(0x363e41, .63);
const glass = paint(0x43565f, .42);
glass.userData.windowLight = true;
const sconce = new THREE.MeshStandardMaterial({ color: 0xece6d9, emissive: 0xffe5ac, emissiveIntensity: 0 });
sconce.userData.nightGlow = 'evening';
const solidBox = new THREE.BoxGeometry();

function box(group, name, finish, center, size) {
  const mesh = new THREE.Mesh(solidBox, finish);
  mesh.name = name;
  mesh.position.set(...center);
  mesh.scale.set(...size);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function piece(group, name, finish, positions) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  if (finish.map) setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry, finish);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function quad(positions, a, b, c, d) {
  positions.push(...a, ...b, ...c, ...a, ...c, ...d);
}

function roofSpan(group, profile, skyStrip, datum) {
  const bands = [[], [], [], []];
  const [skyLeft, skyRight] = skyStrip;
  profile.slice(1).forEach(([z1, level1, end1, far1], i) => {
    const [z0, level0, end0, far0] = profile[i];
    const y0 = level0 - datum, y1 = level1 - datum;
    const a = [end0, skyLeft, skyRight, far0];
    const b = [end1, skyLeft, skyRight, far1];
    for (let strip = 0; strip < 3; strip++) {
      quad(bands[strip], [a[strip], y0, z0], [b[strip], y1, z1],
        [b[strip + 1], y1, z1], [a[strip + 1], y0, z0]);
    }
    for (const [x0, x1] of [[end0,end1], [far0,far1]]) {
      quad(bands[3], [x0,y0,z0],[x1,y1,z1],[x1,y1-.20,z1],[x0,y0-.20,z0]);
    }
    if (i === 0 || i === profile.length - 2) {
      const [z,y,west,east] = i === 0 ? [z0,y0,end0,far0] : [z1,y1,end1,far1];
      quad(bands[3], [west,y,z],[east,y,z],[east,y-.20,z],[west,y-.20,z]);
    }
    const z = (z0 + z1) / 2, y = (y0 + y1) / 2 - .17;
    const x = (end0 + far0 + end1 + far1) / 4;
    const length = (far0 + far1 - end0 - end1) / 2;
    box(group, 'Gersten covered walk · galvanized roof purlin', metal, [x,y,z], [length,.12,.105]);
  });
  for (const [name, points] of [['west',bands[0]], ['east',bands[2]]]) {
    piece(group, `Gersten covered walk · ${name} standing-seam roof`, crimson, points).castShadow = true;
    piece(group, `Gersten covered walk · galvanized ${name} roof soffit`, underside,
      points.map((value,i) => i%3 === 1 ? value-.078 : value));
  }
  piece(group, 'Gersten covered walk · central translucent roof strip', roofLight, bands[1]).castShadow = true;
  piece(group, 'Gersten covered walk · thin metal eaves', metal, bands[3]).castShadow = true;

  for (let x = skyLeft + .48; x < skyRight - .48; x += .64) {
    for (const [i, [z,y]] of profile.slice(1).entries()) {
      const [prevZ, prevY] = profile[i];
      const bar = box(group, 'Gersten covered walk · skylight glazing bar', metal, [x,(y+prevY)*.5-datum-.088,(z+prevZ)*.5],
        [.042,.07,Math.hypot(z-prevZ,y-prevY)]);
      bar.rotation.x = -Math.atan2(y-prevY,z-prevZ);
    }
  }
}

function frames(group, terrain, layout) {
  const datum = terrain.referenceElevation;
  const [zFront,zWall] = layout.frame_z_m;
  const [front,back] = layout.frame_top_elevations_m.map(level => level - datum);
  for (const [i,x] of layout.frame_x_m.entries()) {
    const ground = terrain.heightAt(x,zFront) - .13;
    const height = front - ground;
    const column = box(group, 'Gersten covered walk · concrete portal column', beam,
      [x, (front+ground)/2,zFront], [.77,height,.76]);
    column.userData.walkBlocker = column.userData.walkSolid = true;
    box(group, 'Gersten covered walk · blue inner column face', blue,[x,(front+ground)/2,zFront+.385],[.54,height,.027]);
    const outline = [
      [zFront-.37, front], [zWall, back], [zWall, back-.44], [zFront-.37, front-1.15],
    ];
    const frame = [], underside = [];
    for (const side of [-1,1]) {
      const plane = outline.map(([z,y]) => [x + side*.33, y, z]);
      quad(frame, ...plane);
    }
    for (let j=0; j<outline.length; j++) {
      const [z0,y0] = outline[j], [z1,y1] = outline[(j+1)%outline.length];
      quad(j===2 ? underside : frame, [x-.33,y0,z0],[x+.33,y0,z0],[x+.33,y1,z1],[x-.33,y1,z1]);
    }
    piece(group, 'Gersten covered walk · tapered concrete portal beam', beam, frame).castShadow = true;
    piece(group, 'Gersten covered walk · blue beam soffit', blue, underside).castShadow = true;
    const lampY = back - .65;
    box(group, 'Gersten covered walk · narrow ceiling fixture', metal, [x-.33,lampY,zWall-1.46], [.37,.16,.21]);
    box(group, 'Gersten covered walk · evening fixture lens', sconce, [x-.33,lampY-.09,zWall-1.46], [.27,.036,.14]);
    if (typeof document === 'undefined') continue;
    const outer = i === 0 || i === layout.frame_x_m.length-1;
    const mark = signLettering(i % 2 === 0 ? 'LMU' : 'LIONS', outer ? 2.5 : 2.05, .48,
      { color: outer ? '#8c2945' : '#eee9da', serif: true });
    mark.name = 'Gersten covered walk · raised beam lettering';
    mark.position.set(x + .342,front-.50,zFront+2.05);
    mark.rotation.y = Math.PI/2;
    group.add(mark);
  }
}

function glazedEntrance(group, terrain, [x,z,width,height,leaves], southFacing = false) {
  const grade = terrain.heightAt(x,z) + .17;
  const side = southFacing ? 'Burns south' : 'Gersten north';
  const face = (offset) => z + (southFacing ? offset : -offset);
  box(group, `${side} · dark lobby glazing reveal`, dark, [x,grade+height/2,z], [width+.28,height+.13,.17]);
  box(group, `${side} · continuous lobby glazing`, glass, [x,grade+height/2,face(.107)], [width,height,.076]);
  const columns = Math.max(3, Math.round(width/.84));
  for (let i=0;i<=columns;i++) {
    box(group, `${side} · exterior mullion`, metal,
      [x+width*(i/columns-.5),grade+height/2,face(.164)], [.047,height,.055]);
  }
  for (let y=.24;y<height;y+=.72) {
    box(group, `${side} · horizontal curtain-wall rail`, metal,[x,grade+y,face(.181)],[width,.052,.062]);
  }
  for (const dx of leaves) {
    box(group, `${side} · entry door leaf`, glass,[x+dx,grade+1.18,face(.205)],[.86,2.26,.049]);
    box(group, `${side} · door header`, metal,[x+dx,grade+2.31,face(.233)],[.9,.066,.085]);
    box(group, `${side} · door pull`, metal,[x+dx+Math.sign(dx)*.27,grade+1.10,face(.265)],[.047,.34,.066]);
  }
  box(group, `${side} · entry threshold`, beam,[x,grade-.039,face(.26)],[width+.18,.082,.51]).userData.walkSurface = true;
}

function entryAndBooth(group, terrain, layout) {
  for (const door of layout.gates) {
    const [x,z,width,height] = door;
    const head = terrain.heightAt(x,z) + height + .18;
    const upper = layout.frame_top_elevations_m[1] - .32 - terrain.referenceElevation;
    box(group, 'Gersten north · tall concrete lobby wall above glass', beam,
      [x,(upper+head)/2,z+.76],[width+.88,upper-head,1.82]);
    box(group, 'Gersten north · flush concrete glazing head', metal,
      [x,head+.043,z-.122],[width+.40,.11,.16]);
    glazedEntrance(group, terrain, door);
  }
  const [x,z,rx,rz] = layout.booth_xz_radii_m;
  const base = terrain.heightAt(x,z)-.14;
  const booth = new THREE.Mesh(new THREE.CylinderGeometry(1,1,7.6,24), beam);
  booth.name = 'Gersten north · rounded box-office volume';
  booth.scale.set(rx,1,rz);
  booth.position.set(x,base+3.8,z);
  booth.castShadow = booth.receiveShadow = true;
  booth.userData.walkBlocker = booth.userData.walkSolid = true;
  group.add(booth);
  const front = z-rz-.009;
  const window = box(group, 'Gersten north · ticket glazing', glass,[x,base+1.86,front],[1.89,1.21,.095]);
  window.rotation.y = .03;
  box(group, 'Gersten north · box-office sign band', beam,[x,base+3.15,front],[2.7,.37,.22]);
  box(group, 'Gersten north · ticket shelf', metal,[x,base+1.24,front],[1.95,.08,.31]);
  if (typeof document === 'undefined') return;
  const sign = signLettering('GERSTEN PAVILION',2.42,.18,{ color:'#6d3549' });
  sign.name = 'Gersten north · pavilion lettering on ticket band';
  sign.position.set(x,base+3.15,front-.116);
  sign.rotation.y = Math.PI;
  group.add(sign);
}

function ground(group, terrain, layout) {
  const slab = groundMaterial('concrete', 0xc3b5ae);
  const apron = tintRing(layout.apron_xz_m,[],terrain,.178,slab,'Gersten covered walk · concrete plaza');
  apron.userData.walkSurface = true;
  group.add(apron);
  const bands = [], joints = [];
  for (const [a,b] of layout.paver_bands) drapedStrip(bands,a,b,.52,terrain,.187);
  piece(group,'Gersten covered walk · muted red inset pavers',groundMaterial('pavers',0xa77472),bands);
  const [x0,z0,x1,z1] = layout.joint_bounds_xz_m;
  for (let x=x0; x<x1; x+=3.05) drapedStrip(joints,[x,z0],[x,z1],.019,terrain,.192);
  for (let z=z0; z<z1; z+=3.28) drapedStrip(joints,[x0,z],[x1,z],.017,terrain,.192);
  piece(group,'Gersten covered walk · concrete slab joints',paint(0x9b8f85),joints);

  const [x,z,rx,rz] = layout.planter;
  const circle = (extra) => Array.from({length:41}, (_,i) => {
    const a = i * 2*Math.PI / 40;
    return [x+(rx+extra)*Math.cos(a),z+(rz+extra)*Math.sin(a)];
  });
  const outer = circle(.20), inner = circle(-.16);
  const foliage = tintRing(inner,[],terrain,.24,groundMaterial('grass',0x71824f),'Gersten east · raised circular planting bed');
  const rim = tintRing(outer,[inner],terrain,.29,beam,'Gersten east · round concrete planter cap');
  group.add(foliage,rim);
  const skirt = [];
  const pt = (point,h) => [point[0],terrain.heightAt(...point)+h,point[1]];
  for (const [i,b] of outer.slice(1).entries()) quad(skirt,pt(outer[i],.02),pt(b,.02),pt(b,.29),pt(outer[i],.29));
  piece(group,'Gersten east · round concrete planter wall',beam,skirt).userData.walkBlocker = true;
  const plants = [{xz_m:[x+.29,z-.48],ground_m:terrain.heightAt(x,z)+.23,
    form:'broadleaf',height_m:3.4,radius_m:1.32}];
  for (let i=0;i<32;i++) {
    const a=i*Math.PI/16, u=x+(rx-.61)*Math.cos(a), v=z+(rz-.61)*Math.sin(a);
    plants.push({xz_m:[u,v],ground_m:terrain.heightAt(u,v)+.22,form:'broadleaf',
      height_m:.4+.09*Math.cos(i*1.4),radius_m:.46,trunk_scale:.11});
  }
  addTrees(group,plants,paint(0x869140));
}

function stair(group, terrain, spec) {
  const { points_xz_m:points, width_m:width, landing_elevation_m:top, mid_landing_m:mid } = spec;
  const y0 = terrain.heightAt(...points[0]) + .180;
  const y1 = top - terrain.referenceElevation;
  const approach = [y0,(y0+y1)/2,(y0+y1)/2,y1];
  for (const [first,last] of [[0,1],[2,3]]) {
    const a = points[first], b = points[last];
    const heightAt = (_,z) => THREE.MathUtils.lerp(approach[first],approach[last], (z-a[1])/(b[1]-a[1]))-.25;
    const flight = buildMappedStairs({ centerline_xz_m:[a,b] }, { heightAt }, {
      label:'Burns south · exterior metal stair flight', width_m:width, model_treads:spec.treads_per_flight, handrails:true,
    });
    for (const tread of flight.children.filter(({ userData }) => userData.walkSurface)) {
      tread.name = 'Burns south · external stair tread';
      tread.material = metal;
    }
    group.add(flight);
  }
  const [x,z] = points[1];
  box(group,'Burns south · intermediate stair landing',metal,
    [x,approach[1]-.09,z-mid/2],[width,.18,mid+.07]).userData.walkSurface = true;
  for (const side of [-1,1]) {
    const railX = x + side * (width/2-.10);
    for (const distance of [0,mid]) {
      box(group,'Burns south · stair landing rail post',metal,
        [railX,approach[1]+.47,z-distance],[.054,.94,.054]);
    }
    box(group,'Burns south · stair landing handrail',metal,
      [railX,approach[1]+.94,z-mid/2],[.056,.054,mid+.06]);
  }
  const [endX,endZ] = points.at(-1);
  box(group,'Burns south · exterior stair top platform',beam,
    [endX,y1-.12,endZ-.54],[width+.2,.24,1.14]).userData.walkSurface = true;
  const wallTop = spec.vestibule_top_elevation_m - terrain.referenceElevation;
  box(group, 'Burns south · upper stair vestibule wall', beam,
    [endX,(wallTop+y1-.22)/2,spec.door_z_m-1.16],[width+.64,wallTop-y1+.22,2.16]);
  box(group, 'Burns south · upper stair vestibule roof flashing', metal,
    [endX,wallTop+.03,spec.door_z_m-1.16],[width+.72,.13,2.25]);
  glazedEntrance(group, { heightAt: () => y1-.17 }, [endX, spec.door_z_m, 2.4, 2.80, [-.48,.48]], true);
}

export function buildAthleticCourt(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Gersten and Burns · covered outdoor court';
  roofSpan(group,layout.roof_xz_elevation_m,layout.skylight_edges_x_m,terrain.referenceElevation);
  frames(group,terrain,layout);
  entryAndBooth(group,terrain,layout);
  ground(group,terrain,layout);
  stair(group,terrain,layout.stair);
  return group;
}

export function addGerstenCoveredWalk(data, layout) {
  if (!layout || data.route_endpoints.walk.some(({id}) => id === layout.walk.endpoint.id)) return;
  const link = layout.walk;
  const anchor = data.highways.find(({ id }) => id === link.anchor_way);
  if (!anchor?.osm_node_ids.includes(link.osm_node_ids[0])) return;
  data.highways.push({
    id: link.id, name:'Gersten pavilion covered approach', highway:'footway', surface:'concrete',
    pedestrian_candidate:true, vehicle_candidate:false, authored_pavement:true, width:'3.2',
    osm_node_ids:link.osm_node_ids, centerline_xz_m:link.points_xz_m,
  });
  data.route_endpoints.walk.push(link.endpoint);
}
