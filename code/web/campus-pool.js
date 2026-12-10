import * as THREE from './vendor/three/three.module.min.js';
import { addOutdoorBleachers, tintRing } from './campus-fields.js?v=burns-aquatics';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js';
import { signLettering } from './campus-sign-lettering.js';
import { campusRoadScope } from './campus-road-scope.js';

const paint = (color, roughness = .86) => new THREE.MeshStandardMaterial({
  color, roughness, side: THREE.DoubleSide,
});
const water = paint(0x68c4d3, .37);
const tile = paint(0x427f9c, .49);
const coping = paint(0xe6dfcc);
const rail = paint(0xd6ddda, .53);
const red = paint(0x95384b);
const white = paint(0xf1eadb);
const blue = paint(0x254c78);
const aluminium = paint(0xc7cbc9, .62);
const support = paint(0x818a8b, .73);
const channel = paint(0xd7dbd4);
const joint = paint(0xaaa9a1);
const box = new THREE.BoxGeometry();

// The submerged lane tile and soft water caustics share one mipmapped
// surface, keeping the lane marks legible without overlapping water meshes.
function basinMaterial(spec) {
  if (typeof document === 'undefined') return water;
  const canvas = document.createElement('canvas');
  const [width, height] = [1024, 640];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#69bacb');
  gradient.addColorStop(.37, '#4eb1c7');
  gradient.addColorStop(.73, '#57bed0');
  gradient.addColorStop(1, '#70bacb');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const [u0, v0, u1, v1] = spec.swim_basin_uv_m;
  const [left, top] = spec.surface_origin_uv_m;
  const u = (metres) => (metres - left) / spec.surface_dimensions_m[0] * width;
  const v = (metres) => (metres - top) / spec.surface_dimensions_m[1] * height;
  ctx.strokeStyle = 'rgba(29,79,118,.74)';
  ctx.lineWidth = u(.26) - u(0);
  for (let lane = 0; lane < spec.model_lanes; lane++) {
    const z = v(THREE.MathUtils.lerp(v0, v1, (lane + .5) / spec.model_lanes));
    ctx.beginPath();
    ctx.moveTo(u(u0 + 1.9), z);
    ctx.lineTo(u(u1 - 1.9), z);
    ctx.moveTo(u(u0 + 1.9), z - 10);
    ctx.lineTo(u(u0 + 1.9), z + 10);
    ctx.moveTo(u(u1 - 1.9), z - 10);
    ctx.lineTo(u(u1 - 1.9), z + 10);
    ctx.stroke();
  }
  for (let y = 0; y < height + 19; y += 10) {
    ctx.beginPath();
    for (let x = -10; x < width + 12; x += 8) {
      const shift = 3.8 * Math.sin(x * .055 + y * .13) + 2.2 * Math.cos(x * .139 - y * .251) + 1.9 * Math.sin(x * .19 + y * .095);
      ctx.lineTo(x, y + shift);
    }
    ctx.strokeStyle = 'rgba(199,244,244,.19)';
    ctx.lineWidth = 1.21;
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: .42, metalness: .07, side: THREE.DoubleSide });
}

function poolFrame(spec) {
  const [a,b] = spec.swim_axis_xz_m;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
  return {
    point: (u, v) => [a[0] + dx * u - dz * v, a[1] + dz * u + dx * v],
    uv: (x, z) => [(x - a[0]) * dx + (z - a[1]) * dz, (a[0] - x) * dz + (z - a[1]) * dx],
  };
}

function stripWall(group, ring, bottom, top, material, name) {
  const faces = [];
  for (let i = 1; i < ring.length; i++) {
    const [x, z] = ring[i - 1];
    const [u, v] = ring[i];
    faces.push(x, bottom, z, u, bottom, v, x, top, z, u, bottom, v, u, top, v, x, top, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function distanceToRing(x, z, ring) {
  let nearest = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1];
    const [c, d] = ring[i];
    const dx = c - a;
    const dz = d - b;
    const t = THREE.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - a - dx * t, z - b - dz * t));
  }
  return nearest;
}

function segmentPose(a, b, width, depth) {
  const pose = new THREE.Object3D();
  const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  pose.position.set(...a).addScaledVector(v, .5);
  pose.scale.set(v.length(), width, depth);
  pose.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), v.normalize());
  pose.updateMatrix();
  return pose.matrix;
}

function installFence(group, fence, terrain) {
  const segments = [];
  for (let i = 1; i < fence.line_xz_m.length; i++) {
    const [x0, z0] = fence.line_xz_m[i - 1];
    const [x1, z1] = fence.line_xz_m[i];
    const point = (t, offset) => {
      const x = THREE.MathUtils.lerp(x0, x1, t);
      const z = THREE.MathUtils.lerp(z0, z1, t);
      return [x, terrain.heightAt(x, z) + offset, z];
    };
    for (const y of [.17, fence.height_m - .09]) segments.push(segmentPose(point(0, y), point(1, y), .047, .06));
    const blocker = new THREE.Mesh(box, rail);
    blocker.name = 'Burns pool · picket fence collision';
    blocker.visible = false;
    blocker.userData.walkBlocker = true;
    const offset = fence.height_m / 2;
    segmentPose(point(0, offset), point(1, offset), fence.height_m, .068)
      .decompose(blocker.position, blocker.quaternion, blocker.scale);
    group.add(blocker);
    const panels = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2.32);
    for (let j = 0; j <= panels * 15; j++) {
      if (i > 1 && j === 0) continue;
      const post = j % 15 === 0;
      const t = j / (panels * 15);
      const side = post ? .068 : .024;
      segments.push(segmentPose(point(t, post ? .025 : .16), point(t, fence.height_m), side, side));
    }
  }
  const mesh = new THREE.InstancedMesh(box, rail, segments.length);
  mesh.name = 'Burns pool · street-side pale picket enclosure';
  segments.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  group.add(mesh);
}

function installLaneRopes(group, bounds, count, level, point = (x, z) => [x,z]) {
  const [west, north, east, south] = bounds;
  const colours = new Map([[red, []], [white, []], [blue, []]]);
  const length = east - west;
  const groups = 40;
  for (let lane = 1; lane < count; lane++) {
    const z = THREE.MathUtils.lerp(north, south, lane / count);
    for (let i = 0; i < groups; i++) {
      const x0 = west + length * i / groups;
      const x1 = west + length * (i + 1) / groups;
      const ends = i < 4 || i >= groups - 4;
      const material = ends ? red : Math.floor(i / 2) % 2 === 0 ? blue : white;
      const [a, b] = [point(x0,z), point(x1,z)];
      colours.get(material).push(segmentPose([a[0], level + .034, a[1]], [b[0], level + .034, b[1]], .070, .095));
    }
  }
  const float = new THREE.CylinderGeometry(.5, .5, 1, 9).rotateZ(Math.PI / 2);
  for (const [material, matrices] of colours) {
    const mesh = new THREE.InstancedMesh(float, material, matrices.length);
    mesh.name = 'Burns pool · segmented lane floats';
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function lineSurface(group, name, material, positions) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function bar(group, name, material, a, b, width, depth) {
  const mesh = new THREE.Mesh(box, material);
  mesh.name = name;
  mesh.applyMatrix4(segmentPose(a, b, width, depth));
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function poolDeckDetails(group, spec, ring, deckGrade, rim) {
  const drainRing = spec.coping_ring_xz_m.map((b, i) => b.map((v, k) => THREE.MathUtils.lerp(ring[i][k], v, .71)));
  const grate = [];
  const slotPoses = [];
  const rimGrade = { heightAt: () => rim };
  for (let i = 1; i < drainRing.length; i++) {
    const [a, b] = [drainRing[i - 1], drainRing[i]];
    drapedStrip(grate, a, b, .17, rimGrade, .006);
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.ceil(span / .076);
    const normal = [(b[1] - a[1]) / span, (a[0] - b[0]) / span];
    for (let j = 1; j < n; j++) {
      const x = THREE.MathUtils.lerp(a[0], b[0], j / n);
      const z = THREE.MathUtils.lerp(a[1], b[1], j / n);
      slotPoses.push(segmentPose([x - .063 * normal[0], rim + .009, z - .063 * normal[1]],
        [x + .063 * normal[0], rim + .009, z + .063 * normal[1]], .006, .012));
    }
  }
  lineSurface(group, 'Burns pool · perimeter overflow grating', channel, grate);
  const slots = new THREE.InstancedMesh(box, support, slotPoses.length);
  slots.name = 'Burns pool · fine drainage slots';
  slotPoses.forEach((pose, i) => slots.setMatrixAt(i, pose));
  group.add(slots);

  const joints = [];
  const shell = campusRoadScope({ footprint_xz_m: spec.apron_ring_xz_m, inner_rings_xz_m: [spec.coping_ring_xz_m] });
  for (let x = -75.3; x < -6.8; x += 3.53) {
    for (const [a, b] of shell.segments([x, 90.19], [x, 131.09])) drapedStrip(joints, a, b, .017, deckGrade, .009);
  }
  for (let z = 91.1; z < 131; z += 3.21) {
    for (const [a, b] of shell.segments([-77.0, z], [-6.2, z])) drapedStrip(joints, a, b, .015, deckGrade, .009);
  }
  lineSurface(group, 'Burns pool · deck control joints', joint, joints);
  const drains = [];
  for (const [a, b] of spec.deck_channels_xz_m) drapedStrip(drains, a, b, .071, deckGrade, .010);
  lineSurface(group, 'Burns pool · crimson deck channels', red, drains);

  for (const [x, z, yaw] of spec.rail_sets) {
    const groupRail = new THREE.Group();
    const y = deckGrade.heightAt(x, z);
    groupRail.name = 'Burns aquatics · stainless pool handrail pair';
    groupRail.position.set(x, y, z);
    groupRail.rotation.y = THREE.MathUtils.degToRad(yaw);
    for (const a of [-.24, .24]) {
      const path = new THREE.CatmullRomCurve3([
        [a, -.03, -.37], [a, .72, -.37], [a, .84, -.27], [a, .71, .23], [a, .03, .49], [a, -.44, .51],
      ].map(p => new THREE.Vector3(...p)));
      const handle = new THREE.Mesh(new THREE.TubeGeometry(path, 14, .022, 8, false), aluminium);
      handle.castShadow = true;
      handle.userData.walkBlocker = true;
      groupRail.add(handle);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.071, .077, .022, 12), aluminium);
      base.position.set(a, .008, -.37);
      groupRail.add(base);
    }
    group.add(groupRail);
  }
  const pad = new THREE.BoxGeometry(.5, .084, .47);
  const foot = new THREE.CylinderGeometry(.073, .178, .46, 10);
  for (const [x, z, yaw] of spec.blocks_xz_heading) {
    const y = deckGrade.heightAt(x, z);
    const starting = new THREE.Mesh(pad, blue);
    starting.position.set(x, y + .51, z);
    starting.rotation.set(-.12, THREE.MathUtils.degToRad(yaw), 0, 'YXZ');
    starting.name = 'Burns pool · nonslip starting block top';
    starting.castShadow = true;
    starting.userData.walkBlocker = true;
    const pedestal = new THREE.Mesh(foot, aluminium);
    pedestal.name = 'Burns pool · starting block pedestal';
    pedestal.position.set(x, y + .24, z);
    pedestal.castShadow = true;
    pedestal.userData.walkBlocker = true;
    group.add(starting,pedestal);
  }
}

function poolSpectators(group, spec, deckGrade) {
  for (const stand of spec.bleachers) {
    addOutdoorBleachers(group, deckGrade, stand);
    const [a,b] = stand.front_xz_m;
    const raised = stand.rows * stand.row_rise_m + 1.15;
    const offset = stand.rows * stand.row_depth_m + .39;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [u,v] = [(a[1] - b[1]) / length * offset, (b[0] - a[0]) / length * offset];
    const left = [a[0]+u, deckGrade.heightAt(...a)+raised, a[1]+v];
    const right = [b[0]+u, deckGrade.heightAt(...b)+raised, b[1]+v];
    bar(group,'Burns bleachers · blue LMU backdrop',blue,left,right,1.0,.042);
    if (typeof document !== 'undefined') {
      const title = signLettering(stand.banner,Math.min(length-.6,16.8),.32,{color:'#eeeae4'});
      title.name = 'Burns bleachers · Loyola Marymount lettering';
      title.position.set((left[0]+right[0])/2,(left[1]+right[1])/2,(left[2]+right[2])/2-.028);
      title.rotation.y = Math.PI;
      group.add(title);
    }
  }
}

function poolLights(group, terrain, spec) {
  const lamp = new THREE.MeshStandardMaterial({ color: 0xf0ece0, emissive: 0xfff1c5, emissiveIntensity: 0 });
  lamp.userData.nightGlow = 'evening';
  lamp.userData.glowStrength = 1.12;
  for (const [x,z,height] of spec.light_poles_xz_m) {
    const y = terrain.heightAt(x,z);
    bar(group,'Burns aquatics · sports light pole',support,[x,y,z],[x,y+height,z],.16,.16);
    for(const dx of [-.28,.28]) {
      bar(group,'Burns aquatics · rectangular floodlight',support,
        [x+dx-.21,y+height,z],[x+dx+.21,y+height,z],.25,.25);
      bar(group,'Burns aquatics · evening floodlight lens',lamp,
        [x+dx-.16,y+height,z-.14],[x+dx+.16,y+height,z-.14],.174,.018);
    }
  }
}

export function buildBurnsPool(pool, terrain, spec) {
  const group = new THREE.Group();
  group.name = 'Burns pool · water, coping and enclosure';
  const concrete = groundMaterial('concrete', spec.deck_2026 ? 0xd8d4c7 : 0xcebcaa);
  const lawn = groundMaterial('grass', 0x809055);
  const ring = pool.footprint_xz_m;
  const [west, north, east, south] = spec.lane_bounds_xz_m;
  const poolLevel = spec.water_elevation_m - terrain.referenceElevation;
  const rim = spec.coping_elevation_m - terrain.referenceElevation;
  const level = (height) => ({ heightAt: () => height });

  const detail = spec.deck_2026;
  const frame = detail && poolFrame(detail);
  const surface = tintRing(ring, [], level(poolLevel), 0,
    detail ? basinMaterial({...detail, model_lanes:spec.model_lanes}) : water, 'Burns outdoor swimming pool');
  if (frame) {
    const uv = [];
    const positions = surface.geometry.attributes.position;
    const [left, top] = detail.surface_origin_uv_m;
    for (let i = 0; i < positions.count; i++) {
      const [u, v] = frame.uv(positions.getX(i), positions.getZ(i));
      uv.push((u - left) / detail.surface_dimensions_m[0], 1 - (v - top) / detail.surface_dimensions_m[1]);
    }
    surface.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  group.add(surface);
  stripWall(group, ring, poolLevel - .12, rim, tile, 'Burns pool · waterline tile');
  const cap = tintRing(spec.coping_ring_xz_m, [ring], level(rim), 0, coping, 'Burns pool · pale coping cap');
  cap.userData.walkSurface = true;
  group.add(cap);
  stripWall(group, spec.coping_ring_xz_m, rim - .19, rim, coping, 'Burns pool · coping edge');

  const deckGrade = { heightAt(x, z) {
    const edge = distanceToRing(x, z, spec.coping_ring_xz_m);
    const blend = THREE.MathUtils.smoothstep(edge, 0, spec.deck_blend_m);
    return THREE.MathUtils.lerp(rim - .045, terrain.heightAt(x, z) + .09, blend);
  } };
  const deck = tintRing(spec.apron_ring_xz_m, [spec.coping_ring_xz_m], deckGrade, 0, concrete, 'Burns pool · jointed concrete deck');
  setGroundUV(deck.geometry);
  deck.userData.walkSurface = true;
  group.add(deck);
  for (const area of spec.lawn_rings_xz_m) {
    const grass = tintRing(area, [], terrain, .075, lawn, 'Burns pool · enclosure lawn');
    setGroundUV(grass.geometry);
    group.add(grass);
  }
  installFence(group, spec.fence, terrain);
  installLaneRopes(group, detail?.swim_basin_uv_m ?? [west, north, east, south], spec.model_lanes, poolLevel, frame?.point);
  if (detail) {
    poolDeckDetails(group, {...detail, coping_ring_xz_m:spec.coping_ring_xz_m, apron_ring_xz_m:spec.apron_ring_xz_m}, ring, deckGrade, rim);
    poolSpectators(group, detail, deckGrade);
    poolLights(group, deckGrade, detail);
    installFence(group, detail.east_fence, terrain);
  }
  return group;
}
