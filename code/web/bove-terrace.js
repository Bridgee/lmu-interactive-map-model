import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

export function gradeBoveTerrace(spec, datum) {
  if (!spec) return null;
  const [originX, originZ] = spec.northwest_corner_xz_m;
  const yaw = THREE.MathUtils.degToRad(spec.u_bearing_from_east_degrees);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const [left, front, right, wall] = spec.bounds_uv_m;
  const lower = spec.elevation_m - datum - .075;
  return (x, z, height) => {
    if (x < originX - 13 || x > originX + 26 || z < originZ - 14 || z > originZ + 15 || height <= lower) return height;
    const dx = x - originX, dz = z - originZ;
    const u = dx*cos + dz*sin, v = -dx*sin + dz*cos;
    const edge = Math.min(u-left, right-u, v-front, wall-v);
    return THREE.MathUtils.lerp(height, lower, THREE.MathUtils.smoothstep(edge, -.9, .45));
  };
}

export function buildBoveTerrace(spec, terrain) {
  const root = new THREE.Group();
  root.name = 'Margaret R. Bove Meditation and Sculpture Garden';
  const [x, z] = spec.northwest_corner_xz_m;
  root.position.set(x, spec.elevation_m - terrain.referenceElevation, z);
  root.rotation.y = -THREE.MathUtils.degToRad(spec.u_bearing_from_east_degrees);

  const concrete = new THREE.MeshStandardMaterial({ color: 0xc0b9a9, roughness: .95 });
  const rail = new THREE.MeshStandardMaterial({ color: 0x434948, roughness: .63, metalness: .32 });
  const glazing = new THREE.MeshStandardMaterial({ color: 0x426770, roughness: .29, metalness: .13 });
  glazing.userData.windowLight = true;
  const [left, front, right, wall] = spec.bounds_uv_m;
  const width = right - left, length = wall - front;
  function box(name, finish, [u,y,v], dimensions) {
    const geometry = new THREE.BoxGeometry(...dimensions);
    if (finish.map) setGroundUV(geometry.translate(u,y,v));
    const part = new THREE.Mesh(geometry, finish);
    if (!finish.map) part.position.set(u,y,v);
    part.name = name;
    part.castShadow = part.receiveShadow = true;
    root.add(part);
    return part;
  }
  box('Bove garden · jointed concrete terrace', groundMaterial('concrete',0xaba99e),
    [(left+right)/2,-.11,(front+wall)/2],[width,.22,length]).userData.walkSurface = true;
  box('Bove garden · bronze relief retaining wall', concrete, [right-.20,1.49,(front+wall)/2],
    [.40,2.98,length]).userData.walkBlocker = true;

  const railPieces = [];
  for (const [ax,az,bx,bz] of [[left,wall,left,front],[left,front,right-.40,front]]) {
    const dx=bx-ax,dz=bz-az, run=Math.hypot(dx,dz);
    // A ray at shoulder/leg height can slip between the thin horizontal
    // rails when approaching from lower ground. Use their full envelope.
    const guard = box('Bove garden · continuous rail collision',rail,
      [(ax+bx)/2,.53,(az+bz)/2],[run+.045,1.06,.045]);
    guard.rotation.y = -Math.atan2(dz,dx);
    guard.visible = false;
    guard.userData.walkBlocker = true;
    const bays = Math.ceil(run / 1.35);
    for (let i=0;i<=bays;i++) {
      railPieces.push(new THREE.BoxGeometry(.045,1.06,.045).translate(ax+dx*i/bays,.53,az+dz*i/bays));
    }
    for (const y of [.17,.55,.80,1.055]) {
      railPieces.push(new THREE.BoxGeometry(run,.038,.044).rotateY(-Math.atan2(dz,dx))
        .translate((ax+bx)/2,y,(az+bz)/2));
    }
  }
  const guardrail = new THREE.Mesh(mergeBuildingSolids(railPieces),rail);
  guardrail.name = 'Bove garden · dark horizontal guardrail';
  guardrail.castShadow = true;

  root.add(guardrail);

  const [bayStart, bayEnd] = spec.glazed_run_u_m;
  box('Marymount Center · garden-side glazing', glazing, [(bayStart+bayEnd)/2,1.19,wall-.22],
    [bayEnd-bayStart,2.32,.16]);
  box('Marymount Center · stone lintel', concrete, [(bayStart+bayEnd)/2,2.42,wall-.28],
    [bayEnd-bayStart+.42,.26,.29]);
  for (const u of spec.mullions_u_m) {
    box('Marymount Center · glazing mullion', rail,[u,1.18,wall-.322],[.050,2.34,.079]);
  }
  box('Marymount Center · door transom', rail,[(bayStart+bayEnd)/2,2.01,wall-.348],
    [bayEnd-bayStart,.055,.039]);
  for (const u of spec.pull_handles_u_m) {
    box('Marymount Center · door pull', rail,[u,1.03,wall-.399],[.037,.325,.047]);
  }

  const mulch = groundMaterial('gravel',0x89775d);
  const trunks = new THREE.MeshStandardMaterial({ color:0x615343,roughness:.98 });
  const leaves = [0x536644,0x67794d,0x788858].map(color=>new THREE.MeshStandardMaterial({color,roughness:.93}));
  for (const [u,v,w,d] of spec.planting_edges_uv_m) {
    box('Bove garden · gravel planting bed',mulch,[u,.044,v],[w,.088,d]);
  }
  const ivyGrowth = leaves.map(() => []);
  for (let i=0;i<56;i++) {
    const v = (i < 26 ? -7.7 : -2.8) + Math.sin(i*2.31)*.47;
    const y = .14 + 2.64 * ((i*17 % 31) / 31);
    ivyGrowth[i%ivyGrowth.length].push(new THREE.IcosahedronGeometry(1,0)
      .scale(.13,.14,.23).rotateX(i*1.2).translate(right-.46,y,v));
  }
  for (const [i, pieces] of ivyGrowth.entries()) {
    const ivy = new THREE.Mesh(mergeBuildingSolids(pieces),leaves[i]);
    ivy.name = 'Bove garden · ivy along the relief wall';
    ivy.castShadow = ivy.receiveShadow = true;
    root.add(ivy);
  }
  for (const [u,v,height,spread] of spec.tree_estimates_uv_m) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.08,.142,height*.77,8),trunks);
    trunk.position.set(u,height*.385,v);
    trunk.castShadow = true;
    root.add(trunk);
    for (let i=0;i<7;i++) {
      const angle = i*2.4;
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),leaves[i%leaves.length]);
      crown.scale.set(spread*.61,spread*.53,spread*.60);
      crown.position.set(u + Math.cos(angle)*spread*.63,height*.76 + Math.sin(angle*1.4)*spread*.45,
        v + Math.sin(angle)*spread*.62);
      crown.castShadow = true;
      root.add(crown);
    }
  }
  return root;
}
