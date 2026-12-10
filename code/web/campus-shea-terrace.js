import * as THREE from './vendor/three/three.module.min.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { addTrees } from './landscape.js?v=street-survey-2';
import { buildGardenGrasses } from './interfaith-garden.js?v=levecke-deck';

const PLACE_ID = 'lmu/place/shea-terrace';
const cube = new THREE.BoxGeometry(1, 1, 1);
const disc = new THREE.CylinderGeometry(1, 1, 1, 18);
const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(1, 0, 0);
const finish = (color, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness });
const granite = finish(0xb5aa98);
const concrete = finish(0xaaa69c);
const rail = finish(0x414746, 0.65);
const hedge = finish(0x4f623d);
const shrubs = finish(0x536b3e);
const steel = new THREE.MeshStandardMaterial({ color: 0x8a9293, roughness: 0.55, metalness: 0.42 });
const glass = new THREE.MeshStandardMaterial({
  color: 0x909c9e, roughness: 0.45, opacity: 0.16, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const water = new THREE.MeshStandardMaterial({ color: 0x4d7777, roughness: 0.29, metalness: 0.08, side: THREE.DoubleSide });
const jets = new THREE.MeshStandardMaterial({
  color: 0xc7e4e9, roughness: 0.27, opacity: 0.55, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const lamp = new THREE.MeshStandardMaterial({ color: 0xdfdbcf, emissive: 0xf6e8b8, emissiveIntensity: 0, roughness: 0.4 });
lamp.userData.nightGlow = true;

export function sheaFrame(footprint) {
  const [[x, z], [eastX, eastZ]] = footprint.slice(1, 3);
  const yaw = -Math.atan2(eastZ - z, eastX - x);
  const along = Math.cos(yaw);
  const across = Math.sin(yaw);
  return {
    x, z, yaw,
    point(u, v) {
      return [x + along * u + across * v, z - across * u + along * v];
    },
    toLocal(east, south) {
      return [along * (east - x) - across * (south - z), across * (east - x) + along * (south - z)];
    },
  };
}

function rectangle([a, b, c, d]) {
  return [[a, b], [c, b], [c, d], [a, d]];
}

function loop(path, ring) {
  ring.forEach(([u, v], i) => i === 0 ? path.moveTo(u, v) : path.lineTo(u, v));
  path.closePath();
  return path;
}

function inside(u, v, ring) {
  let contained = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[j];
    if ((b > v) !== (d > v) && u < a + (v - b) * (c - a) / (d - b)) contained = !contained;
  }
  return contained;
}

function primitive(group, geometry, material, x, y, z, w, h, depth, name) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.scale.set(w, h, depth);
  part.castShadow = part.receiveShadow = true;
  part.name = name;
  group.add(part);
  return part;
}

function box(group, material, x, y, z, w, h, depth, name = '') {
  return primitive(group, cube, material, x, y, z, w, h, depth, name);
}

function beam(group, material, a, b, height, width, name = '') {
  const direction = new THREE.Vector3().subVectors(b, a);
  const center = a.clone().add(b).multiplyScalar(0.5);
  const part = box(group, material, center.x, center.y, center.z, direction.length(), height, width, name);
  part.quaternion.setFromUnitVectors(forward, direction.normalize());
  return part;
}

function panel(group, material, bounds, height, top, name = '') {
  const [a, b, c, d] = bounds;
  return box(group, material, (a + c) / 2, top - height / 2, (b + d) / 2, c - a, height, d - b, name);
}

function slab(group, material, ring, depth, elevation, name) {
  const shape = loop(new THREE.Shape(), ring);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(Math.PI / 2);
  if (material.map) setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = elevation;
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function railing(group, [u, v], [x, z], y, screened) {
  const height = screened ? 1.44 : 1.01;
  const rowLevels = screened ? [0.11, 0.31, 0.51, 0.72, height] : [0.28, 0.62, height];
  for (const row of rowLevels) {
    beam(group, rail, new THREE.Vector3(u, y + row, v), new THREE.Vector3(x, y + row, z), 0.036, 0.049);
  }
  const count = Math.ceil(Math.hypot(x - u, z - v) / (screened ? 1.53 : 2.45));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    box(group, rail, THREE.MathUtils.lerp(u, x, t), y + height / 2,
      THREE.MathUtils.lerp(v, z, t), 0.059, height, 0.062, 'Shea Terrace · guardrail upright');
  }
  if (screened) {
    const face = beam(group, glass, new THREE.Vector3(u, y + 1.07, v), new THREE.Vector3(x, y + 1.07, z),
      0.69, 0.014, 'Shea Terrace · upper wind screen');
    face.castShadow = false;
  }
}

function levelSampler(layout) {
  return (u, v, moving = false) => {
    for (const stair of layout.stairways) {
      const [a, b] = stair.u_m, [start, end] = stair.v_m;
      if (u < a || u > b || v < start || v > end) continue;
      const t = (v - start) / (end - start);
      const treads = t * stair.count;
      const position = Math.floor(treads);
      const progress = moving
        ? (position + THREE.MathUtils.smoothstep(treads - position, 0.06, 0.67)) / stair.count
        : Math.ceil(treads) / stair.count;
      return THREE.MathUtils.lerp(...stair.elevations_m, progress);
    }
    let level;
    for (const zone of layout.surface_zones) {
      if (inside(u, v, zone.ring_uv_m)) level = Math.max(level ?? -Infinity, zone.elevation_m);
    }
    return level ?? layout.base_elevation_m;
  };
}

export function gradeSheaTerrace(footprint, layout, reference) {
  if (!footprint || !layout?.surface_zones) return null;
  const frame = sheaFrame(footprint);
  const level = levelSampler(layout);
  const [west, north, east, south] = layout.model_bounds_uv_m;
  const [minX, minZ] = frame.point(west - 13, north - 19);
  const [maxX, maxZ] = frame.point(east + 13, south + 22);
  return (x, z, ground) => {
    if (x < minX - 45 || x > maxX + 45 || z < minZ - 28 || z > maxZ + 28) return ground;
    const [u, v] = frame.toLocal(x, z);
    if (u < west - 0.7 || u > east + 0.85 || v < north - 0.55 || v > south + 0.65) return ground;
    const pond = layout.pools.find(({ ring_uv_m: ring }) => inside(u, v, ring));
    const height = pond ? pond.water_elevation_m - 0.33 : level(u, v) - 0.12;
    const edge = Math.min(u - west, east - u, v - north, south - v);
    const blend = THREE.MathUtils.smoothstep(edge, -0.55, 0.65);
    const target = Math.min(ground, height - reference);
    return THREE.MathUtils.lerp(ground, target, blend);
  };
}

export function maskSheaTerrace(material, footprint, layout) {
  if (!footprint || !layout?.surface_zones) return;
  const { x, z, yaw } = sheaFrame(footprint);
  const [west, north, east, south] = layout.model_bounds_uv_m;
  const previous = material.onBeforeCompile.bind(material);
  const previousKey = material.customProgramCacheKey();
  const scalar = (value) => value.toFixed(6);
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    shader.vertexShader = 'varying vec2 sheaWorldXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nsheaWorldXZ = position.xz;');
    shader.fragmentShader = 'varying vec2 sheaWorldXZ;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec2 terraceOffset = sheaWorldXZ - vec2(${scalar(x)}, ${scalar(z)});
      float terraceU = dot(terraceOffset, vec2(${scalar(Math.cos(yaw))}, ${scalar(-Math.sin(yaw))}));
      float terraceV = dot(terraceOffset, vec2(${scalar(Math.sin(yaw))}, ${scalar(Math.cos(yaw))}));
      if (terraceU > ${scalar(west + 0.018)} && terraceU < ${scalar(east - 0.018)} &&
          terraceV > ${scalar(north + 0.05)} && terraceV < ${scalar(south - 0.018)}) discard;`);
  };
  material.customProgramCacheKey = () => previousKey + JSON.stringify([x,z,yaw,west,north,east,south]);
}

function pool(group, spec, zRef) {
  const rim = spec.coping_elevation_m - zRef;
  const height = spec.water_elevation_m - zRef;
  const ring = spec.ring_uv_m;
  slab(group, water, ring, 0.08, height, 'Shea Terrace · ' + spec.name);
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length];
    const wall = beam(group, granite, new THREE.Vector3(x, rim / 2 + height / 2 - 0.19, z),
      new THREE.Vector3(u, rim / 2 + height / 2 - 0.19, v), rim - height + 0.38, 0.27,
      'Shea Terrace · stone pool wall');
    wall.scale.x += 0.23;
    const lip = beam(group, granite, new THREE.Vector3(x, rim - 0.04, z), new THREE.Vector3(u, rim - 0.04, v),
      0.08, 0.37, 'Shea Terrace · stone coping');
    lip.scale.x += 0.33;
  }
  for (const [x, z, radius] of spec.grates_uv_m) {
    const drain = primitive(group, disc, rail, x, height + 0.008, z, radius, 0.018, radius,
      'Shea Terrace · floor grate marking');
    drain.castShadow = false;
  }
}

function sculptFountain(group, layout) {
  const y = layout.pools[1].water_elevation_m - layout.base_elevation_m;
  for (const { center: [x, z, h], size: [width, height], yaw, tilt, lean, section } of layout.steel_frames) {
    const angles = new THREE.Euler(THREE.MathUtils.degToRad(lean),
      THREE.MathUtils.degToRad(yaw), THREE.MathUtils.degToRad(tilt), 'YXZ');
    const points = [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]]
      .map(([u,v]) => new THREE.Vector3(u, v, 0).applyEuler(angles).add(new THREE.Vector3(x, y + h, z)));
    for (let i = 0; i < points.length; i++) {
      const edge = beam(group, steel, points[i], points[(i + 1) % points.length], section, section * 1.22,
        'Shea Terrace · hollow steel fountain frame');
      edge.scale.x += section * 0.47;
    }
  }
  const point = ([x,z,h], waterLevel = y) => new THREE.Vector3(x, waterLevel + h, z);
  for (const [from, to, depth, width] of layout.steel_supports) {
    beam(group, steel, point(from), point(to), depth, width, 'Shea Terrace · diagonal steel fountain support');
  }

  const paths = layout.water_streams.map(spec => {
    const basin = layout.pools[spec.pool_index ?? 1];
    const waterLevel = basin.water_elevation_m - layout.base_elevation_m;
    const from = point(spec.nozzle, waterLevel), to = point(spec.target, waterLevel);
    const displacement = to.clone().sub(from);
    const cross = up.clone().cross(displacement).normalize();
    const at = (t, lateral, target) => {
      target.copy(from).addScaledVector(displacement, t).addScaledVector(cross, lateral);
      target.y += 4 * spec.rise * t * (1 - t) + (from.y - to.y) * t * (1 - t) * 0.67;
      return target;
    };
    const verts = [];
    for (let step = 0; step < 16; step++) {
      const a = step / 16, b = (step + 1) / 16;
      const aWidth = spec.width * (0.5 - 0.19 * a);
      const bWidth = spec.width * (0.5 - 0.19 * b);
      const scratch = new THREE.Vector3();
      for (const [t, lateral] of [[a, -aWidth], [a, aWidth], [b, bWidth], [a, -aWidth], [b, bWidth], [b, -bWidth]]) {
        verts.push(...at(t, lateral, scratch).toArray());
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geometry.computeVertexNormals();
    const sheet = new THREE.Mesh(geometry, jets);
    sheet.name = spec.pool_index === 0 ? 'Shea Terrace · reflecting pool outflow' : 'Shea Terrace · curved water sheet';
    group.add(sheet);
    return { at, width: spec.width };
  });
  const count = 128;
  const particles = new THREE.BufferGeometry();
  const coords = new THREE.BufferAttribute(new Float32Array(count * paths.length * 3), 3);
  coords.setUsage(THREE.DynamicDrawUsage);
  particles.setAttribute('position', coords);
  particles.boundingSphere = new THREE.Sphere(new THREE.Vector3(22, y, 17), 20);
  const spray = new THREE.Points(particles, new THREE.PointsMaterial({
    color: 0xe1f1f5, size: 0.047, opacity: 0.69, transparent: true, depthWrite: false,
  }));
  spray.name = 'Shea Terrace · moving fountain spray';
  spray.userData.updateJet = (seconds) => {
    const scratch = new THREE.Vector3();
    paths.forEach(({ at, width }, pathIndex) => {
      for (let i = 0; i < count; i++) {
        const t = (i * 0.618034 + seconds * (0.94 + 0.15 * Math.sin(i))) % 1;
        const lateral = Math.sin(i * 3.23 + pathIndex) * width * (0.25 + 0.36 * t);
        at(t, lateral, scratch);
        scratch.y += Math.sin(i * 0.73) * 0.14 * t;
        coords.setXYZ(pathIndex * count + i, scratch.x, scratch.y, scratch.z);
      }
    });
    coords.needsUpdate = true;
  };
  spray.userData.updateJet(2.29);
  group.add(spray);
}

function lighting(group, lights, reference) {
  const post = new THREE.CylinderGeometry(0.09, 0.105, 1, 4).rotateY(Math.PI / 4);
  for (const [x,z,m] of lights) {
    const y = m - reference;
    primitive(group, cube, rail, x, y + 0.022, z, 0.23, 0.044, 0.23, 'Shea Terrace · square bollard plate');
    primitive(group, post, rail, x, y + 0.24, z, 0.95, 0.46, 0.95, 'Shea Terrace · square light bollard');
    primitive(group, cube, lamp, x, y + 0.565, z, 0.23, 0.17, 0.23, 'Shea Terrace · translucent diffuser');
    primitive(group, cube, rail, x, y + 0.676, z, 0.28, 0.065, 0.28, 'Shea Terrace · bollard top');
  }
}

function terrainPlantings(parent, layout) {
  const y = layout.base_elevation_m;
  const grassEntries = [];
  const leaves = new THREE.IcosahedronGeometry(1, 2);
  const shrubPieces = [], bloomPieces = [];
  const rose = finish(0xa85a53);
  const dirt = groundMaterial('soil', 0x766d56);
  for (const bed of layout.planting_beds) {
    const [a,b,c,d] = bed.bounds_uv_m, elevation = bed.elevation_m - y;
    panel(parent, granite, bed.bounds_uv_m, 0.26, elevation + 0.024, 'Shea Terrace · planter stone edge');
    slab(parent, dirt, rectangle([a+.11,b+.12,c-.11,d-.12]), 0.10, elevation + .031, 'Shea Terrace · planted soil');
    for (let x = a + 0.45; x < c - 0.35; x += 0.86) {
      for (let z = b + 0.44; z < d - 0.35; z += 0.87) {
        const u = x + 0.14 * Math.sin(x*z), v = z + 0.13 * Math.cos(x+z);
        const radius = 0.33 + 0.14 * Math.sin(x*1.92 + z) ** 2;
        if (bed.type === 'grass' || (Math.floor(x+z) % 4 === 1)) {
          grassEntries.push([u, v, radius, .47 + .24 * Math.sin(z * 2.26) ** 2]);
        } else {
          const h = (bed.type === 'rose' ? .54 : .27) + .18 * Math.sin(x*z) ** 2;
          shrubPieces.push([u, elevation + h * .57, v, radius * 1.22, h, radius * 1.18]);
          shrubPieces.push([u + .21, elevation + h * .49, v - .13, radius * .84, h * .72, radius * .83]);
          if (bed.type === 'rose') bloomPieces.push([u, elevation + 1.34 * h, v, radius * .21, h * .20, radius * .21]);
        }
      }
    }
  }
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const [pieces, material, name] of [[shrubPieces, shrubs, 'low planted shrubs'], [bloomPieces, rose, 'rose flowers']]) {
    const mesh = new THREE.InstancedMesh(leaves, material, pieces.length);
    pieces.forEach(([x,y,z,w,h,d], i) => {
      pose.position.set(x,y,z);
      pose.scale.set(w,h,d);
      pose.rotation.y = i * 2.399963;
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, tint.setScalar(0.73 + 0.26 * Math.sin(i * 3.71) ** 2));
    });
    mesh.name = 'Shea Terrace · ' + name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  const root = (u, v) => layout.planting_beds.find(({bounds_uv_m: [a,b,c,d]}) => u >= a && u <= c && v >= b && v <= d);
  parent.add(buildGardenGrasses({ grasses_xzr_m: grassEntries }, {
    heightAt(u,v) { return (root(u,v)?.elevation_m ?? y) - y + 0.035; },
  }, 'Shea Terrace · ornamental grasses'));
  addTrees(parent, layout.trees.map(([u,v,elevation,height,radius]) => ({
    xz_m: [u,v], ground_m: elevation - y, height_m: height, radius_m: radius, form: 'broadleaf',
  })), shrubs);
}

export function buildSheaTerrace(terrain, university, layout) {
  const frame = sheaFrame(university.footprint_xz_m);
  const base = layout.base_elevation_m;
  const group = new THREE.Group();
  const vegetation = new THREE.Group();
  for (const component of [group, vegetation]) {
    component.position.set(frame.x, base - terrain.referenceElevation, frame.z);
    component.rotation.y = frame.yaw;
  }
  group.name = 'Shea Terrace · fountains, stone stairs and retaining terraces';
  vegetation.name = 'Shea Terrace · observed planting';
  const paving = groundMaterial('concrete', 0xb0a89a);
  const lawn = groundMaterial('grass', 0x7d8e55);
  if (paving.map) {
    paving.map = paving.map.clone();
    paving.map.repeat.setScalar(1 / 1.15);
  }

  panel(group, concrete, layout.model_bounds_uv_m, 0.32, -0.60, 'Shea Terrace · underlying terrace foundation');

  for (const zone of layout.surface_zones) {
    slab(group, paving, zone.ring_uv_m, zone.id === 'shea-island' ? 0.68 : 0.40, zone.elevation_m - base, zone.name);
  }
  for (const spec of layout.stairways) {
    const [a,c] = spec.u_m, [lower,upper] = spec.v_m;
    const [start,end] = spec.elevations_m;
    for (let i = 0; i < spec.count; i++) {
      const t = i / spec.count;
      const first = THREE.MathUtils.lerp(lower, upper, t);
      const last = THREE.MathUtils.lerp(lower, upper, (i + 1) / spec.count);
      const elevation = THREE.MathUtils.lerp(start, end, (i + 1) / spec.count) - base;
      slab(group, paving, rectangle([a,first,c,last + 0.004]), elevation - start + base + 0.06,
        elevation, 'Shea Terrace · individual granite stair tread');
    }
  }
  for (const pad of layout.landings) {
    panel(group, granite, pad.bounds_uv_m, 0.4, pad.elevation_m - base, 'Shea Terrace · bollard landing between stairs');
  }
  layout.pools.forEach(spec => pool(group, spec, base));
  sculptFountain(group, layout);

  for (const { bounds_uv_m: bounds, elevation_m: high } of layout.raised_routes) {
    const y = high - base;
    const [a,b,c,d] = bounds;
    panel(group, concrete, bounds, y + 0.36, y, 'Shea Terrace · retaining terrace wall');
    slab(vegetation, lawn, rectangle([a+.29,b+.35,c-.32,d-.30]), 0.05, y + 0.02, 'Shea Terrace · raised lawn');
  }
  for (const { from: [x,z], to: [u,v], ground, top } of layout.retaining_hedges) {
    beam(group, concrete, new THREE.Vector3(x, (ground + top) / 2 - base, z),
      new THREE.Vector3(u, (ground + top) / 2 - base, v), top - ground, 0.28, 'Shea Terrace · retaining wall behind the fountain');
    beam(vegetation, hedge, new THREE.Vector3(x, (ground + top) / 2 - base, z),
      new THREE.Vector3(u, (ground + top) / 2 - base, v), top - ground, 0.40, 'Shea Terrace · ivy over retaining wall');
  }
  for (const { line, elevation_m: height, type } of layout.guardrails) {
    for (let i = 1; i < line.length; i++) railing(group, line[i-1], line[i], height - base, type === 'screen');
  }
  for (const [u,v] of layout.table_centers_uv_m) {
    const island = layout.surface_zones.find(({id}) => id === 'shea-island').elevation_m - base;
    primitive(group, disc, rail, u, island + 0.37, v, .065,.74,.065,'Shea Terrace · café table base');
    primitive(group, disc, rail, u, island + 0.76, v, .37,.047,.37,'Shea Terrace · terrace table');
  }
  lighting(group, layout.bollards_uv_m, base);
  terrainPlantings(vegetation, layout);
  return { group, vegetation };
}

export function sheaPlace(footprint, layout) {
  const frame = sheaFrame(footprint);
  const surface = layout.surface_zones.map(zone => ({ ring: zone.ring_uv_m, elevation: zone.elevation_m }));
  surface.push(...layout.pools.map(pool => ({ ring: pool.ring_uv_m, elevation: pool.water_elevation_m })));
  return {
    id: PLACE_ID, name: 'Shea Terrace', aliases: ['Shea Terrace fountains', 'Fountains on Shea Terrace', 'Roski patio'],
    category: 'outdoors', xz: frame.point(36.0, 17.23), sourceId: 'SH-EVENTS',
    summary: 'An outdoor terrace by University Hall with two inset pools, stepped granite paving and four sculptural water sheets.',
    officialUrl: 'https://cal.lmu.edu/shea_terrace',
    arrival: { walk: 'shea', shot: 'SH-STEPS', label: 'Walk the outdoor terrace' },
    footprints: surface.map(({ring}) => [[...ring, ring[0]].map(p => frame.point(...p))]),
    footprintElevations: surface.map(({elevation}) => elevation), surfaceLift: 0.025,
  };
}

export function buildSheaWalk(terrain, university, layout, references) {
  const frame = sheaFrame(university.footprint_xz_m);
  const level = levelSampler(layout);
  const points = layout.walk_uv_m.map(([u, v]) => frame.point(u, v));
  const edges = points.slice(1).map(([x, z], i) => ({ metres: Math.hypot(x - points[i][0], z - points[i][1]) }));
  const heightAt = (x,z) => level(...frame.toLocal(x,z), true) - terrain.referenceElevation;
  const heightProfile = (_, x, z) => heightAt(x,z);
  const { at, length } = sampleMappedWalk({ points, edges }, heightProfile);
  const shots = buildReferenceShots(references, 'shea', heightProfile);
  for (const shot of shots) {
    let closest = Infinity;
    for (let distance = 0; distance <= length; distance += 0.5) {
      const position = at(distance, new THREE.Vector3());
      const offset = Math.hypot(position.x - shot.xz[0], position.z - shot.xz[1]);
      if (offset >= closest) continue;
      closest = offset;
      shot.distance = distance;
    }
  }
  return {
    points: points.map(([x, z]) => new THREE.Vector3(x, heightAt(x,z), z)),
    length, duration: length / WALK_SPEED, at, shots,
    stageAt(metres) {
      if (metres < edges[0].metres) return 'University Hall · lower outdoor gallery';
      if (metres >= length - 0.1) return 'Shea Terrace · south patio above both pools';
      return 'Shea Terrace · stepped fountain passage';
    },
  };
}
