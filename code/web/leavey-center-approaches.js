import * as THREE from './vendor/three/three.module.min.js';
import { buildMappedStairs } from './campus-stairs.js';
import { tintRing } from './campus-fields.js?v=burns-aquatics';
import { groundMaterial } from './campus-ground-material.js';
import { signLettering } from './campus-sign-lettering.js';

const cube = new THREE.BoxGeometry();
const finish = (color, roughness = .86) => new THREE.MeshStandardMaterial({color,roughness});
const plaster = finish(0xc9bba4);
const concrete = finish(0xc8c0ae);
const lintel = finish(0x574d3f);
const metal = finish(0x68756c,.62);
const glass = finish(0x536779,.54);
glass.userData.windowLight = 'evening';

function block(group, name, material, pos, size, yaw = 0) {
  const mesh = new THREE.Mesh(cube,material);
  mesh.name = name;
  mesh.position.set(...pos);
  mesh.scale.set(...size);
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function sign(group, words, x, y, z, direction, width, height, color = '#e8dfca') {
  if (typeof document === 'undefined') return;
  const lettering = signLettering(words,width,height,{color});
  lettering.name = 'Leavey Center · exterior wayfinding lettering';
  lettering.position.set(x,y,z);
  lettering.rotation.y = direction;
  group.add(lettering);
}

export function addLeaveyCenterFacade(group, terrain, base, review) {
  const spec = review.collins_east;
  if (spec) {
    const [x,z] = spec.door_xz_m;
    const doorstep = spec.landing_elevation_m - terrain.referenceElevation - base;
    // The deep dark header and narrow plaster returns frame the glass at the same plane.
    block(group,'Collins Center · recessed exterior entry backing',lintel,[x+.09,doorstep+1.33,z],[.22,2.79,3.18]);
    block(group,'Collins Center · blue gray exterior door glass',glass,[x+.23,doorstep+1.25,z],[.071,2.48,2.77]);
    for (const dz of [-1.42,-.48,.55,1.41]) {
      block(group,'Collins Center · glazed entry vertical rail',metal,[x+.291,doorstep+1.23,z+dz],[.077,2.49,.057]);
    }
    for (const h of [.29,2.49]) block(group,'Collins Center · horizontal glazed door rail',metal,
      [x+.29,doorstep+h,z],[.075,.065,2.90]);
    block(group,'Collins Center · room-side glass door pull',concrete,
      [x+.327,doorstep+1.19,z-.25],[.085,.24,.033]);
    for (const dz of [-1.82,1.82]) {
      block(group,'Collins Center · plaster portal return',plaster,[x+.35,doorstep+1.51,z+dz],[.69,3.05,.38]);
    }
    block(group,'Collins Center · dark fascia above door',lintel,[x+.22,doorstep+2.79,z],[.46,.22,3.39]);
    sign(group,'COLLINS CENTER',x+.459,doorstep+2.79,z,Math.PI/2,2.90,.181,'#d4bd94');
  }
  for (const {xz_m:[x,z],facing,sill_elevation_m:sill,width_m:width,height_m:height} of review.west_openings ?? []) {
    const y = sill - terrain.referenceElevation - base + height/2;
    const direction = THREE.MathUtils.degToRad(facing);
    const nx = Math.sin(direction), nz = Math.cos(direction);
    const place = (name,finish,dx,dy,offset,w,h,d) =>
      block(group,name,finish,[x+nz*dx+nx*offset,y+dy,z-nx*dx+nz*offset],[w,h,d],direction);
    place('Leavey Hall west · projecting plaster window jambs',plaster,0,0,.064,width+.21,height+.17,.15);
    place('Leavey Hall west · narrow recessed glazing',glass,0,0,.151,width,height,.042);
    place('Leavey Hall west · thin bronze sash',metal,0,-height*.24,.185,width,.049,.044);
    place('Leavey Hall west · exterior window sill',concrete,0,-height/2-.064,.164,width+.22,.094,.24);
  }
}

function sweep(group, name, material, a, b, thickness) {
  const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b);
  const length = u.distanceTo(v);
  const mesh = block(group,name,material,u.clone().lerp(v,.5).toArray(),[thickness,length,thickness]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.sub(u).normalize());
  return mesh;
}

function railings(group, [a,b], [bottom,top], width, sides = [-1,1]) {
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const run = Math.hypot(dx,dz);
  const point = (t, height, side) => [
    a[0]+dx*t+side*dz/run*(width/2-.055), bottom+(top-bottom)*t+height,
    a[1]+dz*t-side*dx/run*(width/2-.055),
  ];
  const n = Math.ceil(run/.151);
  for (const side of sides) {
    for (const height of [.20,.94]) sweep(group,'Collins Center · sloping metal rail',metal,
      point(0,height,side),point(1,height,side),height>.3 ? .051 : .031);
    for (let i=0;i<=n;i++) {
      const t = i/n;
      sweep(group,'Collins Center · narrow railing picket',metal,point(t,.12,side),point(t,.94,side),i%8===0?.042:.021);
    }
    for (let i=5;i<n-2;i+=9) {
      const scroll = new THREE.Mesh(new THREE.TorusGeometry(.092,.012,5,12),metal);
      scroll.position.set(...point(i/n,.54,side));
      scroll.rotation.y = -Math.atan2(dz,dx);
      scroll.scale.y = 1.41;
      scroll.name = 'Collins Center · decorative railing scroll';
      group.add(scroll);
    }
  }
}

export function buildLeaveyCenterApproaches(terrain, review) {
  const group = new THREE.Group();
  group.name = 'Leavey Center · Collins east stair and planted bank';
  const spec = review.collins_east;
  if (!spec) return group;
  const { stairs_xz_m:[a,b], width_m:width, landing_elevation_m:ledge } = spec;
  const bottom = terrain.heightAt(...a)+.112, top = ledge-terrain.referenceElevation;
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const rise = top-bottom;
  const length = Math.hypot(dx,dz);
  const heightAt = (x,z) => bottom + rise*((x-a[0])*dx+(z-a[1])*dz)/length**2-.25;
  const stairs = buildMappedStairs({centerline_xz_m:[a,b]}, {heightAt},
    {label:'Collins Center · east concrete stair flight',width_m:width,model_treads:spec.treads});
  group.add(stairs);
  railings(group,[a,b],[bottom,top],width);
  const level = { heightAt:() => top };
  const landing = tintRing(spec.landing_xz_m,[],level,.006,groundMaterial('concrete',0xbcad98),
    'Collins Center · upper door landing');
  landing.userData.walkSurface = true;
  group.add(landing);
  railings(group,spec.landing_edge_xz_m,[top,top],.14,[1]);
  const pad = tintRing(spec.foot_xz_m,[],terrain,.195,groundMaterial('concrete',0xc1b7a5),'Collins Center · outside approach paving');
  pad.userData.walkSurface = true;
  group.add(pad);

  const shrub = new THREE.SphereGeometry(1,10,7);
  const shrubs = new THREE.InstancedMesh(shrub,finish(0x456335),spec.hedge_lines.length*96);
  shrubs.name = 'Leavey Hall east · layered dense evergreen ground cover';
  shrubs.receiveShadow = true;
  const pose = new THREE.Object3D();
  let count = 0;
  const bankFinish = groundMaterial('grass',0x48623b);
  for (const [start,end,spread,tall] of spec.hedge_lines) {
    const width = spread * .71;
    const [x0,z0] = start, [x1,z1] = end;
    const bank = [[x0-width,z0],[x0+width,z0],[x1+width,z1],[x1-width,z1],[x0-width,z0]];
    group.add(tintRing(bank,[],terrain,.14,bankFinish,'Leavey Hall east · continuous hedge base'));
    const run = Math.hypot(end[0]-start[0],end[1]-start[1]);
    const rows = 2, columns = Math.min(48,Math.ceil(run/.64));
    for (let j=0;j<rows;j++) for (let i=0;i<columns;i++) {
      const t=(i+.5)/columns;
      const x=THREE.MathUtils.lerp(start[0],end[0],t)+(j-.5)*spread;
      const z=THREE.MathUtils.lerp(start[1],end[1],t)+Math.sin(i*4.19+j)*.18;
      pose.position.set(x,terrain.heightAt(x,z)+tall*.24,z);
      pose.scale.set(spread*.61,tall*(.46+(i%4)*.036), .47+(i%4)*.039);
      pose.updateMatrix();
      shrubs.setMatrixAt(count,pose.matrix);
      shrubs.setColorAt(count++,new THREE.Color().setScalar(.90+(i%5)*.035));
    }
  }
  shrubs.count = count;
  group.add(shrubs);
  const [signX,signZ]=spec.directory_xz_m;
  const ground = terrain.heightAt(signX,signZ);
  for (const zz of [-.54,.54]) block(group,'Collins Center · directory post',metal,
    [signX,ground+.65,signZ+zz],[.062,1.30,.058]);
  block(group,'Collins Center · exterior brown directory',lintel,[signX,ground+1.18,signZ],[.071,.63,1.22]);
  sign(group,['LEAVEY CENTER','COLLINS CENTER'],signX+.039,ground+1.18,signZ,Math.PI/2,1.12,.48);
  return group;
}

export function addCollinsCenterStop(data, spec) {
  const approach = spec?.walk_link;
  if (!approach || data.route_endpoints.walk.some(({id}) => id === approach.endpoint.id)) return;
  const anchor = data.highways.find(({id}) => id === approach.way);
  if (!anchor?.osm_node_ids.includes(approach.nodes[0])) return;
  data.highways.push({id:approach.id,name:'Collins Center stair foot',highway:'footway',surface:'concrete',
    width:'1.6',pedestrian_candidate:true,vehicle_candidate:false,authored_pavement:true,
    osm_node_ids:approach.nodes,centerline_xz_m:approach.points_xz_m});
  data.route_endpoints.walk.push(approach.endpoint);
}
