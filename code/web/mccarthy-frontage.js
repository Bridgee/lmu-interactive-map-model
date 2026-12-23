import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js';
import { addTrees } from './landscape.js?v=chapel-garden-seats';
import { tintRing } from './campus-fields.js?v=burns-aquatics';

const cube = new THREE.BoxGeometry();
const finish = (color, roughness=.87) => new THREE.MeshStandardMaterial({color,roughness});
const curvedPlaster = finish(0xcfac8c);
const bronze = finish(0x565149,.62);
const glass = finish(0x51616a,.46);
glass.userData.windowLight = 'residential';
const metal = finish(0x8e8d80,.62);
const concrete = finish(0xc8baa5);
const light = new THREE.MeshStandardMaterial({color:0xece3d2,emissive:0xffd5a0,emissiveIntensity:0});
light.userData.nightGlow = 'outdoor';

function box(group, name, paint, pos, size, yaw = 0) {
  const mesh = new THREE.Mesh(cube,paint);
  mesh.name=name;
  mesh.position.set(...pos);
  mesh.scale.set(...size);
  mesh.rotation.y=yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function addMcCarthyLobby(parent, outline, orientation, terrain, base, spec) {
  if (!spec) return null;
  const local = y => y-terrain.referenceElevation-base;
  const handled = new Set();
  for (let i = spec.arc_edges[0]; i <= spec.arc_edges[1]; i++) {
    const [a,b] = [outline[i - 1],outline[i]];
    const dx = b[0]-a[0], dz = b[1]-a[1], length = Math.hypot(dx,dz);
    const nx = orientation*dz/length, nz = -orientation*dx/length;
    const center = [(a[0]+b[0])/2,(a[1]+b[1])/2];
    const yaw = -Math.atan2(dz,dx);
    const start = local(spec.sill_elevation_m);
    const top = local(spec.arc_crown_elevation_m);
    const shell = (name,material,y,width,height,depth,outset) => box(parent,name,material,
      [center[0]+nx*outset,y,center[1]+nz*outset],[width,height,depth],yaw);
    shell('McCarthy Hall · curved two-storey lobby wall',curvedPlaster,(start+top)/2,length+.04,top-start,.166,.035);
    for (const [centerY,height] of [[start+1.42,2.35],[top-1.61,1.14]]) {
      shell('McCarthy lobby · dark curved glazing recess',bronze,centerY,length-.02,height+.10,.078,.138);
      shell('McCarthy lobby · curved continuous window glazing',glass,centerY,length-.10,height,.044,.181);
      shell('McCarthy lobby · bronze window transom',bronze,centerY-height*.28,length-.07,.051,.061,.213);
    }
    shell('McCarthy lobby · broad curved plaster head',curvedPlaster,top-.426,length+.05,.79,.24,.063);
    shell('McCarthy lobby · narrow roof fascia',concrete,top-.037,length+.063,.097,.285,.062);
    handled.add(i);
  }
  return handled;
}

export function finishMcCarthyArcade(group, width, height) {
  for (const x of [-width*.456,-width*.19,width*.193,width*.457]) {
    box(group,'McCarthy arcades · bronze sconce mount',bronze,[x,2.28,.275],[.17,.49,.11]);
    box(group,'McCarthy arcades · exterior wall lamp',light,[x,2.28,.339],[.088,.39,.073]);
  }
  for (const x of [-.62,.62]) {
    box(group,'McCarthy Hall · main entrance door leaf',glass,[x,1.30,-1.017],[1.15,2.48,.079]);
    box(group,'McCarthy Hall · glazed door horizontal rail',bronze,[x,.77,-.97],[1.16,.054,.064]);
    box(group,'McCarthy Hall · entrance pull',metal,[x*.38,1.08,-.956],[.043,.30,.073]);
  }
  box(group,'McCarthy Hall · canopy forward edge',bronze,[0,height-1.20,-.48],[2.78,.14,.74]).rotation.x = -.08;
  box(group,'McCarthy Hall · covered entry slab',concrete,[0,.012,-.58],[2.82,.13,1.81]).userData.walkSurface = true;
}

export function addMcCarthyEntryRoute(data, spec) {
  const link = spec?.approach;
  if (!link || data.route_endpoints.walk.some(({id}) => id === link.endpoint.id)) return;
  const path = data.highways.find(({id}) => id === link.anchor_way);
  if (!path?.osm_node_ids.includes(link.nodes[0])) return;
  data.highways.push({
    id:link.id, name:'McCarthy Hall outdoor court', highway:'footway',pedestrian_candidate:true,
    vehicle_candidate:false,authored_pavement:true,surface:'concrete',width:String(link.width_m),
    centerline_xz_m:link.points_xz_m,osm_node_ids:link.nodes,
  });
  data.route_endpoints.walk.push(link.endpoint);
}

export function buildMcCarthyCourt(terrain, spec) {
  const group = new THREE.Group();
  group.name = 'McCarthy Hall · colored concrete and low planters';
  const court = tintRing(spec.court_xz_m,[],terrain,.199,groundMaterial('concrete',0xb79a8b),
    'McCarthy court · rose-tinted concrete');
  court.userData.walkSurface = true;
  group.add(court);
  const lines = [];
  for (const [a,b] of spec.control_joints) drapedStrip(lines,a,b,.023,terrain,.21);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
  geometry.computeVertexNormals();
  const joints = new THREE.Mesh(geometry,finish(0x8c7b72));
  joints.name = 'McCarthy court · contraction joints at the entrance';
  joints.receiveShadow = true;
  group.add(joints);
  for (const [a,b,width] of spec.planters) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx,dz);
    const yaw = -Math.atan2(dz,dx), x = (a[0]+b[0])/2, z = (a[1]+b[1])/2;
    const y = terrain.heightAt(x,z);
    box(group,'McCarthy court · low stucco planter wall',curvedPlaster,
      [x,y+.295,z],[length,.63,width],yaw).userData.walkBlocker = true;
    box(group,'McCarthy court · planter coping',concrete,[x,y+.625,z],[length+.07,.095,width+.08],yaw);
  }
  const foliage = finish(0x586b44);
  addTrees(group, spec.trees.map(([x,z,height,form,radius]) =>
    ({xz_m:[x,z],form,height_m:height,radius_m:radius,ground_m:terrain.heightAt(x,z),trunk_scale:form==='palm'?.98:1.23})),foliage);
  for (const [x,z] of spec.bollards) box(group,'McCarthy court · dark courtyard bollard',bronze,
    [x,terrain.heightAt(x,z)+.62,z],[.081,.85,.081]).userData.walkBlocker = true;
  return group;
}
