import { registerStopLine } from './campus-transport.js';
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { buildGardenGrasses } from './interfaith-garden.js?v=b6a';

const concrete = new THREE.MeshStandardMaterial({ color: 0xcec3ae, roughness: .94, side: THREE.DoubleSide });
const brick = new THREE.MeshStandardMaterial({ color: 0x98765f, roughness: .96, side: THREE.DoubleSide });
const timber = new THREE.MeshStandardMaterial({ color: 0x75634b, roughness: .96 });
const paint = new THREE.MeshStandardMaterial({ color: 0xe6e0cb, roughness: .99, side: THREE.DoubleSide });
const block = new THREE.BoxGeometry();

export function addMbongiRoutes(data, layout) {
  if (!layout || data.highways.some(({ id }) => id === layout.routes[0].id)) return;
  const loop = data.highways.find(({ id }) => id === layout.loop_way_id);
  const nodes = new Set(data.highways.filter(({ pedestrian_candidate }) => pedestrian_candidate)
    .flatMap(({ osm_node_ids }) => osm_node_ids));
  if (loop?.osm_node_ids[0] !== layout.remove_road_stub_node || !layout.connections.every(node => nodes.has(node))) return;
  // The original spur stopped in the road. The marked crossing joins the south sidewalk to the apron.
  loop.osm_node_ids = loop.osm_node_ids.slice(1);
  loop.centerline_xz_m = loop.centerline_xz_m.slice(1);
  for (const record of layout.routes) {
    data.highways.push({
      id: record.id, name: record.label, highway: 'footway', footway: record.footway, surface: record.surface,
      width: String(record.width_m), centerline_xz_m: record.xz_m, osm_node_ids: record.nodes,
      pedestrian_candidate: true, vehicle_candidate: false, reference_alignment: true, source_ids: layout.source_ids,
    });
  }
  data.route_endpoints.walk.push(layout.endpoint);
}

function box(parent, name, material, position, size) {
  const mesh = new THREE.Mesh(block, material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...size);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function strips(parent, name, lines, terrain, material, lift) {
  const vertices = [];
  for (const { endpoints: [a,b], width } of lines) drapedStrip(vertices, a, b, width, terrain, lift);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addMbongiBluffBank(group, terrain, bank) {
  group.add(buildGardenGrasses(bank,terrain,'Whelan Lane · pine bank bunchgrasses',[0x6b785b,0x7e8b66]));
  const metal=new THREE.MeshStandardMaterial({color:0x50554c,roughness:.74,metalness:.10});
  const bulb=new THREE.MeshStandardMaterial({color:0xdfd6b4,roughness:.48,emissive:0xb79562,emissiveIntensity:0});
  bulb.userData.nightGlow='evening';
  const postGeometry=new THREE.CylinderGeometry(.033,.038,1,10);
  const foundationGeometry=new THREE.CylinderGeometry(.21,.24,.13,16);
  const globeGeometry=new THREE.SphereGeometry(.038,8,6);
  const anchors=bank.light_posts.map(([x,z,height])=>{
    const y=terrain.heightAt(x,z)+.07;
    const foundation=new THREE.Mesh(foundationGeometry,concrete);
    foundation.name='Mbongi west lawn · round festoon pole footing';
    foundation.position.set(x,y+.062,z);
    foundation.receiveShadow=true;
    group.add(foundation);
    const post=new THREE.Mesh(postGeometry,metal);
    post.name='Mbongi west lawn · dark festoon support';
    post.scale.y=height;
    post.position.set(x,y+height/2,z);
    post.castShadow=true;
    group.add(post);
    return new THREE.Vector3(x,y+height,z);
  });
  for(const [a,b] of bank.light_runs){
    const start=anchors[a],end=anchors[b],count=Math.ceil(start.distanceTo(end)/.91);
    const points=[];
    for(let i=0;i<=count;i++){
      const t=i/count;
      const at=start.clone().lerp(end,t);
      at.y-=.31*4*t*(1-t);
      points.push(at);
      if(i===0||i===count)continue;
      const globe=new THREE.Mesh(globeGeometry,bulb);
      globe.name='Mbongi west lawn · small festoon light';
      globe.position.set(at.x,at.y-.061,at.z);
      group.add(globe);
    }
    const cable=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),count*2,.009,5,false),metal);
    cable.name='Mbongi west lawn · sagging outdoor light cable';
    group.add(cable);
  }
}

export function addMbongiGround(group, markings, terrain, layout) {
  const place = new THREE.Group();
  place.name = 'Mbongi Spot · Whelan Lane approach';
  group.add(place);
  if (layout.bluff_bank) addMbongiBluffBank(place,terrain,layout.bluff_bank);
  const apron = tintRing(layout.apron_ring_xz_m, [], terrain, .346, concrete, 'Mbongi Spot · scored concrete apron');
  place.add(apron);
  const transition=tintRing(layout.south_ramp_ring_xz_m, [], terrain, .224, concrete, 'Whelan Lane · south curb transition');
  // Ease the road end of the existing panel to the asphalt plane. The
  // far side keeps the authored plaza height and the same four corners.
  const [start,end] = layout.south_ramp_ring_xz_m;
  const dx = end[0]-start[0], dz = end[1]-start[1];
  const edge = Math.hypot(dx,dz);
  const vertices = transition.geometry.attributes.position;
  for (let i=0; i<vertices.count; i++) {
    const offset = ((vertices.getZ(i)-start[1])*dx-(vertices.getX(i)-start[0])*dz)/edge;
    vertices.setY(i, vertices.getY(i)-.034*THREE.MathUtils.clamp(1-offset/2,0,1));
  }
  transition.geometry.computeVertexNormals();
  transition.userData.gradeSupport=true;
  place.add(transition);
  const bands = strips(place, 'Mbongi Spot · brick paving bands', layout.apron_bands, terrain, brick, .353);
  // The other end of the crossing lands on the first corner of the apron.
  // Keep the decorative inlay with its host slab at the lowered return.
  const [x,z] = layout.apron_ring_xz_m[0];
  for (const mesh of [apron,bands]) {
    const p = mesh.geometry.attributes.position;
    for (let i=0; i<p.count; i++) {
      const distance = Math.hypot(p.getX(i)-x, p.getZ(i)-z);
      p.setY(i, p.getY(i)-.17*(1-THREE.MathUtils.smoothstep(distance,.85,3.5)));
    }
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  }
  const line = layout.stop_bar_xz_m;
  const bar = strips(markings, 'Whelan Lane · chapel-side stop line', [{ endpoints: line, width: .34 }], terrain, paint, .241);
  registerStopLine(bar, {
    id: 'whelan-chapel-lot', line, width_m: .34, source_ids: layout.source_ids,
    board_id: 'lmu/traffic/whelan-chapel-stop', control_id: 'node/122474470',
  });

  const points = layout.bank_rail_xz_m.map(([x,z]) => new THREE.Vector3(x, terrain.heightAt(x,z), z));
  for (const point of points) {
    box(place, 'Whelan Lane · wood verge rail post', timber, [point.x,point.y + .39,point.z], [.12,.86,.12]);
  }
  for (let i = 1; i < points.length; i++) {
    const start = points[i-1].clone();
    const finish = points[i];
    const delta = finish.clone().sub(start);
    const mid = start.lerp(finish, .5);
    for (const height of [.46,.76]) {
      const rail = box(place, 'Whelan Lane · timber verge rail', timber, [mid.x,mid.y + height,mid.z],
        [delta.length(),.094,.095]);
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0), delta.clone().normalize());
    }
  }
}
