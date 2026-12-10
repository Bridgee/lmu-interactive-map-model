import { registerStopLine } from './campus-transport.js';
import { indexParkingPaint, stallBands } from './campus-parking-stalls.js';
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=lot-g-surface';
import { drapedStrip } from './campus-terrain.js';
import { signLettering } from './campus-sign-lettering.js';
import { roadText, stallMark } from './daum-approach.js?v=whelan-lot';

const finish = color => new THREE.MeshStandardMaterial({ color, roughness: .94, side: THREE.DoubleSide });
const soil = finish(0x8b735b);
const curb = finish(0xbdb3a2);
const grass = finish(0x798950);
const white = finish(0xe6e1d2);
const blue = finish(0x4479a9);
const red = finish(0xaa5147);
const steel = finish(0x727772);

export function addWhelanLotEndpoints(data, layout) {
  if (!layout || data.route_endpoints.walk.some(({ id }) => id === layout.endpoints[0].id)) return;
  const edits = layout.endpoints.map(endpoint => {
    const way = data.highways.find(({ id }) => id === endpoint.way_id);
    const i = way?.osm_node_ids.indexOf(endpoint.after_node) ?? -1;
    return { way, i, endpoint };
  });
  if (edits.some(({ way, i, endpoint }) => i < 0 || way.osm_node_ids[i+1] !== endpoint.before_node)) return;
  for (const { way, i, endpoint } of edits) {
    const [a,b] = [way.centerline_xz_m[i],way.centerline_xz_m[i+1]];
    const position = a.map((value, axis) => THREE.MathUtils.lerp(value, b[axis], endpoint.fraction));
    way.osm_node_ids.splice(i+1,0,endpoint.node);
    way.centerline_xz_m.splice(i+1,0,position);
    const { id, label, node } = endpoint;
    data.route_endpoints.walk.push({ id,label,node });
  }
}

function mesh(parent, name, points, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  const surface = new THREE.Mesh(geometry,material);
  surface.name = name;
  surface.receiveShadow = true;
  parent.add(surface);
  return surface;
}

function ringLines(points, ring, terrain, width, lift) {
  for (const [i,a] of ring.entries()) drapedStrip(points, a, ring[(i+1)%ring.length],width,terrain,lift);
}

function hatching(parent, { name, ring, stripes, color }, terrain) {
  const points = [];
  ringLines(points, ring, terrain, .083, .256);
  const [a,b,c,d] = ring;
  for (let i = 1; i <= stripes; i++) {
    const t = i/(stripes+1);
    const start = a.map((u,j)=>THREE.MathUtils.lerp(u,b[j],t));
    const end = d.map((u,j)=>THREE.MathUtils.lerp(u,c[j],Math.min(1,t+.14)));
    drapedStrip(points,start,end,.074,terrain,.257);
  }
  mesh(parent,name,points,color==='red'?red:white);
}

function accessibleSign(parent, terrain, [x,z]) {
  const base = terrain.heightAt(x,z);
  const position = new THREE.Group();
  position.name = 'Lot W · blue accessible parking sign';
  position.position.set(x,base+.22,z);
  position.rotation.y = -1.45;
  const post = new THREE.Mesh(new THREE.BoxGeometry(.046,1.93,.051),steel);
  post.position.y = .965;
  const board = new THREE.Mesh(new THREE.BoxGeometry(.336,.452,.029),blue);
  board.position.y = 1.94;
  position.add(post,board);
  if (typeof document !== 'undefined') {
    const lettering = signLettering('♿︎',.29,.255,{ color:'#fff9ed' });
    lettering.position.set(0,1.98,.018);
    position.add(lettering);
  }
  parent.add(position);
}

function bikeRails(parent, terrain, positions) {
  const curve = new THREE.CatmullRomCurve3([[0,.01,0],[0,.66,0],[.12,.73,0],[.53,.73,0],[.65,.66,0],[.65,.01,0]]
    .map(point=>new THREE.Vector3(...point)));
  const rail = new THREE.TubeGeometry(curve,16,.025,6);
  for (const [x,z] of positions) {
    const mesh = new THREE.Mesh(rail,steel);
    mesh.name = 'Whelan Hall · exterior bicycle rail';
    mesh.position.set(x,terrain.heightAt(x,z)+.20,z);
    mesh.rotation.y = .13;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

export function addWhelanLotDetails(group, markings, terrain, layout) {
  const place = new THREE.Group();
  place.name = 'Whelan Lane · Lot W parking and sidewalks';
  group.add(place);
  for (const { label,ring_xz_m:ring } of layout.islands) {
    place.add(tintRing(ring,[],terrain,.32,soil,label));
    const kerb = [];
    for (const [i,a] of ring.entries()) {
      const b=ring[(i+1)%ring.length];
      const aa=[a[0],terrain.heightAt(...a)+.202,a[1]];
      const bb=[b[0],terrain.heightAt(...b)+.202,b[1]];
      const top=([x,y,z])=>[x,y+.136,z];
      kerb.push(...aa,...top(aa),...bb,...bb,...top(aa),...top(bb));
    }
    ringLines(kerb,ring,terrain,.116,.338);
    mesh(place,'Lot W · raised planting island curb',kerb,curb);
  }
  place.add(tintRing(layout.hedge_bed_xz_m,[],terrain,.119,grass,'Lot W · chapel-side low planting edge'));
  for (const hatch of layout.hatching) hatching(markings,hatch,terrain);
  const borders = [];
  for (const ring of layout.access_stalls_xz_m) ringLines(borders,ring,terrain,.09,.257);
  const paint = mesh(markings,'Lot W · blue accessible bay outlines',borders,blue);
  indexParkingPaint(paint, 'lot-w-accessible-bays', layout.source_ids, layout.access_stalls_xz_m.map((ring_xz_m, i) => ({
    key: `bay/${i + 1}`, ring_xz_m, use: 'modeled_accessible_marking',
  })), 'lot-w');
  for (const icon of layout.access_symbols_xz_m) stallMark(markings,terrain,icon,.13);
  for (const sign of layout.access_signs_xz_m) accessibleSign(place,terrain,sign);
  bikeRails(place,terrain,layout.bike_rails_xz_m);
  const stop = [];
  drapedStrip(stop,...layout.stop_bar_xz_m,.31,terrain,.257);
  registerStopLine(mesh(markings, 'Lot W · southbound stop line', stop, white), {
    id: 'lot-w-exit', line: layout.stop_bar_xz_m, width_m: .31, source_ids: layout.source_ids,
    board_id: 'lmu/traffic/lot-w-exit-stop', control_id: 'node/7544291310',
  });
  roadText(markings,terrain,'STOP',...layout.stop_text_xz_m,-.13,2.7,1.24);
}
