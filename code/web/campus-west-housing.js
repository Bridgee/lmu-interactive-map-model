import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids, triangulateElevatedRings } from './building-geometry.js?v=roof-hole-coverage';
import { signLettering } from './campus-sign-lettering.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';
import { addMcCarthyLobby, buildMcCarthyCourt, finishMcCarthyArcade } from './mccarthy-frontage.js?v=mccarthy-entry';
import { buildRainsFacades, buildRainsCourt, buildRainsRoadside } from './rains-frontages.js?v=rains-2025';

const cube = new THREE.BoxGeometry(1, 1, 1);
const standard = (color, roughness = 0.91) => new THREE.MeshStandardMaterial({ color, roughness });
const warmStucco = standard(0xbd9676);
const paleStucco = standard(0xd9c9ae);
const baseStucco = standard(0xc6ac90);
const roofTile = standard(0x967761);
const flatRoof = standard(0xbab7ad);
const concrete = standard(0xbbb4a5);
const glass = standard(0x414853, 0.54);
glass.userData.windowLight = true;
const windowFrame = standard(0x827c71, 0.73);
const steel = standard(0x514d42, 0.76);
const wood = standard(0x9d794c);
const lawn = standard(0x829653);

function block(parent, finish, x, y, z, width, height, depth) {
  const piece = new THREE.Mesh(cube, finish);
  piece.position.set(x, y, z);
  piece.scale.set(width, height, depth);
  piece.castShadow = piece.receiveShadow = true;
  parent.add(piece);
  return piece;
}

function face(positions) {
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.computeVertexNormals();
  return mesh;
}

function entryStructure(feature, entry, terrain, base, detailedArcade) {
  const group = new THREE.Group();
  const [x, z] = entry.xz_m;
  const { width_m: width, height_m: height } = entry;
  const rains = entry.kind === 'rains';
  group.name = `${feature.name} · signed courtyard entry`;
  group.position.set(x, terrain.heightAt(x, z) - base + 0.14, z);
  group.rotation.y = Math.PI - THREE.MathUtils.degToRad(entry.heading_degrees);
  if (rains) {
    block(group, glass, 0, 1.35, -0.1, width * 0.86, 2.65, 0.15);
    for (const offset of [-2.12, -0.71, 0.71, 2.12]) {
      block(group, windowFrame, offset, 1.37, 0, 0.062, 2.76, 0.13);
    }
    block(group, warmStucco, 0, height - 0.6, -0.06, width, 0.76, 0.42);
    block(group, concrete, 0.73, 2.55, 0.17, 2.5, 0.15, 1.35);
  } else {
    // Deep stucco portal with two rectangular bays and the shallower arch at the door.
    for (const side of [-1, 1]) {
      block(group, warmStucco, side * width * 0.455, height / 2, 0, 0.72, height, 0.52);
      block(group, warmStucco, side * width * 0.199, height / 2, 0, 0.62, height, 0.53);
      block(group, warmStucco, side * width * 0.33, height - 0.57, 0, width * 0.27, 1.14, 0.52);
      block(group, steel, side * 1.07, 0.50, 0.75, 0.084, 1.0, 0.084);
    }
    const arch = new THREE.Shape();
    const half = width * 0.22;
    arch.moveTo(-half, height);
    arch.lineTo(-half, height - 1.32);
    arch.quadraticCurveTo(0, height - 0.44, half, height - 1.32);
    arch.lineTo(half, height);
    arch.closePath();
    const lintel = new THREE.Mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.53, bevelEnabled: false }), warmStucco);
    lintel.position.z = -0.265;
    lintel.castShadow = lintel.receiveShadow = true;
    group.add(lintel);
    block(group, glass, 0, 1.48, -1.15, 2.67, 2.68, 0.18);
    for (const offset of [-1.27, 0, 1.27]) block(group, windowFrame, offset, 1.48, -1.025, 0.075, 2.71, 0.07);
  }
  if (detailedArcade) finishMcCarthyArcade(group,width,height);
  if (typeof document !== 'undefined') {
    const name = signLettering(feature.name, rains ? 2.76 : 3.35, 0.32, { serif: true });
    name.position.set(0, height - (rains ? 0.58 : 0.355), rains ? 0.163 : 0.276);
    group.add(name);
  }
  return group;
}

export function buildWestHousingBuilding(feature, layout, terrain, base, foundation, extrudeFootprint, court) {
  const group = new THREE.Group();
  group.name = `${feature.name} · measured roof tiers and courtyard façade`;
  const lift = (elevation) => elevation - terrain.referenceElevation - base;
  const solids = [];
  const roofs = new Map([[roofTile, []], [flatRoof, []]]);
  const cuts = new Map([[glass, []], [windowFrame, []], [warmStucco, []], [concrete, []]]);
  const pose = new THREE.Object3D();
  const outline = feature.footprint_xz_m;
  const orientation = Math.sign(outline.slice(1).reduce((sum, [x, z], i) => sum + outline[i][0] * z - x * outline[i][1], 0));
  const floors = layout.storeys;
  const floorRise = layout.entry.floor_row_m;
  const split = layout.split_x_minus_z_m;
  const eaves = [...new Set(layout.zones.map((zone) => zone.eave_m))].map(lift);
  for (const zone of layout.zones) {
    const eave = lift(zone.eave_m);
    const [shell, ...holes] = zone.outline;
    solids.push(extrudeFootprint(shell, holes, eave + foundation).translate(0, -foundation, 0));
    for (const rings of zone.pitched) {
      roofs.get(roofTile).push(...triangulateElevatedRings(rings.map((ring) => ring.map(([x, y, z]) => [x, lift(y) + 0.014, z]))));
    }
    for (const rings of zone.deck) {
      roofs.get(flatRoof).push(...triangulateElevatedRings(rings.map((ring) => ring.map(([x, z]) => [x, lift(zone.deck_m), z]))));
    }
  }
  for (const [finish, positions] of roofs) {
    const roof = new THREE.Mesh(face(positions), finish);
    roof.castShadow = roof.receiveShadow = true;
    group.add(roof);
  }

  const calibratedFaces = layout.rains_frontages
    ? buildRainsFacades(group, outline, orientation, terrain, base, layout.rains_frontages) : null;
  const mccarthyArc = layout.mccarthy_entrance ? addMcCarthyLobby(group,outline,orientation,terrain,base,court) : null;
  for (let i = 1; i < outline.length; i++) {
    if (calibratedFaces?.has(i) || mccarthyArc?.has(i)) continue;
    const [x, z] = outline[i - 1];
    const [dx, dz] = [outline[i][0] - x, outline[i][1] - z];
    const span = Math.hypot(dx, dz);
    if (span < 2.8) continue;
    const normalX = orientation * dz / span, normalZ = -orientation * dx / span;
    pose.rotation.y = -Math.atan2(dz, dx);
    const count = Math.max(1, Math.round(span / 3.24));
    function add(finish, t, y, w, h, d, outset) {
      pose.position.set(x + dx * t + outset * normalX, y, z + dz * t + outset * normalZ);
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      cuts.get(finish).push(pose.matrix.clone());
    }
    for (let bay = 0; bay < count; bay++) {
      const t = (bay + 0.5) / count;
      const xx = x + dx * t, zz = z + dz * t;
      const roofTier = xx - zz > split ? 1 : 0;
      const eave = eaves[roofTier];
      const ground = terrain.heightAt(xx + normalX * 0.45, zz + normalZ * 0.45) - base;
      const width = span / count;
      const facingEntry = Math.hypot(xx - layout.entry.xz_m[0], zz - layout.entry.xz_m[1]) < 3.75;
      add(warmStucco, t, ground + 0.48, width + 0.02, 1.18, 0.09, 0.035);
      for (let storey = 0; storey < floors; storey++) {
        const y = eave - 1.47 - floorRise * storey;
        if (y - 0.68 < ground + 0.23 || (facingEntry && y < ground + 2.45)) continue;
        const opening = Math.min(width * 0.78, roofTier ? 2.1 : 2.35);
        add(windowFrame, t, y, opening + 0.13, 1.27, 0.09, 0.038);
        add(glass, t, y, opening, 1.14, 0.043, 0.09);
        add(windowFrame, t, y, 0.064, 1.14, 0.065, 0.13);
        add(concrete, t, y - 0.67, opening + 0.14, 0.073, 0.20, 0.078);
      }
    }
  }
  for (const [finish, matrices] of cuts) {
    if (!matrices.length) continue;
    const trim = new THREE.InstancedMesh(cube, finish, matrices.length);
    matrices.forEach((matrix, index) => trim.setMatrixAt(index, matrix));
    trim.castShadow = trim.receiveShadow = true;
    group.add(trim);
  }
  const tower = layout.tower;
  const top = lift(tower.top_elevation_m);
  const [x, z] = tower.xz_m;
  const towerSide = eaves[1] + 0.6;
  block(group, paleStucco, x, (top + towerSide) / 2, z, tower.width_m, top - towerSide, tower.depth_m)
    .rotation.y = THREE.MathUtils.degToRad(tower.heading_degrees);
  const geometry = mergeBuildingSolids(solids);
  if (!calibratedFaces) group.add(entryStructure(feature, layout.entry, terrain, base, Boolean(mccarthyArc)));
  return { geometry, group, top, color: calibratedFaces ? 0xddd1b9 : layout.entry.kind === 'rains' ? 0xd2b69a : 0xd7c1a9 };
}

export function buildWestHousingGround(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Meissner Field · lawn, benches and bike racks';
  const turf = new THREE.Mesh(face(triangulateElevatedRings([layout.meissner_lawn_xz_m.map(([x, z]) =>
    [x, terrain.heightAt(x, z) + 0.075, z])])), lawn);
  turf.receiveShadow = true;
  group.add(turf);
  for (const [x, z, yaw] of layout.benches) {
    const seat = new THREE.Group();
    seat.position.set(x, terrain.heightAt(x, z) + 0.14, z);
    seat.rotation.y = THREE.MathUtils.degToRad(yaw);
    for (const side of [-0.78, 0.78]) block(seat, steel, side, 0.22, 0, 0.055, 0.44, 0.43);
    for (const slat of [-0.15, 0, 0.15]) block(seat, wood, 0, 0.45, slat, 2.0, 0.056, 0.13);
    for (const board of [0.65, 0.80]) block(seat, wood, 0, board, -0.2, 2.0, 0.095, 0.056);
    group.add(seat);
  }
  const loop = new THREE.TorusGeometry(0.36, 0.025, 5, 16, Math.PI);
  for (const [x, z, yaw] of layout.cycle_racks) {
    const rack = new THREE.Group();
    rack.position.set(x, terrain.heightAt(x, z) + 0.14, z);
    rack.rotation.y = THREE.MathUtils.degToRad(yaw);
    for (let i = -2; i <= 2; i++) {
      const hoop = new THREE.Mesh(loop, steel);
      hoop.position.set(0, 0.43, i * 0.68);
      block(rack, steel, -0.36, 0.216, i * 0.68, 0.049, 0.432, 0.049);
      block(rack, steel, 0.36, 0.216, i * 0.68, 0.049, 0.432, 0.049);
      rack.add(hoop);
    }
    group.add(rack);
  }
  if (layout.mccarthy_court) group.add(buildMcCarthyCourt(terrain,layout.mccarthy_court));
  if (layout.rains_court) group.add(buildRainsCourt(terrain, layout.rains_court));
  if (layout.rains_roadside) group.add(buildRainsRoadside(terrain, layout.rains_roadside));
  return group;
}

export function buildWestHousingWalk(paths, terrain, walkHeight, references) {
  const surface = (way, x, z) => walkHeight(way, x, z) + 0.18;
  const [lower, upper] = paths;
  const mapped = { points: [...lower.points, ...upper.points.slice(1)], edges: [...lower.edges, ...upper.edges] };
  const { length, at } = sampleMappedWalk(mapped, surface);
  return {
    points: mapped.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'west-housing', surface),
    stageAt(metres) {
      if (metres < 72) return 'Leavey turn-around · Meissner Field approach';
      if (metres < lower.metres) return 'Meissner Field · Rains and McCarthy courtyard walk';
      return 'Hannon Library · Lawton Plaza approach';
    },
  };
}
