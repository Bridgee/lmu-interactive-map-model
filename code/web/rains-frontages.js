import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { tintRing } from './campus-fields.js?v=rains-crossing-surfaces';
import { signLettering } from './campus-sign-lettering.js';
import { addTrees } from './landscape.js?v=chapel-garden-seats';

const cube = new THREE.BoxGeometry();
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
const finish = (color, roughness = .88) => new THREE.MeshStandardMaterial({ color, roughness });
const sandy = finish(0xded1b8);
const cream = finish(0xe6e0d1);
const salmon = finish(0xbf997f);
const darkerSalmon = finish(0xb88e75);
const teal = finish(0x536f66, .71);
const bronze = finish(0x706353, .64);
const handrail = finish(0x849b95, .60);
const glazing = finish(0x40505c, .34);
glazing.userData.windowLight = true;
const paving = groundMaterial('concrete', 0xc7bcaa);
const concrete = groundMaterial('concrete', 0xd6ccba);
const scoring = finish(0xafa190);
const wallFinish = groundMaterial('concrete', 0xb78979);
const lampLens = new THREE.MeshStandardMaterial({ color: 0xe4dcd0, emissive: 0xffe3b0, emissiveIntensity: 0 });
lampLens.userData.nightGlow = true;

function box(parent, name, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function piece(parent, name, positions, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function front(group, outline, index, orientation, name) {
  const [a, b] = [outline[index - 1], outline[index]];
  const dx = b[0] - a[0], dz = b[1] - a[1], span = Math.hypot(dx, dz);
  const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
  const parent = new THREE.Group();
  parent.name = name;
  parent.position.set(x, 0, z);
  parent.rotation.y = -Math.atan2(dz, dx) + (orientation > 0 ? Math.PI : 0);
  group.add(parent);
  return { parent, span, x, z };
}

function windowBay(group, name, center, y, width, height, columns, inset = .10) {
  box(group, name + ' · bronze frame', bronze, center, y, inset, width + .095, height + .10, .125);
  box(group, name + ' · glass', glazing, center, y, inset + .071, width, height, .039);
  for (let i = 1; i < columns; i++) {
    const x = center + width * (i / columns - .5);
    box(group, name + ' · narrow mullion', bronze, x, y, inset + .099, .034, height, .042);
  }
}

function pergola(group, span, y, title) {
  const half = span / 2;
  box(group, title + ' · green outer beam', teal, 0, y, 1.18, span, .16, .17);
  box(group, title + ' · wall ledger', teal, 0, y, .19, span, .14, .14);
  for (let x = -half + .16; x < half; x += .60) {
    box(group, title + ' · projecting rafter', teal, x, y + .10, .74, .126, .146, 1.59);
  }
  const posts = Math.max(2, Math.ceil(span / 5));
  for (let i = 0; i <= posts; i++) {
    const x = (span - .22) * (i / posts - .5);
    box(group, title + ' · terrace post', teal, x, y - 1.41, 1.18, .17, 2.68, .173);
  }
}

export function buildRainsFacades(group, outline, orientation, terrain, base, detail) {
  const handled = new Set();
  const elevation = (metres) => metres - terrain.referenceElevation - base;
  for (const { edge, tier_elevation_m: tier, bays, rows, has_pergola: terrace } of detail.wings) {
    handled.add(edge);
    const { parent, span, x, z } = front(group, outline, edge, orientation, 'Rains Hall · stepped stucco wing');
    const grade = terrain.heightAt(x, z) - base + .07;
    const eave = elevation(tier);
    const peachHeight = Math.min(5.25, eave - grade - 2.1);
    const bay = span / bays;
    box(parent, 'Rains wing · salmon lower stucco', darkerSalmon, 0, grade + peachHeight / 2, .025, span, peachHeight, .15);
    box(parent, 'Rains wing · pale upper stucco', cream, 0, (grade + peachHeight + eave) / 2, .031,
      span, eave - grade - peachHeight, .14);
    box(parent, 'Rains wing · green roof edge and gutter', teal, 0, eave - .066, .29, span + .20, .106, .65);
    box(parent, 'Rains wing · cream eave soffit', cream, 0, eave - .184, .28, span + .14, .14, .64);
    for (let i = 0; i < bays; i++) {
      const x = bay * (i + .5) - span / 2;
      const width = Math.min(2.15, bay * .58);
      box(parent, 'Rains wing · projecting salmon bay', salmon, x, grade + peachHeight / 2,
        .15, bay * .69, peachHeight, .37);
      box(parent, 'Rains wing · bay cap', sandy, x, grade + peachHeight + .04, .19, bay * .72, .095, .42);
      const bottom = grade + 1.54;
      windowBay(parent, 'Rains wing · ground-level glazing', x, bottom,
        width * 1.04, 1.44, 3, .37);
      if (peachHeight > 3.85) windowBay(parent, 'Rains wing · upper salmon-bay window', x,
        Math.min(grade + 4.11, grade + peachHeight - .75), width, 1.36, 3, .37);
      if (rows === 4) {
        windowBay(parent, 'Rains wing · pale-wall middle window', x + bay * .063,
          eave - 4.23, width * .66, 1.19, 2, .14);
      }
      windowBay(parent, 'Rains wing · eave-level window', x, eave - 1.17, width * 1.17, 1.26, 3, .17);
      box(parent, 'Rains wing · top window ledge', cream, x, eave - 1.85, .24, width * 1.29, .074, .29);
    }
    if (terrace) pergola(parent, span - .36, grade + 2.76, 'Rains wing · green sun-shade');
  }

  for (const { first_edge: first, last_edge: last, roof_elevation_m: roof, kind } of detail.curves) {
    const roundLobby = kind === 'courtyard';
    const pavilion = kind === 'road-pavilion';
    const eave = elevation(roof);
    const y = elevation(roundLobby ? detail.entry.sill_elevation_m : pavilion ? 46.88 : 46.64);
    for (let edge = first; edge <= last; edge++) {
      handled.add(edge);
      const { parent, span } = front(group, outline, edge, orientation, 'Rains Hall · curved glazing bay');
      const wall = roundLobby ? salmon : pavilion ? darkerSalmon : cream;
      const panelTop = roundLobby ? y + 5.86 : eave - .02;
      box(parent, 'Rains curved bay · stucco skin', wall, 0, (y + panelTop) / 2, .021,
        span + .014, panelTop - y, .10);
      const heights = roundLobby ? [y + 1.33, y + 4.38] : pavilion ? [y + 3.17] : [y + 1.89, y + 4.62, y + 7.37, y + 10.11];
      for (const height of heights) {
        windowBay(parent, 'Rains curved bay · segmented glazing', 0, height, span - .075,
          pavilion ? 1.88 : 1.64, 1, .096);
      }
      if (pavilion) {
        for (let bar = 0; bar < 6; bar++) {
          box(parent, 'Rains pavilion · horizontal terrace guard', handrail, 0, y + .68 + bar * .115,
            .24, span + .032, .038, .081);
        }
        box(parent, 'Rains pavilion · green canopy cap', teal, 0, eave - .088, .15, span + .06, .15, .415);
      }
      if (roundLobby && edge >= 68 && edge <= 71) {
        box(parent, 'Rains courtyard · glazed entrance leaf', glazing, 0, y + 1.14, .182,
          span - .08, 2.25, .075);
        box(parent, 'Rains courtyard · leaf top rail', bronze, 0, y + 2.24, .221, span - .06, .057, .068);
        box(parent, 'Rains courtyard · push bar', handrail, 0, y + 1.04, .235, span - .16, .049, .051);
        if (edge === 69 || edge === 70) {
          box(parent, 'Rains courtyard · entry pull', bronze, span * .31, y + 1.22, .269, .043, .26, .049);
        }
      }
    }
    if (roundLobby && typeof document !== 'undefined') {
      const sign = signLettering('Rains Hall', 2.46, .28, { serif: true, color: '#54473c' });
      sign.name = 'Rains courtyard · Rains Hall lettering';
      sign.position.set(-503.84, y + 2.93, -18.24);
      sign.rotation.y = Math.PI;
      group.add(sign);
    }
  }
  return handled;
}

export function addRainsEntrance(data, spec) {
  if (!spec || !data.route_endpoints?.walk ||
      data.route_endpoints.walk.some(({ id }) => id === spec.endpoint.id)) return;
  const path = data.highways.find(({ id }) => id === spec.anchor_way);
  if (!path?.osm_node_ids.includes(spec.nodes[0])) return;
  data.highways.push({
    id: spec.id, highway: 'footway', name: 'Rains Hall exterior approach',
    surface: 'concrete', pedestrian_candidate: true, vehicle_candidate: false,
    authored_pavement: true, width: String(spec.width_m), osm_node_ids: spec.nodes,
    centerline_xz_m: spec.points_xz_m,
  });
  data.route_endpoints.walk.push(spec.endpoint);
}

function lamp(group, x, z, terrain, height, banner) {
  const y = terrain.heightAt(x, z);
  const stem = new THREE.Mesh(cylinder, handrail);
  stem.name = 'Rains · slender campus light pole';
  stem.position.set(x, y + height / 2, z);
  stem.scale.set(.055, height, .055);
  stem.castShadow = true;
  group.add(stem);
  box(group, 'Rains · path light housing', handrail, x + .15, y + height, z, .48, .123, .28);
  box(group, 'Rains · path light diffuser', lampLens, x + .15, y + height - .071, z, .37, .037, .21);
  if (!banner || typeof document === 'undefined') return;
  const arm = box(group, 'Rains · banner mounting arm', handrail, x + .30, y + height - .39, z, .68, .037, .045);
  arm.rotation.y = -.3;
  const cloth = finish(banner === 'blue' ? 0x2c6e94 : 0x824954);
  const flag = box(group, 'Rains · LMU campus lamp banner', cloth,
    x + .32, y + height - .86, z, .60, .88, .021);
  flag.rotation.y = -.3;
  for (const side of [-1, 1]) {
    const legend = signLettering(['LMU', 'LOYOLA', 'MARYMOUNT'], .56, .39,
      { color: '#f4ede3', crest: true });
    legend.position.set(0, .13, side * .514);
    legend.scale.set(1 / .60, 1 / .88, 1 / .021);
    legend.rotation.y = side === 1 ? 0 : Math.PI;
    flag.add(legend);
  }
}

export function buildRainsCourt(terrain, spec) {
  const group = new THREE.Group();
  group.name = 'Rains Hall · palm court and entry apron';
  const pavement = [], joints = [];
  for (const [i, b] of spec.approach.points_xz_m.slice(1).entries()) {
    const a = spec.approach.points_xz_m[i];
    drapedStrip(pavement, a, b, spec.approach.width_m, terrain, .205);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let metres = 1.5; metres < length; metres += 1.96) {
      const point = (t) => a.map((value, axis) => THREE.MathUtils.lerp(value, b[axis], t / length));
      drapedStrip(joints, point(metres), point(metres + .017), spec.approach.width_m - .038, terrain, .213);
    }
  }
  const path = piece(group, 'Rains courtyard · jointed entry pavement', pavement, paving);
  path.userData.walkSurface = true;
  piece(group, 'Rains courtyard · transverse slab joints', joints, scoring);
  const landing = tintRing(spec.landing_ring_xz_m, [], terrain, .208, concrete, 'Rains courtyard · rounded entry apron');
  landing.userData.walkSurface = true;
  landing.receiveShadow = true;
  group.add(landing);
  const grass = groundMaterial('grass', 0x849750);
  const trees = spec.palms.map(([x, z, height]) => ({
    xz_m: [x, z], form: 'palm', height_m: height, radius_m: 1.48, ground_m: terrain.heightAt(x, z) + .073,
    bark_color: 0x9b9586, trunk_scale: 1.1,
  }));
  for (const ring of spec.lawns) {
    const patch = tintRing(ring, [], terrain, .075, grass, 'Rains courtyard · turf under palms');
    setGroundUV(patch.geometry);
    group.add(patch);
  }
  addTrees(group, trees, finish(0x687742));
  for (const [x, z] of spec.lamp_positions_xz_m) lamp(group, x, z, terrain, 3.9);
  return group;
}

function roadFrame(spec) {
  const knots = spec.sidewalk_xzy_m;
  const [a, b] = [knots[0], knots.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
  const steps = knots.map(([x, z]) => (x - a[0]) * dx + (z - a[1]) * dz);
  const point = (dist, across = 0) => [a[0] + dx * dist + dz * across, a[1] + dz * dist - dx * across];
  const local = (x, z) => [(x - a[0]) * dx + (z - a[1]) * dz, (x - a[0]) * dz - (z - a[1]) * dx];
  const level = (dist) => {
    const next = steps.findIndex((step) => step >= dist);
    const index = next < 0 ? steps.length - 1 : Math.max(1, next);
    const t = THREE.MathUtils.clamp((dist - steps[index - 1]) / (steps[index] - steps[index - 1]), 0, 1);
    return THREE.MathUtils.lerp(knots[index - 1][2], knots[index][2], t);
  };
  const wallRise = (dist) => spec.wall_rise_m * THREE.MathUtils.smoothstep(dist, -.3, 2.4);
  return { length, point, local, level, wallRise };
}

export function gradeRainsRoadside(spec, datum) {
  if (!spec) return null;
  const { length, local, level, wallRise } = roadFrame(spec);
  return (x, z, existing) => {
    const [d, lateral] = local(x, z);
    if (d < 0 || d > length + 5.0 || lateral < -2.25 || lateral > 4.2) return existing;
    const street = level(d) - datum + Math.max(0, d - length) * .021;
    // Keep the interpolated DEM down beneath the sidewalk and wall. The upper
    // bank mesh begins at the exact coping line instead of a diagonal grid cell.
    const bank = THREE.MathUtils.smoothstep(lateral, spec.wall_offset_m + 1.85, 4.15) *
      (wallRise(d) + .57) * (1 - THREE.MathUtils.smoothstep(d, length, length + 2.2));
    const ends = Math.min(1, d / 2.0) * (1 - THREE.MathUtils.smoothstep(d, length + 2.2, length + 5.0));
    const sides = Math.min(THREE.MathUtils.smoothstep(lateral, -2.25, -1.16),
      1 - THREE.MathUtils.smoothstep(lateral, 2.85, 4.2));
    return THREE.MathUtils.lerp(existing, street + bank, ends * sides);
  };
}

export function buildRainsRoadside(terrain, spec) {
  const group = new THREE.Group();
  group.name = 'Rains Hall · Leavey Road sidewalk, retaining wall and planted slope';
  const road = roadFrame(spec);
  const edge = spec.wall_offset_m;
  const worldY = (distance) => road.level(distance) - terrain.referenceElevation;
  const bankHeight = (distance, offset) => {
    const [x, z] = road.point(distance, offset);
    const base = terrain.heightAt(x, z);
    if (offset >= edge + 3.45) return base + .042;
    const top = worldY(distance) + road.wallRise(distance) + .207;
    const outer = terrain.heightAt(...road.point(distance, edge + 3.45)) + .042;
    return Math.max(base + .03, THREE.MathUtils.lerp(top, outer,
      THREE.MathUtils.clamp((offset - edge - .19) / 3.26, 0, 1)));
  };
  const position = (distance, offset, y) => {
    const [x, z] = road.point(distance, offset);
    return [x, y, z];
  };
  const side = [], curb = [], panels = [], cap = [], wallUV = [], joints = [], wallJoints = [];
  const sections = Math.ceil(road.length / 2.65);
  for (let i = 0; i < sections; i++) {
    const a = i / sections * road.length, b = (i + 1) / sections * road.length;
    const y = worldY(a), endY = worldY(b);
    const foot = edge - spec.sidewalk_width_m;
    side.push(...position(a, foot, y + .159), ...position(b, foot, endY + .159),
      ...position(a, edge + .027, y + .199), ...position(b, foot, endY + .159),
      ...position(b, edge + .027, endY + .199), ...position(a, edge + .027, y + .199));
    curb.push(...position(a, foot, y + .038), ...position(a, foot, y + .159), ...position(b, foot, endY + .038),
      ...position(b, foot, endY + .038), ...position(a, foot, y + .159), ...position(b, foot, endY + .159));
    const ar = y + road.wallRise(a) + .26, br = endY + road.wallRise(b) + .26;
    const p0 = position(a, edge, y + .10), p1 = position(a, edge, ar);
    const q0 = position(b, edge, endY + .10), q1 = position(b, edge, br);
    panels.push(...p0, ...p1, ...q0, ...q0, ...p1, ...q1);
    wallUV.push(a, .1, a, ar - y, b, .1, b, .1, a, ar - y, b, br - endY);
    cap.push(...position(a, edge, ar), ...position(b, edge, br), ...position(a, edge + .28, ar),
      ...position(b, edge, br), ...position(b, edge + .28, br), ...position(a, edge + .28, ar));
    if (i > 0) {
      const left = position(a, foot, y + .164), right = position(a, edge, y + .204);
      const next = position(a + .02, foot, worldY(a + .02) + .164);
      const nextRight = position(a + .02, edge, worldY(a + .02) + .204);
      joints.push(...left, ...right, ...next, ...next, ...right, ...nextRight);
      const jointLow = position(a, edge - .006, y + .203), jointHigh = position(a, edge - .006, ar);
      const nextLow = position(a + .015, edge - .006, y + .203);
      const nextHigh = position(a + .015, edge - .006, ar);
      wallJoints.push(...jointLow, ...jointHigh, ...nextLow, ...nextLow, ...jointHigh, ...nextHigh);
    }
  }
  const east = road.length, eastFloor = worldY(east);
  const nearEnd = edge + .26, farEnd = edge + 2.75;
  const turnTop = eastFloor + road.wallRise(east) + .26;
  const returnFace = [
    ...position(east, edge, eastFloor + .10), ...position(east, edge, turnTop),
    ...position(east, farEnd, eastFloor + .56), ...position(east, farEnd, eastFloor + .56),
    ...position(east, edge, turnTop), ...position(east, farEnd, turnTop - .24),
  ];
  const turningWall = piece(group,'Rains roadside · northeast wall return',returnFace,wallFinish);
  turningWall.userData.walkBlocker = true;
  turningWall.castShadow = true;
  cap.push(...position(east, nearEnd, turnTop), ...position(east, farEnd, turnTop - .24),
    ...position(east - .27, farEnd, turnTop - .24), ...position(east - .27, farEnd, turnTop - .24),
    ...position(east - .27, nearEnd, turnTop), ...position(east, nearEnd, turnTop));
  const walk = piece(group, 'Leavey Road · Rains jointed sidewalk', side, concrete);
  walk.userData.walkSurface = true;
  piece(group, 'Leavey Road · Rains raised curb', curb, paving);
  piece(group, 'Leavey Road · Rains sidewalk seams', joints, scoring);
  const screen = piece(group, 'Rains roadside · salmon concrete retaining wall', panels, wallFinish);
  screen.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(wallUV, 2));
  screen.userData.walkBlocker = true;
  screen.castShadow = true;
  piece(group, 'Rains roadside · retaining wall form joints', wallJoints, wallFinish);
  piece(group, 'Rains roadside · fine concrete coping', cap, wallFinish);

  const bank = [], bankSkin = [], grassColors = [];
  const planted = groundMaterial('soil', 0xa69873);
  const dryGround = groundMaterial('grass', 0x8c9154);
  const bankPoint = (d, offset) => position(d, offset, bankHeight(d, offset));
  for (let i = 0; i < sections; i++) {
    const a = i / sections * road.length, b = (i + 1) / sections * road.length;
    for (let j = 0; j < 6; j++) {
      const close = edge + .18 + 3.27 * j / 6, far = edge + .18 + 3.27 * (j + 1) / 6;
      const p = bankPoint(a, close), q = bankPoint(b, close);
      const c = bankPoint(a, far), d = bankPoint(b, far);
      bankSkin.push(...p, ...q, ...c, ...q, ...d, ...c);
    }
  }
  const earth = piece(group, 'Rains roadside · bank behind the retaining wall', bankSkin, planted);
  earth.userData.walkSurface = true;
  for (let d = 2.0; d < road.length - 1; d += 5.2) {
    const end = Math.min(road.length - .55, d + 5.2);
    const ring = [road.point(d, edge + 3.45), road.point(end, edge + 3.45),
      road.point(end, edge + 6.15 + Math.cos(d) * .7), road.point(d, edge + 6.18)];
    const patch = tintRing(ring, [], terrain, .044, d % 3 < 1.1 ? dryGround : planted, 'Rains roadside · planted bank');
    setGroundUV(patch.geometry);
    group.add(patch);
  }
  const grassColor = new THREE.Color();
  for (let i = 0; i < 206; i++) {
    const d = 3 + (i * 3.71) % (road.length - 7);
    const lateral = edge + .51 + (i * 7.53) % 5.3;
    const [x, z] = road.point(d, lateral);
    const y = bankHeight(d, lateral);
    const tall = .38 + (i % 7) * .068;
    const radius = .28 + (i % 5) * .067;
    for (let leaf = 0; leaf < 16; leaf++) {
      const angle = i * .81 + leaf * 2.397;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const bend = .28 + (leaf % 5) * .075;
      const base = [x + dx * .12, y + .032, z + dz * .12];
      const left = [x + dx * radius * bend - dz * .032, y + tall * .67, z + dz * radius * bend + dx * .032];
      const right = [x + dx * radius * bend + dz * .032, y + tall * .67, z + dz * radius * bend - dx * .032];
      const tip = [x + dx * radius, y + tall * (.87 + (leaf % 4) * .065), z + dz * radius];
      bank.push(...base, ...left, ...right, ...left, ...tip, ...right);
      grassColor.setHex([0x69764d, 0x889463, 0x7c8758, 0x989471][(i + leaf) % 4]);
      for (let v = 0; v < 6; v++) grassColors.push(grassColor.r, grassColor.g, grassColor.b);
    }
  }
  const grass = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .97 });
  const bunches = piece(group, 'Rains roadside · drought-tolerant bunch grasses', bank, grass);
  bunches.geometry.setAttribute('color', new THREE.Float32BufferAttribute(grassColors, 3));
  const agave = [];
  for (const [dist, across, size] of spec.succulents) {
    const [x, z] = road.point(dist, across);
    const y = bankHeight(dist, across);
    for (let i = 0; i < 11; i++) {
      const theta = i * 2.399 + size * .85;
      const dx = Math.cos(theta) * size, dz = Math.sin(theta) * size;
      const length = .58 + (i % 5) * .07;
      const mid = i % 3 * .052 + .19;
      agave.push(x, y + .03, z, x + dx * .34 + dz * .092, y + size * mid, z + dz * .34 - dx * .092,
        x + dx * length, y + size * (.29 + (i % 4) * .19), z + dz * length,
        x, y + .03, z, x + dx * length, y + size * (.29 + (i % 4) * .19), z + dz * length,
        x + dx * .34 - dz * .092, y + size * mid, z + dz * .34 + dx * .092);
    }
  }
  const leaf = new THREE.MeshStandardMaterial({ color: 0x687e70, side: THREE.DoubleSide, roughness: .79 });
  piece(group, 'Rains roadside · blue-green agave rosettes', agave, leaf);
  const trees = spec.trees.map(([dist, across, height, radius, form, lean]) => {
    const [x, z] = road.point(dist, across);
    return { xz_m: [x, z], form, height_m: height, radius_m: radius,
      ground_m: bankHeight(dist, across), trunk_lean_degrees: lean ?? [0, 0] };
  });
  addTrees(group, trees, finish(0x617351, .94));
  for (const [distance, offset, height, banner] of spec.lamps) {
    const [x, z] = road.point(distance, offset);
    lamp(group, x, z, terrain, height, banner);
  }
  return group;
}
