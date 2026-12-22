import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=exterior-review';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

const mappedSurfaces = {
  grass: [0xa7b88f, 0.008],
  sport: [0x93a598, 0.012],
  parking: [0xb8b4aa, 0.01],
  water: [0x76a8b6, 0.02],
};
const palettes = {
  winter: [0x82985d, 0x637749, 0x829362, 0x72854e],
  spring: [0x7e9d52, 0x597747, 0x85975b, 0x69844b],
  summer: [0x9b9f61, 0x75814f, 0xa09567, 0x7c8856],
  autumn: [0x929662, 0x768054, 0x92885d, 0x7b824f],
};
const surfaceKinds = ['lawn', 'low_planting', 'meadow'];

function contains([x, z], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j];
    const [bx, bz] = ring[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

function near([x, z], path, distance) {
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const dx = bx - ax;
    const dz = bz - az;
    const square = dx ** 2 + dz ** 2;
    const factor = square ? THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / square, 0, 1) : 0;
    if ((x - ax - factor * dx) ** 2 + (z - az - factor * dz) ** 2 < distance ** 2) return true;
  }
  return false;
}

export function selectPlanting(data, layout) {
  const mappedFeatures = new Set([...data.buildings, ...(data.land_surfaces ?? [])].map(({ id }) => id));
  const zones = (layout?.zones ?? []).filter(({ feature_id }) => mappedFeatures.has(feature_id));
  const trees = (data.trees ?? []).filter((tree) => tree.leaf_type === 'palm').map((tree) => ({
    id: tree.id, xz_m: tree.xz_m, form: 'palm', height_m: tree.height_m ?? 6, radius_m: 1.35, basis: 'osm',
  }));

  const [west, north, east, south] = data.view_bbox_xz_m;
  const barriers = (data.land_surfaces ?? []).filter(({ surface }) => surface === 'water' || surface === 'parking');
  for (const zone of zones) {
    for (const [index, tree] of zone.trees.entries()) {
      const point = tree.xz_m;
      const [x, z] = point;
      if (x < west || x > east || z < north || z > south) continue;
      if (data.buildings.some(({ footprint_xz_m: ring, inner_rings_xz_m: courtyards = [] }) =>
        near(point, ring, tree.radius_m) || (contains(point, ring) && !courtyards.some((courtyard) =>
          contains(point, courtyard) && !near(point, courtyard, tree.radius_m))))) continue;
      if (barriers.some(({ footprint_xz_m: ring }) => contains(point, ring))) continue;
      if (data.highways.some((way) => {
        const margin = way.id === 'way/383830063' ? 9.75 : way.pedestrian_candidate ? 1.4 : 2.5;
        return near(point, way.centerline_xz_m, margin);
      })) continue;
      if (trees.some(({ xz_m: [a, b] }) => Math.hypot(x - a, z - b) < 2.0)) continue;
      trees.push({ ...tree, id: `${zone.id}/${index + 1}`, basis: 'imagery_approximate' });
    }
  }
  return { zones, trees };
}

function surfaceMesh(ring, material, y, height = 0) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geometry = height > 0
    ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
    : new THREE.ShapeGeometry(shape);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.castShadow = height > 0;
  return mesh;
}

function palmFrondGeometry() {
  const f = new THREE.BufferGeometry();
  f.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0,   -0.45, 0.15, 0.45,  0, 0.21, 0.55,
    0, 0, 0,    0, 0.21, 0.55,  0.45, 0.15, 0.45,
    0, 0.21, 0.55,   -0.45, 0.15, 0.45,   -0.22, -0.13, 0.88,
    0, 0.21, 0.55,   -0.22, -0.13, 0.88,   0, -0.29, 1,
    0, 0.21, 0.55,    0, -0.29, 1,       0.22, -0.13, 0.88,
    0, 0.21, 0.55,    0.22, -0.13, 0.88,  0.45, 0.15, 0.45,
  ], 3));
  f.computeVertexNormals();
  return f;
}

function crownGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const variation = 1 + 0.065 * Math.sin(x * 13 + z * 8) * Math.cos(y * 11 - z * 4)
      + 0.035 * Math.cos(z * 14 - y * 5);
    position.setXYZ(i, x * variation, y * variation, z * variation);
  }
  return geometry;
}

export function addTrees(group, trees, foliage) {
  const broadleaf = trees.filter((tree) => tree.form === 'broadleaf');
  const palms = trees.filter((tree) => tree.form === 'palm');
  const conifers = trees.filter((tree) => tree.form === 'conifer');
  const trunkMaterial = new THREE.MeshStandardMaterial({ roughness: 0.94 });
  const trunkShape = new THREE.CylinderGeometry(0.09, 0.145, 1, 7);
  const trunk = new THREE.InstancedMesh(trunkShape, trunkMaterial, trees.length);
  const branches = new THREE.InstancedMesh(trunkShape, trunkMaterial, broadleaf.length * 3);
  const crown = new THREE.InstancedMesh(crownGeometry(), foliage, broadleaf.length * 6);
  const needles = new THREE.InstancedMesh(crownGeometry(), foliage, conifers.length * 7);
  const frondMaterial = foliage.clone();
  frondMaterial.side = THREE.DoubleSide;
  const fronds = new THREE.InstancedMesh(palmFrondGeometry(), frondMaterial, palms.length * 9);
  const pose = new THREE.Object3D();
  const shade = new THREE.Color();
  function instance(mesh, index, x, y, z, width, height, depth, yaw = 0, darkness) {
    pose.position.set(x, y, z);
    pose.scale.set(width, height, depth);
    pose.rotation.y = yaw;
    pose.updateMatrix();
    mesh.setMatrixAt(index, pose.matrix);
    if (darkness !== undefined) mesh.setColorAt(index, shade.setScalar(darkness));
  }
  trees.forEach(({ xz_m: [x, z], height_m: height, form, ground_m = 0, bark_color: bark = 0x8d7a5f,
    trunk_scale: trunkScale = 1, trunk_lean_degrees: lean = [0,0] }, index) => {
    const palm = form === 'palm';
    const trunkHeight = height * (palm ? 0.95 : 0.72);
    const girth = (palm ? 1.25 : 1) * trunkScale;
    pose.rotation.set(THREE.MathUtils.degToRad(lean[0]),0,THREE.MathUtils.degToRad(lean[1]));
    pose.position.copy(new THREE.Vector3(0,trunkHeight/2,0).applyEuler(pose.rotation)).add(new THREE.Vector3(x,ground_m,z));
    pose.scale.set(girth,trunkHeight,girth);
    pose.updateMatrix();
    trunk.setMatrixAt(index,pose.matrix);
    trunk.setColorAt(index,shade.setHex(bark));
  });
  pose.rotation.set(0,0,0);
  const up = new THREE.Vector3(0, 1, 0);
  const branch = new THREE.Vector3();
  broadleaf.forEach(({ xz_m: [x, z], height_m: h, radius_m: r, ground_m = 0, bark_color: bark = 0x8d7a5f,
    trunk_lean_degrees: lean = [0,0] }, index) => {
    const dxLean = -h * .68 * Math.sin(THREE.MathUtils.degToRad(lean[1]));
    const dzLean = h * .68 * Math.sin(THREE.MathUtils.degToRad(lean[0]));
    x += dxLean;
    z += dzLean;
    const angle = index * 1.93;
    instance(crown, index * 6, x, ground_m + h * 0.74, z, r * 0.55, h * 0.225, r * 0.59, angle, 0.82);
    for (let lobe = 1; lobe < 6; lobe++) {
      const yaw = angle + (lobe / 5) * Math.PI * 2;
      const spread = r * (0.39 + (lobe % 3) * 0.075);
      const dx = Math.sin(yaw) * spread;
      const dz = Math.cos(yaw) * spread;
      const y = ground_m + h * (0.69 + (lobe % 4) * 0.05);
      instance(crown, index * 6 + lobe, x + dx, y, z + dz,
        r * (0.43 + (lobe % 3) * 0.075), h * (0.15 + (lobe % 2) * 0.048),
        r * 0.5, yaw, 0.72 + (lobe % 4) * 0.12);
      if (lobe <= 3) {
        const base = ground_m + h * (0.43 + lobe * 0.025);
        const trunkX = x - dxLean * .4, trunkZ = z - dzLean * .4;
        branch.set(x+dx*.88-trunkX, y-base, z+dz*.88-trunkZ);
        pose.position.set(trunkX + branch.x / 2, base + branch.y / 2, trunkZ + branch.z / 2);
        pose.scale.set(0.57, branch.length(), 0.57);
        pose.quaternion.setFromUnitVectors(up, branch.normalize());
        pose.updateMatrix();
        branches.setMatrixAt(index * 3 + lobe - 1, pose.matrix);
        branches.setColorAt(index * 3 + lobe - 1,shade.setHex(bark));
        pose.rotation.set(0, 0, 0);
      }
    }
  });
  palms.forEach(({ xz_m: [x, z], height_m: h, radius_m: r, ground_m = 0 }, index) => {
    for (let i = 0; i < 9; i++) {
      instance(fronds, index * 9 + i, x, ground_m + h * 0.95, z, r * 0.62, r * (1.0 + 0.12 * (i % 3)),
        r * (1.0 - 0.12 * (i % 3)), index + (i / 9) * Math.PI * 2, 0.73 + (i % 3) * 0.14);
    }
  });
  conifers.forEach(({ xz_m: [x, z], height_m: h, radius_m: r, ground_m = 0 }, index) => {
    const yaw = index * 2.13;
    for (let i = 0; i < 7; i++) {
      const angle = yaw + i * 2.23;
      const spread = r * (1 - i / 8) * 0.55;
      const width = r * (0.79 - i * 0.071);
      instance(needles, index * 7 + i, x + Math.cos(angle) * spread,
        ground_m + h * (0.55 + i * 0.063), z + Math.sin(angle) * spread,
        width, h * (0.12 - i * 0.007), width * 0.82, angle, 0.58 + (i % 4) * 0.081);
    }
  });
  for (const [mesh, name] of [[trunk, 'Tree trunks'], [branches, 'Tree branches'], [crown, 'Broadleaf crowns'], [fronds, 'Palm crowns'], [needles, 'Conifer crowns']]) {
    if (!mesh.count) continue;
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  return frondMaterial;
}

export function buildLandscape(data, layout) {
  const group = new THREE.Group();
  const vegetation = new THREE.Group();
  vegetation.name = 'Trees and interpreted planting';
  group.add(vegetation);
  const [west, north, east, south] = data.view_bbox_xz_m;
  const clippingPlanes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -west),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), east),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -north),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), south),
  ];
  const materials = new Map(Object.entries(mappedSurfaces).map(([kind, [color]]) => [
    kind, new THREE.MeshStandardMaterial({ color, clippingPlanes, roughness: 0.90 }),
  ]));
  for (const area of data.land_surfaces ?? []) {
    const style = mappedSurfaces[area.surface];
    if (!style) continue;
    const mesh = surfaceMesh(area.footprint_xz_m.slice(0, -1), materials.get(area.surface), style[1]);
    mesh.name = area.name ?? area.id;
    group.add(mesh);
  }

  const { zones, trees } = selectPlanting(data, layout);
  const plantedSurfaces = surfaceKinds.map(() => new THREE.MeshStandardMaterial({ roughness: 0.98 }));
  const foliage = new THREE.MeshStandardMaterial({ roughness: 0.87 });
  const palms = addTrees(vegetation, trees, foliage);
  for (const zone of zones) {
    const feature = data.buildings.find(({ id }) => id === zone.feature_id);
    for (const patch of zone.patches) {
      const material = plantedSurfaces[surfaceKinds.indexOf(patch.surface)];
      const y = patch.elevation === 'roof' ? feature.height_m + 0.022 : patch.surface === 'lawn' ? 0.014 : 0.018;
      const mesh = surfaceMesh(patch.ring_xz_m, material, y, patch.height_m);
      mesh.name = zone.label;
      vegetation.add(mesh);
    }
  }
  function setSeason(season) {
    const colors = palettes[season];
    plantedSurfaces.forEach((material, index) => material.color.setHex(colors[index]));
    foliage.color.setHex(colors[3]);
    palms.color.setHex(0x93a879);
  }
  return { group, vegetation, setSeason, treeCount: trees.length };
}


function addShrubs(group, shrubs, terrain, foliage) {
  if (!shrubs.length) return;
  const crowns = new THREE.InstancedMesh(crownGeometry(), foliage, shrubs.length * 3);
  crowns.name = 'Bridge-bank shrub crowns';
  crowns.castShadow = crowns.receiveShadow = true;
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  shrubs.forEach(({ xz_m: [x, z], height_m: h, radius_m: r }, index) => {
    const y = terrain.heightAt(x, z);
    for (let lobe = 0; lobe < 3; lobe++) {
      const angle = index * 2.4 + lobe * 2.09;
      pose.position.set(x + Math.cos(angle) * r * 0.36, y + h * (0.34 + 0.065 * lobe),
        z + Math.sin(angle) * r * 0.35);
      pose.scale.set(r * 0.69, h * 0.49, r * 0.63);
      pose.rotation.y = angle;
      pose.updateMatrix();
      crowns.setMatrixAt(index * 3 + lobe, pose.matrix);
      crowns.setColorAt(index * 3 + lobe, color.setScalar(0.54 + 0.18 * lobe));
    }
  });
  group.add(crowns);
}

export function buildCampusTrees(data, layout, terrain, buildings) {
  const group = new THREE.Group();
  group.name = 'Campus planting · mapped and estimated';
  const foliage = new THREE.MeshStandardMaterial({ roughness: 0.87 });
  const { trees, zones } = selectPlanting(data, layout);
  const beds = new Map([['low_planting', groundMaterial('soil')], ['meadow', groundMaterial('grass')]]);
  const lawn = groundMaterial('grass', palettes.spring[0]);
  for (const zone of zones) {
    const building = buildings?.get(zone.feature_id);
    for (const patch of zone.patches) {
      if (patch.surface === 'lawn' && patch.elevation !== 'roof') {
        group.add(tintRing(patch.ring_xz_m, [], terrain, .055, lawn, zone.label + ' · lawn'));
        continue;
      }
      const material = beds.get(patch.surface);
      if (!material) continue;
      const roof = patch.elevation === 'roof';
      if (roof && !building) continue;
      if (!roof && !patch.height_m) {
        // A bed follows the ground. Flat triangles between its corners sink into a slope.
        const bed = tintRing(patch.ring_xz_m, [], terrain, .055, material, zone.label);
        delete bed.userData.walkFinish;
        group.add(bed);
        continue;
      }
      const y = roof ? building.mesh.position.y + building.feature.height_m + 0.022 : 0.055;
      const mesh = surfaceMesh(patch.ring_xz_m, material, y, patch.height_m);
      if (!roof) {
        mesh.geometry.rotateX(-Math.PI / 2);
        mesh.rotation.x = 0;
        const position = mesh.geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          position.setY(i, position.getY(i) + terrain.heightAt(position.getX(i), position.getZ(i)));
        }
        mesh.geometry.computeVertexNormals();
        setGroundUV(mesh.geometry);
      }
      mesh.name = zone.label;
      group.add(mesh);
    }
  }
  addShrubs(group, zones.flatMap(({ shrubs }) => shrubs ?? []), terrain, foliage);
  const palms = addTrees(group, trees.map((tree) => ({
    ...tree, ground_m: terrain.heightAt(...tree.xz_m) + (tree.grade_offset_m ?? 0),
  })), foliage);
  return {
    group, vegetation: group, treeCount: trees.length,
    setSeason(season) {
      foliage.color.setHex(palettes[season][3]);
      lawn.color.setHex(palettes[season][0]);
      beds.get('low_planting').color.setHex(palettes[season][1]);
      beds.get('meadow').color.setHex(palettes[season][2]);
      palms.color.setHex(0x93a879);
    },
  };
}
