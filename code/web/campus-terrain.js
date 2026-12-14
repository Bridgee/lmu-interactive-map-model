import * as THREE from './vendor/three/three.module.min.js';
import { terrainGrid } from './terrain-grid.js?v=walking-finish';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=walk-site-review';

const colors = {
  bluff_scrub: new THREE.Color(0xa6aa86),
  bluff_dense_scrub: new THREE.Color(0x81935b),
  grass: new THREE.Color(0x96ae76),
  bluff_lawn: new THREE.Color(0x84a258),
  mulch: new THREE.Color(0x96826b),
  sport: new THREE.Color(0xa8be93),
  parking: new THREE.Color(0xcdcbc3),
  water: new THREE.Color(0xa9c5c9),
  pedestrian_area: new THREE.Color(0xc6d5cc),
  drivable_area: new THREE.Color(0xc3c2ba),
};

function contains([x, z], points) {
  let inside = false;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

function rasterSampler(bounds, dataset, scale) {
  const [west, north, east, south] = bounds;
  const columns = dataset[0].length;
  const rows = dataset.length;
  return (x, z) => {
    const u = THREE.MathUtils.clamp((x - west) / (east - west) * (columns - 1), 0, columns - 1);
    const v = THREE.MathUtils.clamp((z - north) / (south - north) * (rows - 1), 0, rows - 1);
    const a = Math.min(Math.floor(u), columns - 2);
    const b = Math.min(Math.floor(v), rows - 2);
    const mix = THREE.MathUtils.lerp;
    return scale * mix(mix(dataset[b][a], dataset[b][a + 1], u - a),
      mix(dataset[b + 1][a], dataset[b + 1][a + 1], u - a), v - b);
  };
}

export function campusTerrain(record, bounds, land, gradeTerrain, patches = []) {
  const [west, north, east, south] = bounds;
  const [sourceWest, sourceNorth, sourceEast, sourceSouth] = record.pixel_center_bounds_xz_m;
  const columns = Math.round(record.columns * (east - west) / (sourceEast - sourceWest));
  const rows = Math.round(record.rows * (south - north) / (sourceSouth - sourceNorth));
  const baseHeight = rasterSampler(record.pixel_center_bounds_xz_m, record.height_decimetres, 0.1);
  const refinements = patches.map(({ bounds_xz_m: bounds, height_centimetres: heights, blend_width_m: blend }) => ({
    bounds, blend, heightAt: rasterSampler(bounds, heights, 0.01),
  }));
  const pale = new THREE.Color(0xe9e8e1);
  const slope = new THREE.Color(0xd2cdbd);
  const scrubSlope = new THREE.Color(0x989574);
  const denseScrubSlope = new THREE.Color(0x7b8052);
  const color = new THREE.Color();
  const gardenLawn = new THREE.Color(0x819c5e);
  const dryGrass = new THREE.Color(0xaeaa78);
  const areas = land.filter((area) => colors[area.surface]).map(({ id, surface, footprint_xz_m: ring }) => {
    const xs = ring.map(([x]) => x);
    const zs = ring.map(([, z]) => z);
    return { ring, surface, mown: id === 'way/1377082203', bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
  });

  function rasterHeight(x, z) {
    let height = baseHeight(x, z);
    for (const { bounds: [left, top, right, bottom], heightAt, blend } of refinements) {
      const edge = Math.min(x - left, z - top, right - x, bottom - z);
      if (edge <= 0) continue;
      height = THREE.MathUtils.lerp(height, heightAt(x, z), THREE.MathUtils.smoothstep(edge, 0, blend));
    }
    return gradeTerrain ? gradeTerrain(x, z, height) : height;
  }
  const { geometry, boundaries, heightAt, drapeTriangle } = terrainGrid(bounds, columns, rows, patches, rasterHeight);
  const position = geometry.attributes.position;
  const palette = new Float32Array(position.count * 3);
  let minimum = Infinity;
  let maximum = -Infinity;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = position.getY(i);
    minimum = Math.min(minimum, y);
    maximum = Math.max(maximum, y);
    const gradient = Math.hypot(rasterHeight(x + 3, z) - rasterHeight(x - 3, z),
      rasterHeight(x, z + 3) - rasterHeight(x, z - 3)) / 6;
    const ground = areas.find(({ ring, bounds: [left, top, right, bottom] }) =>
      x >= left && x <= right && z >= top && z <= bottom && contains([x, z], ring));
    const denseScrub = ground?.surface === 'bluff_dense_scrub';
    const isScrub = denseScrub || ground?.surface === 'bluff_scrub';
    const slopeTint = denseScrub ? denseScrubSlope : isScrub ? scrubSlope : slope;
    color.copy(ground?.mown ? gardenLawn : ground ? colors[ground.surface] : pale);
    color.lerp(slopeTint, THREE.MathUtils.smoothstep(gradient, 0.12, 0.85) * 0.60);
    if (ground?.surface === 'grass' || ground?.surface === 'bluff_lawn') {
      const weave = Math.sin(x*.275 + z*.38) * Math.cos(z*.47 - x*.23);
      const sunDry = Math.max(0, Math.sin(z*.153 - x*.275)*weave);
      color.multiplyScalar(1 + .057*weave).lerp(dryGrass, .13*sunDry);
    }
    if (ground?.mown) {
      const stripe = Math.cos((x + z * 0.05) * Math.PI / 5.8);
      color.multiplyScalar(1 + 0.055 * stripe);
    }
    if (isScrub || ground?.surface === 'mulch') {
      const mottling = 0.045 * Math.sin(x * 0.45 + z * 0.32) + 0.04 * Math.cos(x * 0.72 - z * 0.21);
      color.multiplyScalar(1 + mottling);
    }
    color.toArray(palette, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(palette, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  setGroundUV(geometry);
  const surface = new THREE.Mesh(geometry, groundMaterial('terrain'));
  surface.receiveShadow = true;
  surface.name = 'USGS 3DEP terrain';

  const skirt = [];
  const base = minimum - 4;
  for (const boundary of boundaries) {
    for (let i = 1; i < boundary.length; i++) {
      const [a, b] = [boundary[i - 1], boundary[i]];
      const [x, z] = [position.getX(a), position.getZ(a)];
      const [u, v] = [position.getX(b), position.getZ(b)];
      const y = position.getY(a);
      const w = position.getY(b);
      skirt.push(x, y, z, u, w, v, x, base, z, u, w, v, u, base, v, x, base, z);
    }
  }
  const skirtGeometry = new THREE.BufferGeometry();
  skirtGeometry.setAttribute('position', new THREE.Float32BufferAttribute(skirt, 3));
  skirtGeometry.computeVertexNormals();
  const group = new THREE.Group();
  group.add(surface, new THREE.Mesh(skirtGeometry, new THREE.MeshStandardMaterial({ color: 0xd4d1c5, side: THREE.DoubleSide })));
  return { group, surface, heightAt, drapeTriangle, minY: base, maxY: maximum, referenceElevation: record.reference_elevation_m };
}

export function drapedStrip(positions, from, to, width, terrain, lift, minimumLength = .01, followTerrainFaces = width >= .9, endWidth = width) {
  const [x, z] = from;
  const dx = to[0] - x;
  const dz = to[1] - z;
  const length = Math.hypot(dx, dz);
  if (length < minimumLength) return;
  const heightAt = typeof lift === 'function' ? lift : () => lift;
  const exact = followTerrainFaces && terrain.drapeTriangle;
  function triangle(a, b, c) {
    if (exact && exact(positions, a, b, c)) return;
    for (const [x, lift, z] of [a, b, c]) positions.push(x, terrain.heightAt(x, z) + lift, z);
  }
  const count = typeof lift === 'function' ? Math.ceil(length / .63) : exact ? Math.ceil(length / 6) : Math.ceil(length / 2.5);
  const normalX = dz * width / (2 * length);
  const normalZ = -dx * width / (2 * length);
  const sides = (t) => {
    const scale = endWidth === width ? 1 : THREE.MathUtils.lerp(1, endWidth / width, t);
    const a = x + dx * t + normalX * scale;
    const b = z + dz * t + normalZ * scale;
    const c = x + dx * t - normalX * scale;
    const d = z + dz * t - normalZ * scale;
    return [[a, heightAt(t), b], [c, heightAt(t), d]];
  };
  let previous = sides(0);
  for (let i = 1; i <= count; i++) {
    const next = sides(i / count);
    triangle(previous[0], previous[1], next[0]);
    triangle(next[0], previous[1], next[1]);
    previous = next;
  }
}

// Reuse the position and width of a flat detail box on the sloped campus surface.
export function drapeDetail(mesh, terrain, offset = 0.17) {
  const { x: width, y: thickness, z: depth } = mesh.scale;
  const elevation = mesh.position.y + thickness / 2 + offset;
  // Cutting the actual terrain faces avoids mixing a second, unrelated
  // diagonal grid with the sidewalk and road meshes at grade changes.
  const x = mesh.position.x, z = mesh.position.z;
  const dx = Math.sin(mesh.rotation.y) * depth / 2, dz = Math.cos(mesh.rotation.y) * depth / 2;
  const positions = [];
  drapedStrip(positions, [x-dx,z-dz], [x+dx,z+dz], width, terrain, elevation, .001, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const uv = [];
  const sin = Math.sin(mesh.rotation.y), cos = Math.cos(mesh.rotation.y);
  for (let i=0; i<positions.length; i+=3) {
    const u = positions[i]-x, v = positions[i+2]-z;
    uv.push(.5+(u*cos-v*sin)/width, .5-(u*sin+v*cos)/depth);
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  mesh.geometry = geometry;
  mesh.scale.set(1, 1, 1);
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
}
