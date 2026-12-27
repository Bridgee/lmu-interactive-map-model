import { bindGarageSurface } from './campus-mobility-areas.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { garageInterior, garageSoffit } from './garage-interior.js?v=b3g';
import { signLettering } from './campus-sign-lettering.js';
import { makeFlag } from './campus-central.js?v=b8a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';

// A schematic roof and exterior, sized and aligned to the OSM rectangle.
// PV layout follows the Maps and Earth obliques. No panel count is inferred.
export function buildUniversityHallParts(footprint, height, bridgeExitHeight, sheaFloorHeight, mainEntry) {
  const group = new THREE.Group();
  group.name = 'University Hall · solar roof and ribbon glazing';
  const [[x, z], [southX, southZ], [eastX, eastZ]] = footprint;
  const length = Math.hypot(southX - x, southZ - z);
  const width = Math.hypot(eastX - southX, eastZ - southZ);
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(southX - x, southZ - z);

  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = (color, roughness = 0.84) => new THREE.MeshStandardMaterial({ color, roughness });
  const stone = material(0xe2ded1);
  const glass = material(0x6f8791, 0.36);
  glass.userData.windowLight = true;
  const darkGlass = material(0x527686, 0.34);
  const paleModules = material(0x788998, 0.55);
  const panels = material(0x354d68, 0.50);
  const rails = material(0x9eaeb8, 0.69);
  function box(name, surface, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  const long = length - 0.9;
  // Roof levels, bank ends and the ridges of the raised panels are measured in the 2023 lidar
  const rim = 1.05;
  for (const edge of [0.30, width - 0.30]) box('Long roof parapet', stone, edge, height + rim / 2, length / 2, 0.60, rim, long);
  for (const edge of [0.30, length - 0.30]) box('End roof parapet', stone, width / 2, height + rim / 2, edge, width - 0.9, rim, 0.60);
  box('Raised roof slab', stone, width * .635, height + .4, (65 + length - .6) / 2, 33.4, .8, length - 65.6);
  const banks = [[19, 65], [67, 94], [104, 131], [133, 160], [170, 197], [199, 226], [236, 260.5]];
  const strips = [];
  const ridge = 5.2, low = 1.1, high = 2.35, tilt = Math.atan2(high - low, ridge / 2), plank = Math.hypot(high - low, ridge / 2);
  for (const [index, [from, to]] of banks.entries()) {
    const start = index ? 30.6 : 4.4, rows = index ? 6 : 11;
    for (let row = 0; row < rows; row++) for (const side of [-1, 1]) {
      strips.push({ surface: panels, x: start + (row + .5) * ridge + side * ridge / 4, y: height + (low + high) / 2,
        z: (from + to) / 2, w: plank + .02, d: to - from, turn: -side * tilt });
    }
    if (!index) continue;
    // Panels lying flat on both sides of the raised ones, on a bed of nearly the same shade: the narrow aisles stay calm from afar
    for (const [left, right, n] of [[2.6, 27.4, 7], [64.6, 70.2, 2]]) for (let k = -1; k < n; k++) {
      if (k < 0) { strips.push({ surface: paleModules, tint: 1.28, x: (left + right) / 2, y: height + .1, z: (from + to) / 2, w: right - left, d: to - from - 1.2, turn: 0 }); continue; }
      const w = (right - left) / n;
      strips.push({ surface: paleModules, x: left + (k + .5) * w, y: height + .18, z: (from + to) / 2, w: w * .9, d: to - from - 1.2, turn: 0 });
    }
  }
  for (const [from, to] of [[94, 104], [160, 170], [226, 236]]) for (let k = 0; k < 6; k++) {
    box('Roof skylight', darkGlass, 30.6 + (k + .5) * ridge, height + 1.35, (from + to) / 2, 1.5, 1.1, 1.5);
  }
  const pose = new THREE.Object3D();
  for (const surface of [panels, paleModules]) {
    const rows = strips.filter((row) => row.surface === surface);
    const mesh = new THREE.InstancedMesh(geometry, surface, rows.length);
    mesh.name = 'Grouped rooftop solar strips';
    rows.forEach(({ x, y, z, w, d, turn, tint = 1 }, index) => {
      pose.position.set(x, y, z);
      pose.rotation.set(0, 0, turn);
      pose.scale.set(w, 0.1, d);
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      if (surface === paleModules) mesh.setColorAt(index, new THREE.Color(tint, tint, tint));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Roadside and south frontage show concrete spandrels between the glazing bands.
  // The four storeys stand at the heights of the windows by the main entrance
  const drops = mainEntry ? [13.35, 9.31, 5.38].map((level) => height - mainEntry.floor - level) : [2.2, 5.2, 8.2, 11.2];
  for (const drop of drops) {
    const floor = height - drop;
    const stops = mainEntry ? [[3, mainEntry.run - 34.0], [mainEntry.run + 34.0, length - 3]] : [[3, length - 3]];
    for (const [start, end] of stops) {
      if (end > start) box('Roadside glazing band', glass, -0.07, floor, (start + end) / 2, 0.24, 1.65, end - start);
    }
    box('South glazing band', glass, width * 0.5, floor, length + 0.05, width - 3.2, 1.61, 0.20);
  }
  for (let bay = 1; bay < 27; bay++) {
    const run = bay / 27 * length;
    if (!mainEntry || Math.abs(run - mainEntry.run) >= 34) {
      box('Roadside vertical mullion', stone, -0.19, height - 6.7, run, 0.19, 11.8, 0.27);
    }
  }
  box('South atrium glazing', darkGlass, width * 0.61, height - 6.7, length + 0.20, width * 0.29, 10.1, 0.22);
  for (const spacing of [0.484, 0.548, 0.612, 0.676, 0.740]) {
    box('Atrium vertical mullion', rails, spacing * width, height - 6.7, length + 0.33, 0.14, 10.1, 0.13);
  }
  for (const drop of [4.0, 6.7, 9.4]) {
    const floor = height - drop;
    box('Atrium horizontal mullion', rails, width * 0.61, floor, length + 0.33, width * 0.29, 0.14, 0.13);
  }
  if (Number.isFinite(sheaFloorHeight)) {
    for (const drop of mainEntry ? [height - mainEntry.floor - 1.52] : [14.1, 17.0]) {
      box('Shea Terrace glazing band', glass, width * 0.35, height - drop, length + 0.055, width * 0.70 - 1.9, 1.62, 0.20);
    }
    const pierBase = sheaFloorHeight + 0.18;
    const pierHeight = height - pierBase - 0.58;
    for (const fraction of [0.035, 0.167, 0.291, 0.425, 0.761, 0.870, 0.965]) {
      const base = fraction > 0.76 ? height - 10.9 : pierBase;
      box('University Hall south concrete pier', stone, width * fraction, (base + pierBase + pierHeight) / 2,
        length + 0.22, 0.45, pierBase + pierHeight - base, 0.40);
    }
    const atriumBase = sheaFloorHeight + 0.13;
    const upper = height - 11.3;
    const span = upper - atriumBase;
    box('Shea Terrace lower atrium glazing', darkGlass, width * 0.61, atriumBase + span / 2,
      length + 0.21, width * 0.29, span, 0.23);
    box('Shea Terrace glass entry doors', glass, width * 0.61, sheaFloorHeight + 1.20, length + 0.35, 3.8, 2.38, 0.12);
    for (const u of [0.484, 0.548, 0.587, 0.61, 0.633, 0.676, 0.740]) {
      box('Shea Terrace lower atrium mullion', rails, u * width, atriumBase + span / 2,
        length + 0.34, 0.10, span, 0.11);
    }
  }
  if (mainEntry) {
    const { floor, run } = mainEntry;
    const width = 19.2;
    const frontage = [-34, -28.8, -23.8, -18.9, -14.0, -9.60, -4.3, 4.3, 9.60, 14.0, 18.9, 23.8, 28.8, 34];
    const courses = [floor + 1.52, floor + 5.38, floor + 9.31, floor + 13.35];
    for (const [i, start] of frontage.slice(0, -1).entries()) {
      const end = frontage[i + 1];
      const centre = run + (start + end) / 2;
      const span = end - start;
      for (const [j, y] of courses.entries()) {
        if (j === 0 && Math.abs(centre - run) < width / 2) continue;
        const windowHeight = j === 0 ? 1.86 : 2.04;
        box('University Hall forecourt · window ribbon', j === 0 ? darkGlass : glass, -.128, y, centre, .28, windowHeight, span - .55);
        box('University Hall forecourt · recessed vertical sash', rails, -.285, y, centre, .089, windowHeight, .057);
        box('University Hall forecourt · horizontal sill', stone, -.29, y - windowHeight / 2 - .040, centre, .42, .14, span - .36);
      }
    }
    for (const offset of frontage) {
      if (Math.abs(offset) <= width / 2) continue;
      box('University Hall forecourt · precast vertical frame', stone, -.328, floor + 7.65, run + offset, .66, 15.30, .50);
    }
    for (const y of courses.slice(1).map(course => course - 1.36)) {
      for (const centre of [run - 22.0, run + 22.0]) {
        box('University Hall forecourt · precast horizontal band', stone, -.25, y, centre, .40, .45, 24.0);
      }
    }
    box('University Hall main entrance · recessed transom', darkGlass, -0.235, floor + 2.81, run, 0.19, 1.05, width);
    box('University Hall main entrance · glazing', darkGlass, -0.25, floor + 1.28, run, 0.28, 2.50, width);
    for (let i = -5; i <= 5; i++) {
      box('University Hall main entrance · door frame', rails, -0.415, floor + 1.28, run + i * 1.74, 0.09, 2.56, 0.095);
    }
    for (const offset of [-width / 2, -4.3, 4.3, width / 2]) {
      box('University Hall main entrance · projecting concrete piers', stone, -0.82,
        floor + 6.12, run + offset, 1.2, 12.24, 0.72);
    }
    for (const [y, reach, span] of [[floor + 3.45, 1.39, width], [floor + 7.77, 0.91, width]]) {
      box('University Hall main entrance · concrete spandrel', stone, -reach / 2, y, run, reach, 0.53, span + 0.78);
    }
    box('University Hall main entrance · threshold', rails, -0.43, floor + 0.025, run, 0.31, 0.05, width);
  }
  if (Number.isFinite(bridgeExitHeight)) {
    const doorX = Math.hypot(footprint[4][0] - x, footprint[4][1] - z);
    // The sliding operation is documented by LMU. Opening and frame dimensions are schematic.
    box('Upper bridge entrance glazing', darkGlass, doorX, bridgeExitHeight + 1.28, -0.17, 3.75, 2.56, 0.21);
    box('Automatic sliding door header', rails, doorX, bridgeExitHeight + 2.43, -0.32, 3.85, 0.26, 0.18);
    box('Bridge entrance transom', stone, doorX, bridgeExitHeight + 2.65, -0.20, 4.0, 0.22, 0.32);
    for (const dx of [-1.86, -0.94, 0, 0.94, 1.86]) {
      box('Bridge entrance mullion', rails, doorX + dx, bridgeExitHeight + 1.17, -0.31, 0.08, 2.34, 0.11);
    }
    box('Bridge sliding-door threshold', rails, doorX, bridgeExitHeight + 0.025, -0.28, 3.7, 0.05, 0.20);
  }
  return group;
}

function garageFrame(ramp, reference) {
  const [x, z] = ramp.from_xz_m;
  const dx = ramp.to_xz_m[0] - x, dz = ramp.to_xz_m[1] - z;
  const length = Math.hypot(dx, dz), ux = dx / length, uz = dz / length;
  const halfWidth = (t) => THREE.MathUtils.lerp(ramp.mouth_width_m, ramp.width_m, t) / 2;
  const floor = (t) => THREE.MathUtils.lerp(ramp.top_elevation_m, ramp.portal_floor_elevation_m, t) - reference;
  const point = (along, across, y) => [x + ux * along - uz * across, y, z + uz * along + ux * across];
  return { x, z, length, ux, uz, halfWidth, floor, point };
}

export function universityGarageGrade(layout, reference) {
  const profiles = (layout?.garage_ramps ?? []).map((ramp) => garageFrame(ramp, reference));
  return (x, z, ground) => {
    for (const { x: a, z: b, ux, uz, length, halfWidth, floor } of profiles) {
      const distance = (x - a) * ux + (z - b) * uz;
      if (distance < -1.3 || distance > length + 7) continue;
      const t = THREE.MathUtils.clamp(distance / length, 0, 1);
      const width = halfWidth(t);
      const side = Math.abs((z - b) * ux - (x - a) * uz);
      const influence = (1 - THREE.MathUtils.smoothstep(side, width - 0.28, width + 0.72))
        * THREE.MathUtils.smoothstep(distance, -1.3, 0.2)
        * (1 - THREE.MathUtils.smoothstep(distance, length + 4.3, length + 7));
      if (influence) return THREE.MathUtils.lerp(ground, Math.min(ground, floor(t)), influence);
    }
    return ground;
  };
}

export function maskUniversityGarageOpenings(material, layout) {
  if (!layout?.garage_ramps.length) return;
  const cuts = layout.garage_ramps.map((ramp) => ({ ramp, ...garageFrame(ramp, 0) }));
  const prepare = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer);
    shader.vertexShader = 'varying vec2 garageWorldXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ngarageWorldXZ = position.xz;');
    const tests = cuts.map(({ x, z, ux, uz, length, ramp }, i) => {
      const scalar = (n) => n.toFixed(5);
      return `vec2 delta${i} = garageWorldXZ - vec2(${scalar(x)}, ${scalar(z)});
        float along${i} = dot(delta${i}, vec2(${scalar(ux)}, ${scalar(uz)}));
        float cross${i} = abs(dot(delta${i}, vec2(${scalar(-uz)}, ${scalar(ux)})));
        float width${i} = 0.5 * mix(${scalar(ramp.mouth_width_m)}, ${scalar(ramp.width_m)}, clamp(along${i} / ${scalar(length)}, 0.0, 1.0));
        if (along${i} > 0.02 && along${i} < ${scalar(length + 3.98)} && cross${i} < width${i} + 0.10) discard;`;
    }).join('\n');
    shader.fragmentShader = 'varying vec2 garageWorldXZ;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + tests);
  };
  material.customProgramCacheKey = () => key() + JSON.stringify(layout.garage_ramps);
}

export function universityGarageProfiles(layout, terrain) {
  return new Map((layout?.garage_ramps ?? []).flatMap((ramp) => {
    const { x, z, ux, uz, length, floor } = garageFrame(ramp, terrain.referenceElevation);
    const profile = {
      width: ramp.width_m,
      heightAt(east, south) {
        const distance = (east - x) * ux + (south - z) * uz;
        if (distance < -1.5) return terrain.heightAt(east, south);
        const t = THREE.MathUtils.clamp(distance / length, 0, 1);
        const grade = floor(t);
        if (distance >= 0) return grade + .19;
        return THREE.MathUtils.lerp(terrain.heightAt(east, south), grade + .19,
          THREE.MathUtils.smoothstep(distance, -1.5, 0));
      },
    };
    return ramp.way_ids.map((id) => [id, profile]);
  }));
}

export function scopeUniversityGarageRoads(data, layout) {
  const ramps = (layout?.garage_ramps ?? []).filter(({ indoor_way_id }) => indoor_way_id);
  if (!ramps.length) return;
  const indoor = new Set(ramps.map(({ indoor_way_id }) => indoor_way_id));
  for (const { indoor_way_id: id, portal_node: portal } of ramps) {
    const way = data.highways.find((way) => way.id === id);
    const indoorNodes = new Set(way?.osm_node_ids.filter((node) => node !== portal));
    for (const endpoint of data.route_endpoints.drive) {
      if (!indoorNodes.has(endpoint.node)) continue;
      endpoint.node = portal;
      endpoint.label = 'University Hall · north garage portal';
    }
  }
  data.highways = data.highways.filter(({ id }) => !indoor.has(id));
}

export function addUniversityForecourtWalk(data, layout) {
  const leg = layout?.forecourt_walk;
  const endpoints = data.route_endpoints?.walk;
  const id = 'university-front';
  if (!leg || !endpoints || endpoints.some(endpoint => endpoint.id === id)) return;
  const sidewalk = data.highways.find(({ id }) => id === leg.sidewalk_way_id);
  const junction = sidewalk?.centerline_xz_m[sidewalk.osm_node_ids.indexOf(leg.sidewalk_node)];
  if (!junction) return;
  const nodes = [leg.sidewalk_node, ...leg.node_ids];
  data.highways.push({
    id: 'lmu/university-flagpole-approach',
    name: 'University Hall ground entrance forecourt',
    highway: 'footway', footway: 'sidewalk', surface: 'concrete', pedestrian_candidate: true,
    centerline_xz_m: [junction, ...leg.points_xz_m], osm_node_ids: nodes,
    reference_alignment: leg.source_ids,
  });
  endpoints.push({ id, label: 'University Hall · LMU Drive main doors', node: nodes.at(-1) });
}

export function buildUniversityArrival(layout, terrain) {
  const group = new THREE.Group();
  group.name = 'University Hall · underground ramps and LMU Drive main entry';
  const mat = (color, roughness = 0.93) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const concrete = mat(0xbab3a2), side = mat(0xb0ac9f), metals = mat(0x6a7271, 0.58);
  const road = groundMaterial('concrete', 0xd3cbbb);
  const plazaConcrete = groundMaterial('concrete', 0xe0d6c3);
  const lawn = groundMaterial('grass', 0x819951);
  const joint = mat(0xaca18b);
  const drain = mat(0x5e5d53, .68);
  const dark = mat(0x302e28), soil = mat(0x665448), shrubs = mat(0x687151);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const bollard = new THREE.CylinderGeometry(0.21, 0.24, 0.61, 16);
  function part(name, shape, finish, position, scale = [1,1,1]) {
    const mesh = new THREE.Mesh(shape, finish);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function span(name, mat, a, b, w, h) {
    const aa = new THREE.Vector3(...a), length = new THREE.Vector3(...b).sub(aa);
    const mesh = part(name, cube, mat, aa.addScaledVector(length, 0.5).toArray(), [w, h, length.length()]);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), length.normalize());
  }
  const quad = (list, a, b, c, d) => list.push(...a, ...b, ...c, ...c, ...b, ...d);
  function surface(name, finish, vertices) {
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    mesh.computeVertexNormals();
    if (finish.map) setGroundUV(mesh);
    const surfaceMesh = part(name, mesh, finish, [0, 0, 0]);
    surfaceMesh.castShadow = false;
    return surfaceMesh;
  }

  for (const ramp of layout.garage_ramps) {
    const { point, floor, length, halfWidth, ux, uz } = garageFrame(ramp, terrain.referenceElevation);
    const roadway = [], retaining = [], slabJoints = [];
    const crown = (t) => THREE.MathUtils.lerp(ramp.top_elevation_m + 0.26, ramp.surround_elevation_m - 0.04, t) - terrain.referenceElevation;
    for (let i = 1; i <= 14; i++) {
      const s = (i - 1) / 14, t = i / 14;
      const a = s * length, b = t * length;
      quad(roadway, point(a, -halfWidth(s), floor(s) + 0.19), point(a, halfWidth(s), floor(s) + 0.19),
        point(b, -halfWidth(t), floor(t) + 0.19), point(b, halfWidth(t), floor(t) + 0.19));
      if (i < 14 && i % 2 === 0) {
        const shoulder = halfWidth(t) - .08;
        quad(slabJoints, point(b - .016, -shoulder, floor(t) + .202), point(b - .016, shoulder, floor(t) + .202),
          point(b + .016, -shoulder, floor(t) + .202), point(b + .016, shoulder, floor(t) + .202));
      }
      for (const edge of [-1, 1]) {
        const wallAt = (j, y) => point(j * length, edge * (halfWidth(j) + 0.03), y);
        quad(retaining, wallAt(s, floor(s) - 0.19), wallAt(t, floor(t) - 0.19),
          wallAt(s, crown(s)), wallAt(t, crown(t)));
        span('Concrete retaining wall cap', concrete, wallAt(s, crown(s)), wallAt(t, crown(t)), 0.27, 0.16);
        for (const offset of [0.32, 0.63, 0.95]) {
          span('Three-rail garage guard', metals, wallAt(s, crown(s) + offset), wallAt(t, crown(t) + offset), 0.052, 0.044);
        }
        if (i % 2) part('Garage guardrail post', cube, metals, wallAt(s, crown(s) + 0.47), [0.063, 0.98, 0.067]);
      }
    }
    const width = halfWidth(1) * 2, inside = floor(1), clear = ramp.clearance_m;
    const end = length + 4.1;
    quad(roadway, point(length, -width / 2, inside + 0.19), point(length, width / 2, inside + 0.19),
      point(end, -width / 2, inside + 0.01), point(end, width / 2, inside + 0.01));
    const yaw = Math.atan2(ux, uz);
    part('Garage portal · overhead concrete header', cube, concrete,
      point(length + 0.30, 0, inside + clear + 0.42), [width + 0.44, 0.88, 0.87]).rotation.y = yaw;
    part('Garage portal · lit parking level behind', cube, garageInterior(2, true),
      point(end, 0, inside + clear / 2), [width, clear + 0.15, 0.29]).rotation.y = yaw;
    part('Garage portal · underside of slab', cube, garageSoffit,
      point(length + 2.06, 0, inside + clear), [width, 0.12, 4.06]).rotation.y = yaw;
    const groundTop = ramp.surround_elevation_m - terrain.referenceElevation;
    const thickness = Math.max(0.39, groundTop - inside - clear);
    part('Lawn over garage entrance', cube, shrubs,
      point(length + 2.51, 0, groundTop - thickness / 2), [width + 0.84, thickness, 4.57]).rotation.y = yaw;
    for (const offset of [-width * 0.32, 0, width * 0.32]) {
      part('Lane indicator housing', cube, metals, point(length - 0.18, offset, inside + clear + 0.33),
        [0.22, 0.22, 0.095]).rotation.y = yaw;
    }
    const [west, east] = [0, length].map((distance) => {
      const t = distance / length;
      return [-1, 1].map((side) => {
        const [x, , z] = point(distance, side * halfWidth(t), 0);
        return [x, z];
      });
    });
    const surfaceMesh = surface(ramp.label + ' · descending concrete pavement', road, roadway);
    const north = ramp.portal_node === 4072034632;
    bindGarageSurface(surfaceMesh, { id: north ? 'lot-u-north-ramp' : 'lot-u-south-ramp',
      mode: 'drive', structure: 'Lot U', level: 'Vehicle ramp', source_ids: layout.source_ids,
      endpoint: north ? 'university-hall' : null }, [west[0], west[1], east[1], east[0]]);
    surface(ramp.label + ' · transverse concrete joints', joint, slabJoints);
    surface(ramp.label + ' · cast concrete retaining walls', side, retaining);
  }

  const plaza = layout.plaza;
  const [x, z] = plaza.start_xz_m, [u, v] = plaza.door_xz_m;
  const heading = THREE.MathUtils.degToRad(plaza.bearing_degrees);
  const ux = Math.sin(heading), uz = -Math.cos(heading);
  const width = plaza.plaza_width_m;
  const apronStart = -.064;
  function edge(t, offset, lift = .192) {
    const a = THREE.MathUtils.lerp(x, u, t) - uz * offset;
    const b = THREE.MathUtils.lerp(z, v, t) + ux * offset;
    const lowerAtStreet = THREE.MathUtils.smoothstep(offset, 2.5, 4.4)
      * (1 - THREE.MathUtils.smoothstep(t, apronStart, .022)) * .071;
    return [a, terrain.heightAt(a, b) + lift - lowerAtStreet, b];
  }
  function deck(name, finish, u0, u1, v0, v1, columns, rows, lift) {
    const vertices = [];
    for (let j = 1; j <= rows; j++) {
      const from = THREE.MathUtils.lerp(u0, u1, (j - 1) / rows);
      const to = THREE.MathUtils.lerp(u0, u1, j / rows);
      for (let k = 1; k <= columns; k++) {
        const left = THREE.MathUtils.lerp(v0, v1, (k - 1) / columns);
        const right = THREE.MathUtils.lerp(v0, v1, k / columns);
        quad(vertices, edge(from, left, lift), edge(from, right, lift), edge(to, left, lift), edge(to, right, lift));
      }
    }
    surface(name, finish, vertices);
  }
  deck('University Hall · pale poured-concrete forecourt', plazaConcrete, apronStart, 1, -width / 2, width / 2, 22, 36);
  for (let offset = -9.6; offset <= 9.8; offset += 3.24) {
    deck('Forecourt · longitudinal control joint', joint, apronStart, .975, offset - .014, offset + .014, 1, 36, .201);
  }
  for (let t = .06; t <= .96; t += .112) {
    deck('Forecourt · transverse control joint', joint, t - .00048, t + .00048, -width / 2, width / 2, 22, 1, .201);
  }
  deck('Forecourt · trench drainage channel', drain, .103, .1085, -width / 2, width / 2, 32, 1, .207);
  for (const offset of [-5.56, -2.94, -.31, 2.32, 4.95]) {
    const p = edge(.109, offset);
    p[1] += .31;
    part('University Hall · fixed entry bollard', bollard, concrete, p);
  }
  for (const side of [-1, 1]) {
    const inner = side * width / 2, outer = side * (width / 2 + (side < 0 ? 7.32 : 5.85));
    const t0 = side < 0 ? .047 : .066, t1 = side < 0 ? .91 : .83;
    deck('Forecourt · raised lawn panel', lawn, t0, t1, Math.min(inner, outer), Math.max(inner, outer), 8, 36, .32);
    for (let i = 1; i <= 20; i++) {
      const a = THREE.MathUtils.lerp(t0, t1, (i - 1) / 20), b = THREE.MathUtils.lerp(t0, t1, i / 20);
      span('Forecourt · lawn retaining curb', concrete, edge(a, inner, .257), edge(b, inner, .257), .26, .26);
    }
    span('Forecourt · lawn return curb', concrete, edge(t0, inner, .257), edge(t0, outer, .257), .27, .26);
  }
  for (let i = 1; i <= 14; i++) {
    const a = (i - 1) / 14 * width - width / 2, b = i / 14 * width - width / 2;
    const curbHeight = offset => .105 - THREE.MathUtils.smoothstep(offset, 2.5, 4.4) * .066;
    span('Forecourt · curb at LMU Drive', concrete, edge(apronStart, a, curbHeight(a)), edge(apronStart, b, curbHeight(b)),
      .19, .15);
  }
  const [tx, tz] = plaza.planter_xz_m;
  const treeY = terrain.heightAt(tx, tz);
  const ring = new THREE.CylinderGeometry(4.15, 4.27, 0.52, 48);
  part('Main entry circular tree planter', ring, concrete, [tx, treeY + 0.28, tz]);
  part('Main entry planter groundcover', new THREE.CylinderGeometry(3.85, 3.85, 0.036, 32), soil,
    [tx, treeY + 0.563, tz]);
  const planterShrub = new THREE.IcosahedronGeometry(.56, 2);
  const burgundy = mat(0x675346);
  for (let k = 0; k < 16; k++) {
    const theta = k * Math.PI / 8;
    part('Main entry planter shrub', planterShrub, burgundy,
      [tx + 3.21 * Math.cos(theta), treeY + 0.61, tz + 3.21 * Math.sin(theta)], [1, 0.44, 1]);
  }
  const [sx, sz] = plaza.monument_xz_m;
  const sy = terrain.heightAt(sx, sz);
  const label = part('University Hall entry monument', cube, concrete, [sx, sy + 0.44, sz], [3.24, 0.88, 0.56]);
  label.rotation.y = Math.PI - heading;
  if (typeof document !== 'undefined') {
    const sign = signLettering('UNIVERSITY HALL', 2.91, 0.37, { color: '#655a48', serif: true });
    sign.position.set(0, 0.11, -0.282);
    sign.rotation.y = Math.PI;
    label.geometry = cube.clone().scale(3.24, 0.88, 0.56);
    label.scale.set(1, 1, 1);
    label.add(sign);
  }
  const pole = new THREE.CylinderGeometry(0.036, 0.065, 1, 10);
  for (const [fx, fz, finish, height] of plaza.flags) {
    const y = terrain.heightAt(fx, fz);
    part('University Hall · flagpole', pole, metals, [fx, y + height / 2, fz], [1, height, 1]);
    const flag = makeFlag(finish);
    flag.position.set(fx + 0.03, y + height - 0.18, fz);
    flag.rotation.y = 0.55;
    group.add(flag);
  }
  return group;
}
