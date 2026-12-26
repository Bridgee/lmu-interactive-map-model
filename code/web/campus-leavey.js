import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { addTrees } from './landscape.js?v=b6a';
import { buildGardenGrasses } from './interfaith-garden.js?v=b6a';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b6a';

const box = new THREE.BoxGeometry(1, 1, 1);

export function addLeaveyPlazaEndpoint(data, entry) {
  const link = entry?.walk_link;
  if (!link || data.route_endpoints.walk.some(({ id }) => id === link.endpoint.id)) return;
  const way = data.highways.find(({ id }) => id === link.way_id);
  const index = way?.osm_node_ids.indexOf(link.segment_end);
  if (!(index > 0)) return;
  way.osm_node_ids.splice(index, 0, link.anchor_node);
  way.centerline_xz_m.splice(index, 0, entry.approach_xz_m);
  data.highways.push({
    id: link.id, highway: 'footway', pedestrian_candidate: true, vehicle_candidate: false,
    centerline_xz_m: [entry.approach_xz_m, link.outdoor_stop_xz_m],
    osm_node_ids: [link.anchor_node, link.endpoint.node], width: String(entry.width_m),
    surface: 'concrete', authored_pavement: true, reference_alignment: entry.source_ids,
  });
  data.route_endpoints.walk.push(link.endpoint);
}

export function buildResidenceShell(record, datum, base, foundation, extrudeFootprint) {
  const solids = [];
  for (const { roof_elevation_m: elevation, parts } of record.zones) {
    const height = elevation - datum - base;
    for (const { rings_xz_m: [outline, ...holes] } of parts) {
      solids.push(extrudeFootprint(outline, holes, height + foundation).translate(0, -foundation, 0));
    }
  }
  if (record.turret) {
    const { xz_m: [x, z], radius_m: radius, cap_elevation_m: elevation } = record.turret;
    const top = elevation - datum - base;
    const dome = 2.0;
    const spring = top - dome;
    const floor = Math.min(...record.zones.map(({ roof_elevation_m: roof }) => roof - datum - base)) - 0.2;
    const shaft = new THREE.CylinderGeometry(radius, radius, spring - floor, 22).translate(x, (spring + floor) / 2, z);
    const profile = [[radius * 1.08, 0], [radius, 0.31], [radius * 0.82, 0.86], [radius * 0.50, 1.47], [0, dome]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    solids.push(shaft, new THREE.LatheGeometry(profile, 22).translate(x, spring, z));
  }
  return mergeBuildingSolids(solids);
}

export function buildLeaveyFacade(feature, settings, model) {
  const group = new THREE.Group();
  group.name = `${feature.name} · façade and roof trim`;
  const { footprint_xz_m: outline, height_m: defaultHeight } = feature;
  const { floors, colors } = settings;
  const entry = model && settings.plaza_entry;
  const areas = { plinth: [], accent: [], glass: [], sill: [], mullion: [], parapet: [] };
  const pose = new THREE.Object3D();
  const rotation = outline.slice(1).reduce((sum, [x, z], i) => sum + outline[i][0] * z - x * outline[i][1], 0);
  const outward = Math.sign(rotation);
  function segment(a, b, index, height, rows, outward) {
    const [x, z] = a;
    const dx = b[0] - x;
    const dz = b[1] - z;
    const length = Math.hypot(dx, dz);
    if (length < 0.5) return;
    const yaw = -Math.atan2(dz, dx);
    const ox = outward * dz / length;
    const oz = -outward * dx / length;

    function place(kind, along, y, w, h, d, offset) {
      pose.position.set(x + along * dx + ox * offset, y, z + along * dz + oz * offset);
      pose.rotation.y = yaw;
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      areas[kind].push(pose.matrix.clone());
    }

    place('parapet', 0.5, height + 0.10, length + 0.08, 0.34, 0.27, -0.10);
    if (length < 2.6) return;
    const groundAt = (fraction) => model ? model.terrain.heightAt(x + dx * fraction, z + dz * fraction) - model.base : 0;
    const ground = groundAt(0.5);
    const lowerBand = settings.light_top_m ? height - ground - settings.light_top_m : Math.min(2.65, (height - ground) * 0.40);
    if (lowerBand > 0.15) {
      place('plinth', 0.5, ground + (lowerBand - 0.45) / 2, length - 0.06, lowerBand + 0.45, 0.13, 0.024);
    }
    const bays = Math.max(1, Math.round(length / 3.55));
    for (let bay = 0; bay < bays; bay++) {
      const center = (bay + 0.5) / bays;
      const bayWidth = length / bays;
      const bayGround = groundAt(center);
      const accent = (index + bay) % 4 === 1;
      if (accent) {
        place('accent', center, (height + bayGround) / 2, bayWidth - 0.16, height - bayGround - 0.10, 0.30, 0.075);
      }
      for (let floor = 0; floor < rows; floor++) {
        const y = model ? height - 1.50 - floor * 2.76 : 0.65 + (floor + 0.5) * (height - 1.22) / rows;
        const w = Math.min(1.84, bayWidth * 0.57);
        const h = floor === rows - 1 ? 1.17 : 1.36;
        if (y - h / 2 < bayGround + 0.30) continue;
        if (entry && y - h / 2 < entry.sill_elevation_m - model.terrain.referenceElevation - model.base + 2.54
          && Math.hypot(x + dx * center - entry.xz_m[0], z + dz * center - entry.xz_m[1]) < entry.width_m / 2 + .35) continue;
        const face = accent ? 0.26 : 0.10;
        place('glass', center, y, w, h, 0.085, face);
        place('mullion', center, y, 0.045, h + 0.03, 0.028, face + 0.051);
        place('sill', center, y - h / 2 - 0.04, w + 0.13, 0.105, 0.15, face + 0.04);
      }
    }
  }
  if (model) {
    let index = 0;
    for (const { roof_elevation_m: elevation, floor_rows: rows, parts } of model.record.zones) {
      const roof = elevation - model.terrain.referenceElevation - model.base;
      for (const { facade_edges_xz_m: edges } of parts) {
        for (const [a, b] of edges) segment(a, b, index++, roof, rows, 1);
      }
    }
  } else {
    outline.slice(1).forEach((point, i) => segment(outline[i], point, i, defaultHeight, floors, outward));
  }

  for (const [name, matrices] of Object.entries(areas)) {
    const material = new THREE.MeshStandardMaterial({
      color: colors[name] ?? colors.sill, roughness: name === 'glass' ? 0.38 : 0.93,
    });
    if (matrices.length === 0) continue;
    if (name === 'glass') material.userData.windowLight = true;
    const instances = new THREE.InstancedMesh(box, material, matrices.length);
    instances.name = name;
    matrices.forEach((matrix, index) => instances.setMatrixAt(index, matrix));
    instances.receiveShadow = true;
    group.add(instances);
  }
  if (entry) group.add(buildLeaveyPlazaEntrance(entry, model));
  if (model && settings.clock_tower) group.add(buildClockTower(settings.clock_tower, model));
  if (model && settings.pergola) group.add(buildWallPergola(settings.pergola, model));
  return group;
}

// Heights from the survey, shape from the street picture. The clock looks onto the plaza
function buildClockTower(tower, { terrain, base }) {
  const group = new THREE.Group();
  group.name = 'Leavey 4 · clock tower';
  const [x, z] = tower.xz_m, [w, d] = tower.size_m;
  const foot = terrain.heightAt(x, z) - base - 1, top = tower.top_elevation_m - terrain.referenceElevation - base;
  group.position.set(x, 0, z);
  group.rotation.y = THREE.MathUtils.degToRad(tower.normal_degrees);
  const finish = (color, roughness = .92) => new THREE.MeshStandardMaterial({ color, roughness });
  const plaster = finish(tower.color), trim = finish(0x8d9ea8), white = finish(0xf2f0e8, .6), dark = finish(0x3f4f5c, .5);
  function add(geometry, material, name, px, py, pz) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(px, py, pz);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  add(new THREE.BoxGeometry(w, top - foot, d), plaster, 'Clock tower · plaster shaft', 0, (top + foot) / 2, 0);
  add(new THREE.BoxGeometry(w + .7, .28, d + .7), trim, 'Clock tower · curved roof edge', 0, top + .14, 0).rotation.z = .05;
  const y = top - 1.45, face = d / 2;
  add(new THREE.CylinderGeometry(.78, .78, .10, 28).rotateX(Math.PI / 2), dark, 'Clock tower · clock rim', 0, y, face + .04);
  add(new THREE.CylinderGeometry(.70, .70, .10, 28).rotateX(Math.PI / 2), white, 'Clock tower · clock face', 0, y, face + .06);
  add(new THREE.BoxGeometry(.06, .50, .03), dark, 'Clock tower · minute hand', 0, y + .22, face + .125);
  add(new THREE.BoxGeometry(.34, .07, .03), dark, 'Clock tower · hour hand', .15, y, face + .125);
  return group;
}

function buildWallPergola({ wall_xz_m: [[ax, az], [bx, bz]], depth_m: depth, height_m: height, color }, { terrain, base }) {
  const group = new THREE.Group();
  group.name = 'Leavey 4 · blue pergola on the plaza wall';
  const length = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2, floor = terrain.heightAt(x, z) - base;
  group.position.set(x, floor, z);
  group.rotation.y = -Math.atan2(bz - az, bx - ax);
  const blue = new THREE.MeshStandardMaterial({ color, roughness: .7 }), pose = new THREE.Object3D(), pieces = [];
  const piece = (w, h, d, px, py, pz) => { pose.position.set(px, py, pz); pose.scale.set(w, h, d); pose.updateMatrix(); pieces.push(pose.matrix.clone()); };
  for (let i = 0; i < 4; i++) piece(.34, height + .3, .34, (i / 3 - .5) * (length - .5), height / 2 - .15, depth - .25);
  piece(length, .20, .14, 0, height + .1, depth - .25);
  for (let i = 0; i <= length / .5; i++) piece(.09, .14, depth + .2, -length / 2 + i * .5, height + .27, depth / 2);
  const mesh = new THREE.InstancedMesh(box, blue, pieces.length);
  pieces.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.name = 'Blue pergola · posts and slats';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

function buildLeaveyPlazaEntrance(entry, { terrain, base }) {
  const group = new THREE.Group();
  group.name = 'Leavey 4 · south plaza entrance';
  group.position.set(entry.xz_m[0], entry.sill_elevation_m - terrain.referenceElevation - base, entry.xz_m[1]);
  group.rotation.y = THREE.MathUtils.degToRad(entry.normal_degrees);
  const steel = new THREE.MeshStandardMaterial({ color: 0x305b83, roughness: .61 });
  const plaster = new THREE.MeshStandardMaterial({ color: 0xcdbd9e, roughness: .92 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x4c6376, roughness: .28 });
  const pull = new THREE.MeshStandardMaterial({ color: 0xb8bab1, roughness: .32, metalness: .42 });
  glass.userData.windowLight = true;
  const width = entry.width_m, height = 2.34;

  function piece(name, material, w, h, d, x, y, z) {
    const mesh = new THREE.Mesh(box, material);
    mesh.name = name;
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  piece('Blue frame backing', steel, width, height + .09, .10, 0, height / 2, .10);
  piece('Residential entrance glazing', glass, width - .17, height - .134, .035, 0, height / 2 + .018, .169);
  for (const along of [-.5, -.29, -.16, 0, .16, .29, .5]) {
    piece('Blue door mullion', steel, .055, height, .08, along * (width - .08), height / 2, .184);
  }
  for (const y of [.065, 1.025, 1.95, 2.31]) {
    piece('Door and sidelight rails', steel, width - .07, .055, .078, 0, y, .184);
  }
  for (const x of [-.12, .12]) piece('Door pull', pull, .028, .33, .055, x, 1.04, .24);
  piece('Entry canopy and balcony fascia', plaster, width + .51, .34, 1.68, 0, 2.68, .77);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(.115, .14, 2.55, 14), steel);
  column.name = 'Blue cylindrical entrance column';
  column.position.set(-width * .28, 1.275, 1.25);
  column.castShadow = true;
  group.add(column);
  const threshold = piece('Exterior entrance threshold', plaster, width + .22, .12, .73, 0, -.06, .38);
  threshold.userData.walkSurface = true;
  return group;
}

export function buildLeaveyPlazaGround(terrain, entry) {
  const group = new THREE.Group();
  group.name = 'Leavey 4 · plaza paving and planting';
  if (!entry) return group;
  const places = [];
  drapedStrip(places, entry.approach_xz_m, entry.xz_m, entry.width_m + .34, terrain, .054);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const paved = new THREE.Mesh(geometry, groundMaterial('concrete', 0xc4b7a4));
  paved.name = 'Concrete entrance court with panel joints';
  paved.receiveShadow = true;
  paved.userData.walkSurface = true;
  group.add(paved);
  const dirt = groundMaterial('soil', 0x77715a);
  for (const ring of entry.planting_beds_xz_m) {
    const bed = tintRing(ring, [], terrain, .025, dirt, 'Leavey 4 entrance · soil and leaf litter');
    setGroundUV(bed.geometry);
    group.add(bed);
  }
  const foliage = new THREE.MeshStandardMaterial({ color: 0x667753, roughness: .96 });
  addTrees(group, entry.planting.map(([x, z, height, radius, form]) => ({
    xz_m: [x, z], height_m: height, radius_m: radius, form, ground_m: terrain.heightAt(x, z),
  })), foliage);
  group.add(buildGardenGrasses(entry, terrain, 'Strap-leaf planting by the entrance'));
  addPlazaBirdOfParadise(group, terrain, entry.bird_of_paradise_xz_m);
  return group;
}

function addPlazaBirdOfParadise(group, terrain, [x, z]) {
  const green = new THREE.MeshStandardMaterial({ color: 0x64734a, roughness: .86, side: THREE.DoubleSide });
  const rib = new THREE.MeshStandardMaterial({ color: 0x6d7250, roughness: .94 });
  const up = new THREE.Vector3(0,1,0);
  const points = [];
  const ground = terrain.heightAt(x,z);
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.39996;
    const acrossX = Math.cos(angle), acrossZ = -Math.sin(angle);
    const dx = Math.sin(angle), dz = Math.cos(angle);
    const stemBottom = new THREE.Vector3(x + dx * .19, ground, z + dz * .19);
    const spread = .44 + (i % 5) * .12;
    const stemTop = new THREE.Vector3(x + dx * spread, ground + 1.35 + (i % 6) * .26, z + dz * spread);
    const axis = stemTop.clone().sub(stemBottom);
    const support = new THREE.Mesh(new THREE.CylinderGeometry(.014, .034, axis.length(), 7), rib);
    support.position.copy(stemBottom).lerp(stemTop,.5);
    support.quaternion.setFromUnitVectors(up,axis.normalize());
    group.add(support);
    const length = .88 + (i % 4) * .17;
    let previous;
    for (let section = 0; section <= 5; section++) {
      const t = section / 5;
      const center = stemTop.clone().add(new THREE.Vector3(dx * t * length * .73,
        length * (.86 * t - .29 * t ** 2), dz * t * length * .73));
      const w = .17 * Math.sin(t * Math.PI) ** .73;
      const left = center.clone().add(new THREE.Vector3(acrossX*w,-w*.26,acrossZ*w));
      const right = center.clone().add(new THREE.Vector3(-acrossX*w,-w*.26,-acrossZ*w));
      const row = [left,center,right];
      if (previous) {
        for (let side=0; side<2; side++) points.push(...previous[side].toArray(), ...row[side].toArray(),
          ...previous[side+1].toArray(), ...previous[side+1].toArray(), ...row[side].toArray(), ...row[side+1].toArray());
      }
      previous = row;
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  leaves.computeVertexNormals();
  const plant = new THREE.Mesh(leaves,green);
  plant.name = 'Leavey 4 entrance · giant bird-of-paradise';
  plant.castShadow = plant.receiveShadow = true;
  group.add(plant);
}

export function buildLeaveyCourtyard(terrain, { fountain }) {
  const group = new THREE.Group();
  group.name = 'Leavey 6 south courtyard fountain';
  const [x, z] = fountain.xz_m;
  const radius = fountain.radius_m;
  const y = terrain.heightAt(x, z);
  const material = (color, roughness = 0.94) => new THREE.MeshStandardMaterial({ color, roughness });
  const coping = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.11, 0.14, 6, 24).rotateX(-Math.PI / 2), material(0xbeb29d));
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius, 0.27, 24), material(0xbeb29d));
  const water = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.25, 24).rotateX(-Math.PI / 2), material(0x659894, 0.40));
  coping.position.set(x, y + 0.28, z);
  basin.position.set(x, y + 0.12, z);
  water.position.set(x, y + 0.266, z);
  group.add(basin, water, coping);
  return group;
}
