import * as THREE from './vendor/three/three.module.min.js';
import { terrainGrid, trimGround } from './terrain-grid.js?v=ground-extent';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=walk-site-review';

const colors = {
  bluff_scrub: new THREE.Color(0x879d60),
  bluff_dense_scrub: new THREE.Color(0x879d60),
  grass: new THREE.Color(0x96ae76),
  bluff_lawn: new THREE.Color(0x84a258),
  mulch: new THREE.Color(0x96826b),
  sport: new THREE.Color(0xa8be93),
  parking: new THREE.Color(0xcdcbc3),
  water: new THREE.Color(0xa9c5c9),
  pedestrian_area: new THREE.Color(0xc6d5cc),
  drivable_area: new THREE.Color(0xc3c2ba),
};

const cover = { asphalt: 0x85817a, lawn: 0x879d60, hard: 0xd2ccbf, warm: 0xc4a88a, kerb: 0xdbd6ca };
const kerbWidth = .45;

// Ground the model does not draw itself takes one finish per block from the cover map (code/processing/ground_cover.py).
// Blocks end at modelled edges, and every carriageway keeps a straight pale kerb.
function coverGround(material) {
  if (typeof Image === 'undefined') return;
  const uniforms = { coverMap: { value: null }, coverReady: { value: 0 } };
  new THREE.TextureLoader().load(new URL('../../assets/web/ground-cover.png?v=16', import.meta.url).href, (texture) => {
    texture.flipY = false;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    uniforms.coverMap.value = texture;
    uniforms.coverReady.value = 1;
  });
  const [west, north, east, south] = coverBounds;
  const tone = (hex) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(5))})`;
  const prepare = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute float coverOpen;\nvarying vec3 coverAt;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\ncoverAt = vec3((position.x - (${west.toFixed(1)})) / ${(east - west).toFixed(1)}, (position.z - (${north.toFixed(1)})) / ${(south - north).toFixed(1)}, coverOpen);`);
    shader.fragmentShader = 'uniform sampler2D coverMap;\nuniform float coverReady;\nvarying vec3 coverAt;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      `vec3 cell = texture2D(coverMap, coverAt.xy).rgb;
      float fromRoad = cell.b * 3. - 1., soft = max(fwidth(fromRoad), .02), turf = max(fwidth(cell.r), .04);
      float outside = smoothstep(-.5, .5, fromRoad / soft), pastKerb = smoothstep(-.5, .5, (fromRoad - ${kerbWidth.toFixed(2)}) / soft);
      vec3 coverTone = mix(mix(mix(${tone(cover.warm)}, ${tone(cover.hard)}, smoothstep(.40, .46, cell.g)), ${tone(cover.lawn)}, smoothstep(.5 - turf, .5 + turf, cell.r)), ${tone(cover.asphalt)}, step(.75, cell.g));
      vec3 beside = mix(vColor.rgb, coverTone, coverAt.z * step(.33, cell.g));
      beside = mix(${tone(cover.kerb)}, beside, max(pastKerb, step(.75, cell.g)));
      diffuseColor.rgb *= mix(vColor.rgb, mix(${tone(cover.asphalt)}, beside, outside), coverReady);`);
  };
  material.customProgramCacheKey = () => key() + '|ground-cover';
}
const coverBounds = [-1000, -500, 200, 560];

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

export function campusTerrain(record, bounds, land, gradeTerrain, patches = [], roadDetail = null, extent = null) {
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
  const greenSlope = new THREE.Color(0x7c9356);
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
  const { geometry, boundaries, heightAt, drapeTriangle } = terrainGrid(bounds, columns, rows, patches, rasterHeight, roadDetail);
  const position = geometry.attributes.position;
  const palette = new Float32Array(position.count * 3);
  const open = new Float32Array(position.count);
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
    // The bluff is one even green, on both sides of the campus line (decided 2026-12-23)
    const planted = ['bluff_scrub', 'bluff_dense_scrub', 'bluff_lawn', 'grass'].includes(ground?.surface);
    const slopeTint = planted ? greenSlope : slope;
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
    if (ground?.surface === 'mulch') {
      const mottling = 0.045 * Math.sin(x * 0.45 + z * 0.32) + 0.04 * Math.cos(x * 0.72 - z * 0.21);
      color.multiplyScalar(1 + mottling);
    }
    color.toArray(palette, i * 3);
    open[i] = ground?.surface === 'water' || x < coverBounds[0] || x > coverBounds[2] || z < coverBounds[1] || z > coverBounds[3] ? 0 : 1;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(palette, 3));
  geometry.setAttribute('coverOpen', new THREE.BufferAttribute(open, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  setGroundUV(geometry);
  // From above only the campus ground is drawn. Heights, drapes and walking keep the whole grid.
  const trimmed = extent && trimGround(geometry, extent);
  const surface = new THREE.Mesh(trimmed?.geometry ?? geometry, groundMaterial('terrain'));
  coverGround(surface.material);
  surface.receiveShadow = true;
  surface.name = 'USGS 3DEP terrain';

  const skirt = [];
  const base = (trimmed ? trimmed.rim.reduce((low, [a]) => Math.min(low, a[1]), Infinity) : minimum) - 4;
  for (const [[x, y, z], [u, w, v]] of trimmed?.rim ?? []) {
    skirt.push(x, y, z, u, w, v, x, base, z, u, w, v, u, base, v, x, base, z);
  }
  for (const boundary of trimmed ? [] : boundaries) {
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
  // On foot the ground runs on to the horizon and carries the distant scenery. Seen from above it ends at the campus.
  const rim = group.children[1];
  const showSurroundings = (on) => {
    if (!trimmed) return;
    surface.geometry = on ? geometry : trimmed.geometry;
    rim.visible = !on;
  };
  const within = extent ? (x, z) => contains([x, z], [...extent, extent[0]]) : () => true;
  return { group, surface, wholeGeometry: geometry, showSurroundings, within, heightAt, drapeTriangle, minY: base, maxY: maximum, referenceElevation: record.reference_elevation_m };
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

// A path of several strips. The open wedge on the outside of every bend is closed.
export function drapedPath(positions, points, width, terrain, lift) {
  for (let i = 1; i < points.length; i++) drapedStrip(positions, points[i - 1], points[i], width, terrain, lift);
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q, r] = points.slice(i - 1, i + 2);
    const a = [q[0] - p[0], q[1] - p[1]], b = [r[0] - q[0], r[1] - q[1]];
    const m = Math.hypot(...a), n = Math.hypot(...b), turn = a[0] * b[1] - a[1] * b[0];
    if (!m || !n || Math.abs(turn) < 1e-4 * m * n) continue;
    const side = Math.sign(turn) * width / 2;
    const corners = [q, [q[0] + a[1] * side / m, q[1] - a[0] * side / m], [q[0] + b[1] * side / n, q[1] - b[0] * side / n]];
    const [, u, v] = corners;
    if ((u[1] - q[1]) * (v[0] - q[0]) < (u[0] - q[0]) * (v[1] - q[1])) corners.reverse();      // face up
    for (const [x, z] of corners) positions.push(x, terrain.heightAt(x, z) + lift, z);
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
