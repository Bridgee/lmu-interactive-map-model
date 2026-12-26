import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { signLettering } from './campus-sign-lettering.js';

// Public-domain half-round Cretan construction by AnonMoos. The semicircular
// arcs are adapted to the site's decomposed-granite pad and entrance axis.
// https://commons.wikimedia.org/wiki/File:Cretan-labyrinth-half-round.svg
function cretanLines() {
  const arc = (radius, clockwise) => Array.from({ length: 45 }, (_, index) => {
    const angle = Math.PI * (clockwise ? 1 - index / 44 : index / 44);
    return [25 + radius * Math.cos(angle), 125 + radius * Math.sin(angle)];
  });
  return [
    [[-100,-100],[-300,-100],...arc(325,true),[350,-150],[50,-150],[50,-50],[250,-50],
      ...arc(225,false),[-200,0],[200,0],...arc(175,false),[-150,50],[-50,50],...arc(75,true),[100,100]],
    [[100,-100],[300,-100],...arc(275,false),[-250,-50],[-50,-50],[-50,-150],[-350,-150],
      ...arc(375,true),[400,-200],[0,-200],...arc(25,true),[50,50],[150,50],...arc(125,false),[-100,100]],
  ];
}

export function buildSlowTimeGarden(site, terrain) {
  const group = new THREE.Group();
  group.name = site.name;
  const [cx, cz] = site.center_xz_m;
  const angle = THREE.MathUtils.degToRad(site.heading_degrees);
  const facing = [Math.sin(angle), -Math.cos(angle)];
  const across = [-facing[1], facing[0]];
  const scale = site.radius_m / 400;
  const at = ([x, depth]) => [cx + across[0] * x + facing[0] * depth, cz + across[1] * x + facing[1] * depth];
  const arc = Array.from({ length: 49 }, (_, i) => {
    const t = Math.PI * i / 48;
    return [25 + 395 * Math.cos(t), 125 + 395 * Math.sin(t)];
  });
  const pad = [[-370,-218],[420,-218],...arc,[-370,-218]].map(([x,z]) => at([(x - 25) * scale,(z - 140) * scale]));
  const granite = tintRing(pad, [], terrain, .085, groundMaterial('gravel', 0xc9b491),
    'Slow Time Garden · decomposed-granite labyrinth');
  setGroundUV(granite.geometry);
  granite.userData.placeId = site.id;
  group.add(granite);

  const positions = [];
  for (const line of cretanLines()) {
    const points = line.map(([u,v]) => at([(u - 25) * scale,(v - 140) * scale]));
    for (let i = 1; i < points.length; i++) drapedStrip(positions, points[i - 1], points[i], .028, terrain, .107);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const engravings = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: 0xa18d71, roughness: .98, side: THREE.DoubleSide,
  }));
  engravings.name = 'Slow Time Garden · dark seven-circuit lines';
  group.add(engravings);
  const stone = new THREE.MeshStandardMaterial({ color: 0xa69f82, roughness: .99, flatShading: true });
  const slate = new THREE.MeshStandardMaterial({ color: 0x8b8d81, roughness: .96, flatShading: true });
  const castConcrete = new THREE.MeshStandardMaterial({ color: 0xb9b29f, roughness: .91 });
  function place(label, geometry, material, px, pz, halfHeight, rotation = 0) {
    const [x,z] = at([px,pz]);
    const object = new THREE.Mesh(geometry, material);
    object.name = label;
    object.position.set(x, terrain.heightAt(x,z) + halfHeight, z);
    object.rotation.y = rotation;
    object.castShadow = object.receiveShadow = true;
    object.userData.placeId = site.id;
    group.add(object);
    return object;
  }
  for (const [x,z,w,h,d,turn] of site.stones) {
    const rock = new THREE.DodecahedronGeometry(1, 0).scale(w / 2, h / 2, d / 2);
    const piece = place('Slow Time Garden · weathered stone',rock,h > 1 ? slate : stone,x,z,h * .43,turn);
    piece.rotation.z = x > 0 ? .12 : -.09;
    piece.userData.walkBlocker = h > .8;
  }
  for (const [x,z,turn] of site.benches) {
    place('Slow Time Garden · concrete seat', new THREE.BoxGeometry(1.55,.10,.45), castConcrete, x,z,.49,turn);
    for (const offset of [-.45,.45]) {
      const [xx,zz] = [x + offset * Math.cos(turn + angle),z + offset * Math.sin(turn + angle)];
      place('Slow Time Garden · round seat pier',new THREE.CylinderGeometry(.14,.17,.46,12),castConcrete,xx,zz,.23);
    }
  }
  if (typeof document !== 'undefined') {
    const [x,z] = at([-1.49,-5.84]);
    const sign = signLettering(['SLOW TIME','ZONE'], .43, .15, { color:'#6d6956' });
    sign.name = 'Slow Time Garden · name on stone';
    sign.position.set(x, terrain.heightAt(x,z)+.146,z);
    sign.rotation.set(-.92,0,0);
    group.add(sign);
  }
  return group;
}
