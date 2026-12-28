import { buildFitzpatrickCourts } from './fitzpatrick-frontages.js?v=b8a';
import { buildFoleyPaving, buildFoleySouthSteps } from './foley-exterior.js?v=b8a';
import * as THREE from './vendor/three/three.module.min.js';
import { buildMaloneLoadingYard, buildMaloneServiceWell } from './malone-service-frontage.js?v=b8a';
import { buildLionsDenCourtyard } from './lions-den-court.js?v=b8a';
import { buildMaloneTerraceRamp } from './malone-terrace-ramp.js?v=b7a';
import { buildMaloneLairPatio } from './malone-lair-patio.js?v=b8a';
import { MALONE_WEST_APRON_LIFT } from './campus-central-buildings.js?v=b8a';
import { stopMark } from './campus-streetscape.js?v=b8a';
import { blockMark, lionHead, plainMark, shield } from './campus-sign-lettering.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';

const rad = THREE.MathUtils.degToRad;

// One picture per flag. The two of the university are assumed: no photograph of the flags on the poles was found.
const flagFaces = new Map();
function flagFace(finish) {
  if (flagFaces.has(finish)) return flagFaces.get(finish);
  const canvas = document.createElement('canvas');
  const [w, h] = [canvas.width, canvas.height] = [570, 300];
  const ctx = canvas.getContext('2d');
  const fill = (color, x = 0, y = 0, dx = w, dy = h) => { ctx.fillStyle = color; ctx.fillRect(x, y, dx, dy); };
  const star = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .382 : r; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } ctx.fill(); };
  if (finish === 'us') {
    for (let i = 0; i < 13; i++) fill(i % 2 ? '#f4f1ea' : '#a8283b', 0, i * h / 13, w, h / 13 + 1);
    fill('#28395f', 0, 0, w * .4, h * 7 / 13);
    ctx.fillStyle = '#f4f1ea';
    for (let row = 0; row < 9; row++) for (let i = 0; i < (row % 2 ? 5 : 6); i++) star(w * .4 * (i * 2 + 1 + row % 2) / 12, h * 7 / 13 * (row + 1) / 10, 8);
  } else if (finish === 'state') {
    fill('#f3efe4');
    fill('#a8283b', 0, h * .84, w, h * .16);
    ctx.fillStyle = '#a8283b';
    star(w * .17, h * .22, 27);
    ctx.fillStyle = '#6b4a35';      // bear, walking to the pole
    ctx.fill(new Path2D('M 172 124 L 186 104 L 200 98 L 212 86 L 222 94 C 262 74 330 76 374 92 C 394 100 400 118 396 138 L 404 184 L 378 184 L 370 150 L 350 150 L 354 184 L 326 184 L 322 148 L 262 150 L 258 184 L 232 184 L 236 150 L 222 140 L 214 184 L 190 184 L 202 138 L 180 134 Z'));
    fill('#6f8052', 160, 184, 260, 9);
    ctx.fillStyle = '#5b4433'; ctx.font = 'bold 34px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('CALIFORNIA REPUBLIC', w / 2, 236);
  } else if (finish === 'campus') {
    fill('#98203a');
    blockMark(ctx, w * .29, h * .10, w * .42, h * .38, { fill: '#98203a', edge: '#f4f1ea', outer: null });
    lionHead(ctx, w / 2, h * .73, h * .42, '#f4f1ea', '#98203a');
  } else {
    fill('#f3efe4');
    shield(ctx, w * .20, h * .24, h * .52);
    ctx.fillStyle = '#3a7cb5';
    plainMark(ctx, w * .47, h * .35, w * .36, h * .30);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  flagFaces.set(finish, map);
  return map;
}

export function makeFlag(finish) {
  const drawn = typeof document !== 'undefined';
  const uvs = [];
  const base = new THREE.Color(({ campus: 0x7d263a, university: 0x345c7e })[finish] ?? 0xf1ebe0);
  const red = new THREE.Color(0xa73d45);
  const blue = new THREE.Color(0x293f61);
  const positions = [];
  const colors = [];
  const strips = finish === 'us' ? 13 : 7;
  const columns = 15;
  const width = 2.55;
  const height = 1.33;
  const flagPoint = (u, v) => [u * width, -v * height, Math.sin(u * 8.2 + v * 2.7) * u * 0.18];
  for (let j = 0; j < strips; j++) {
    for (let i = 0; i < columns; i++) {
      const u = i / columns, v = j / strips;
      const u1 = (i + 1) / columns, v1 = (j + 1) / strips;
      const a = flagPoint(u, v), b = flagPoint(u1, v), c = flagPoint(u, v1), d = flagPoint(u1, v1);
      const color = finish === 'us' ? (j < 7 && i < 6 ? blue : j % 2 === 0 ? red : base)
        : finish === 'state' && j === strips - 1 ? red : base;
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
      uvs.push(u, 1 - v, u, 1 - v1, u1, 1 - v, u1, 1 - v, u, 1 - v1, u1, 1 - v1);
      for (let count = 0; count < 6; count++) colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: !drawn, map: drawn ? flagFace(finish) : null, roughness: 0.97, side: THREE.DoubleSide }));
}

function lightPoolMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(224,197,145,0.76)');
  gradient.addColorStop(0.48, 'rgba(224,197,145,0.30)');
  gradient.addColorStop(1, 'rgba(224,197,145,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const shade = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false });
  shade.userData.nightOpacity = 0.40;
  return shade;
}

export function regentsFanProfile(spec, terrain) {
  const { center_xz_m: [x, z], inner_radii_m: inner, outer_radii_m: outer, step_count: count } = spec;
  const low = spec.lower_elevation_m - terrain.referenceElevation;
  const high = spec.upper_elevation_m - terrain.referenceElevation;
  const level = (i) => THREE.MathUtils.lerp(low, high, i / count);
  const radii = (t) => inner.map((radius, i) => THREE.MathUtils.lerp(outer[i], radius, t));
  const point = (angle, t, y) => {
    const [a, b] = radii(t);
    return [x + a * Math.cos(angle), y, z + b * Math.sin(angle)];
  };
  const heightAt = (px, pz) => {
    let lower = 0, upper = 1;
    for (let n = 0; n < 12; n++) {
      const t = (lower + upper) / 2;
      const [a, b] = radii(t);
      if (((px - x) / a) ** 2 + ((pz - z) / b) ** 2 > 1) upper = t;
      else lower = t;
    }
    return level(lower > 0.999 ? count : Math.floor(lower * count));
  };
  return { point, level, heightAt };
}

function buildCoffeeCart(layout, terrain) {
  const group = new THREE.Group();
  group.name = 'Lion Boba & Coffee Cart · Foley';
  const finish = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const roofFabric = finish(0x3f7068), hemFabric = finish(0x234a42);
  const steel = finish(0xbaafa0, 0.52), timber = finish(0x735045);
  const counter = finish(0x60564c, 0.64), cabinet = finish(0xa78c75);
  const glazing = new THREE.MeshStandardMaterial({ color: 0x9eb1ad, roughness: 0.24, transparent: true, opacity: 0.42 });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  function box(name, material, position, size) {
    const mesh = new THREE.Mesh(cube, material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  function surface(name, material, points, ground = false) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    if (ground) setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = !ground;
    group.add(mesh);
  }
  const [x, z] = layout.center_xz_m;
  const [width, depth] = layout.canopy_size_m;
  const lift = 0.237;
  const y = terrain.heightAt(x, z) + lift;
  const eave = y + layout.eave_m;
  const corners = [[x - width / 2, z - depth / 2], [x + width / 2, z - depth / 2],
    [x + width / 2, z + depth / 2], [x - width / 2, z + depth / 2]];
  const roof = [], hem = [];
  for (const [i, [ax, az]] of corners.entries()) {
    const [bx, bz] = corners[(i + 1) % corners.length];
    roof.push(ax, eave, az, x, y + layout.ridge_m, z, bx, eave, bz);
    const count = Math.round(Math.hypot(bx - ax, bz - az) / 0.26) * 6;
    function edge(j, bottom) {
      const t = j / count;
      const drop = bottom ? 0.188 + 0.040 * Math.sin(Math.PI * (j % 6) / 6) : 0;
      return [THREE.MathUtils.lerp(ax, bx, t), eave - drop, THREE.MathUtils.lerp(az, bz, t)];
    }
    for (let j = 0; j < count; j++) hem.push(...edge(j, false), ...edge(j, true), ...edge(j + 1, false),
      ...edge(j + 1, false), ...edge(j, true), ...edge(j + 1, true));
    const px = THREE.MathUtils.lerp(ax, x, 0.105), pz = THREE.MathUtils.lerp(az, z, 0.105);
    const ground = terrain.heightAt(px, pz) + lift;
    box('Powder-coated canopy post', steel, [px, (ground + eave) / 2, pz], [0.049, eave - ground, 0.049]);
  }
  surface('Four pitched fabric panels', roofFabric, roof);
  surface('Scalloped canopy valance', hemFabric, hem);
  for (const side of [-1, 1]) {
    box('Coffee service counter · cabinet', timber, [x + side * 1.13, y + 0.47, z], [0.60, 0.94, 2.65]);
    box('Coffee service counter · worktop', counter, [x + side * 1.13, y + 0.97, z], [0.76, 0.075, 2.76]);
  }
  box('Glazed pastry display · base', cabinet, [x - 1.13, y + 1.02, z - 0.40], [0.54, 0.08, 0.89]);
  box('Glazed pastry display · glass', glazing, [x - 1.13, y + 1.30, z - 0.40], [0.54, 0.49, 0.89]);
  box('Coffee equipment enclosure', cabinet, [x + 0.73, y + 1.29, z + 0.50], [0.56, 0.54, 0.82]);
  for (const offset of [0.25, 0.70, 1.14]) {
    box('Under-canopy display shelf', cabinet, [x + 0.05, y + offset, z + 1.18], [1.38, 0.057, 0.37]);
  }
  const [left, north, right, south] = layout.paver_bounds_xz_m;
  const apron = [];
  drapedStrip(apron, [(left + right) / 2, north], [(left + right) / 2, south], right - left, terrain, lift);
  surface('Coffee Cart · herringbone paver apron', groundMaterial('herringbone'), apron, true);
  return group;
}

function buildMaloneArrivalGround(layout, terrain) {
  const group = new THREE.Group();
  group.name = 'Malone · courtyard and service-side ground';
  const stone = new THREE.MeshStandardMaterial({ color: 0xcfc5b0, roughness: .92 });
  const apron = groundMaterial('concrete', 0xc4bda9);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  function pavement(name, [left, north, right, south], material) {
    const geometry = new THREE.PlaneGeometry(right - left, south - north,
      Math.ceil((right - left) / 1.35), Math.ceil((south - north) / 1.35))
      .rotateX(-Math.PI / 2).translate((left + right) / 2, 0, (north + south) / 2);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, terrain.heightAt(positions.getX(i), positions.getZ(i)) + MALONE_WEST_APRON_LIFT);
    }
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const surface = new THREE.Mesh(geometry, material);
    surface.name = name;
    surface.receiveShadow = true;
    group.add(surface);
    return surface;
  }
  function part(name, material, x, z, width, height, depth, raise = 0) {
    const mesh = new THREE.Mesh(cube, material);
    mesh.name = name;
    mesh.position.set(x, terrain.heightAt(x, z) + height / 2 + raise, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (layout.north_court) group.add(buildLionsDenCourtyard(terrain,layout.north_court));
  if (layout.lair_patio) group.add(buildMaloneLairPatio(terrain, layout.lair_patio));
  if (layout.terrace_ramp) group.add(buildMaloneTerraceRamp(terrain, layout.terrace_ramp));
  const west = layout.west_front;
  if (west) {
    const slab=pavement('Malone west · jointed main entrance apron', west.sweep_bounds_xz_m, apron);
    slab.userData.walkSurface=true;
    const [[a,b],[u,v]] = west.plaza_wall_xz_m;
    const wallLength = Math.hypot(u-a,v-b);
    for (let k=0;k<8;k++) {
      const t=(k+.5)/8;
      part('Malone · Hearrean Plaza low retaining edge',stone, a+(u-a)*t,b+(v-b)*t,wallLength/8+.05,.53,.30);
      group.children.at(-1).rotation.y = -Math.atan2(v-b,u-a);
    }
  }

  if (layout.service_well) group.add(buildMaloneServiceWell(terrain,layout.service_well));
  group.add(buildMaloneLoadingYard(terrain,layout.service_yard));
  return group;
}

export function buildCentralGround(terrain, central, signs, roadMarkings, roundabout) {
  const group = new THREE.Group();
  group.name = 'Sunken Garden, Regents Terrace, Alumni Mall and Loyola Circle';
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.94, side: THREE.DoubleSide });
  const palette = {
    brick: groundMaterial('pavers', 0xbc8d73),
    light: material(0xd2c5b3),
    planter: material(0xcac1b0),
    soil: material(0x837556),
    shrub: material(0x696d4c),
    pavingJoint: material(0xab9d86),
    island: material(0xa9aa79),
    roses: material(0x99635e),
    metal: material(0x95938b),
  };
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const foliage = new THREE.IcosahedronGeometry(1, 0);
  const lightTube = new THREE.CylinderGeometry(0.048, 0.048, 0.039, 10);
  const stepGlow = new THREE.MeshStandardMaterial({ color: 0x877763, emissive: 0xffe5b9, emissiveIntensity: 0 });
  stepGlow.userData.nightGlow = true;
  function component(geometry, finish, x, y, z, sx = 1, sy = 1, sz = 1, parent = group) {
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function surface(name, points, finish, parent = group, walkFinish = false) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    if (finish.map) setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = name;
    if (walkFinish) mesh.userData.walkFinish = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function ellipse(center, radii, start, end, lift) {
    const triangles = [];
    const [x, z] = center;
    const count = Math.ceil((end - start) / 7.5);
    const bands = Math.ceil(Math.max(...radii) / 2.5);
    function v(i, j) {
      const angle = rad(start + (end - start) * i / count);
      const xx = x + radii[0] * Math.cos(angle) * j / bands;
      const zz = z + radii[1] * Math.sin(angle) * j / bands;
      return [xx, lift, zz];
    }
    function triangle(a, b, c) {
      if (terrain.drapeTriangle?.(triangles, a, b, c)) return;
      for (const [x, offset, z] of [a, b, c]) triangles.push(x, terrain.heightAt(x, z) + offset, z);
    }
    for (let j = 0; j < bands; j++) {
      for (let i = 1; i <= count; i++) {
        const a = v(i - 1, j), b = v(i, j), c = v(i - 1, j + 1), d = v(i, j + 1);
        if (j > 0) triangle(a, b, c);
        triangle(c, b, d);
      }
    }
    return triangles;
  }

  for (const { id, xz_m: center, radii_m: radii, direction, surface: finish } of central.arcs) {
    const start = direction === 1 ? 0 : 180;
    surface(id, ellipse(center, radii, start, start + 180, 0.18), palette[finish], group, true);
  }
  for (const { id, from_xz_m: from, to_xz_m: to, width_m: width, surface: finish } of central.plazas) {
    const points = [];
    const start = id === 'regents-lower-terrace' && central.regents_fan ? [from[0], -181.5] : from;
    drapedStrip(points, start, to, width, terrain, 0.218);
    surface(id, points, finish === 'entry-brick' ? groundMaterial('pavers', 0xb17e65) : palette[finish], group, true);
  }

  const fan = central.regents_fan;
  if (fan) {
    const { point, level } = regentsFanProfile(fan, terrain);
    const count = fan.step_count;
    const [start, end] = fan.angle_degrees.map(rad);
    const risers = [], treads = [[], []], apron = [];
    const innerPaving = [];
    const quad = (target, a, b, c, d) => target.push(...a, ...b, ...c, ...c, ...b, ...d);
    for (let i = 0; i < 92; i++) {
      const t = (k) => THREE.MathUtils.lerp(start, end, k / 92);
      const first = t(i), last = t(i + 1);
      const pair = (at, y) => [point(first, at, y), point(last, at, y)];
      quad(apron, ...pair(-0.39, level(0) - 0.025), ...pair(0, level(0)));
      for (let row = 0; row < count; row++) {
        quad(treads[row % 2], ...pair(row / count, level(row)), ...pair((row + 1) / count, level(row)));
        quad(risers, ...pair((row + 1) / count, level(row)), ...pair((row + 1) / count, level(row + 1)));
      }
      const [p, q] = pair(1, level(count));
      const join = (v) => [v[0], terrain.heightAt(v[0], -181.5) + 0.218, -181.5];
      quad(innerPaving, p, q, join(p), join(q));
    }
    const brick = groundMaterial('pavers', 0xc58a70), weathered = groundMaterial('pavers', 0xc98d74);
    surface('Regents Terrace · brick fan apron', apron, brick, group, true);
    surface('Regents Terrace · upper fan landing', innerPaving, brick, group, true);
    surface('Regents Terrace · continuous curved risers', risers, material(0xa97156));
    surface('Regents Terrace · curved brick treads', treads[0], brick, group, true);
    surface('Regents Terrace · curved brick treads in light terracotta', treads[1], weathered, group, true);
    // Inlays on the fan landing inherit its laid triangles. An independent
    // grade interpolation can run above the tread edges and across the steps.
    const bands = [];
    for (const z of [-190.88, -187.78, -184.83, -181.92]) {
      for (let i = 0; i < innerPaving.length; i += 9) {
        let shape = [0, 3, 6].map((offset) => innerPaving.slice(i + offset, i + offset + 3));
        for (const side of [-1, 1]) {
          const edge = z + side * .18;
          const inside = (point) => side * (point[2] - edge) <= 0;
          shape = shape.flatMap((b, j, polygon) => {
            const a = polygon[(j + polygon.length - 1) % polygon.length];
            const crossing = inside(a) !== inside(b);
            const clipped = crossing ? [a.map((value, dim) => THREE.MathUtils.lerp(value, b[dim],
              (edge - a[2]) / (b[2] - a[2])))] : [];
            if (inside(b)) clipped.push(b);
            return clipped;
          });
        }
        for (let j = 1; j + 1 < shape.length; j++) {
          for (const [x, y, at] of [shape[0], shape[j], shape[j + 1]]) bands.push(x, y + .008, at);
        }
      }
    }
    for (const z of [-179.0, -176.32]) {
      const x = fan.center_xz_m[0];
      drapedStrip(bands, [x - 19.9, z], [x + 19.9, z], .36, terrain, .226, .01, true);
    }
    surface('Regents Terrace · stone inlay stripe', bands, material(0xaa8e7d));
  }

  const joints = [];
  for (const plaza of central.plazas.filter(({ id }) => id === 'regents-upper-terrace')) {
    const [x, z] = plaza.from_xz_m;
    const end = plaza.to_xz_m[1];
    for (let zz = z + 0.61; zz < end; zz += 0.9144) {
      drapedStrip(joints, [x - plaza.width_m / 2 + 0.4, zz], [x + plaza.width_m / 2 - 0.4, zz],
        0.022, terrain, 0.225, .01, true);
    }
  }
  surface('Regents Terrace · paver joints', joints, palette.pavingJoint);

  for (const { xz_m: [x, z], span_m: width, bearing_degrees: heading, count } of central.step_light_rows) {
    if (fan && z > -198 && z < -181) continue;
    for (let i = 0; i < count; i++) {
      const d = (i / (count - 1) - 0.5) * width;
      const xx = x + d * Math.sin(rad(heading));
      const zz = z - d * Math.cos(rad(heading));
      component(lightTube, stepGlow, xx, terrain.heightAt(xx, zz) + 0.25, zz).castShadow = false;
    }
  }
  for (const { xz_m: [x, z], width_m: width, depth_m: depth, height_m: height, plain } of central.mall_planters) {      // plain: a low wall to sit on, no plants
    const across = Math.max(1, Math.round(width / .8));
    for (let i = 0; i < Math.ceil(depth / 2); i++) {
      const n = Math.ceil(depth / 2);
      const span = depth / n;
      const zz = z - depth / 2 + span * (i + 0.5);
      const yy = terrain.heightAt(x, zz);
      component(cube, palette.planter, x, yy + height / 2 + 0.21, zz, width, height, span + 0.02);
      if (plain) continue;
      component(cube, palette.soil, x, yy + height + 0.22, zz, width - 0.15, 0.025, span - 0.04);
      for (let j = 0; j < across; j++) component(foliage, palette.shrub, x + (j - (across - 1) / 2) * .72 + (i % 2 ? 0.05 : -0.05), yy + height + 0.34, zz, 0.42, 0.26, 0.55);
    }
  }

  const pole = new THREE.CylinderGeometry(0.055, 0.085, 1, 10);
  const poolMaterial = lightPoolMaterial();
  const housing = new THREE.BoxGeometry(0.31, 0.16, 0.25);
  const lens = new THREE.BoxGeometry(0.26, 0.045, 0.20);
  for (const { xz_m: [x, z], height_m: height, toward_x: direction } of central.mall_lights ?? []) {
    const y = terrain.heightAt(x, z);
    const head = x + direction * 0.36;
    component(pole, palette.metal, x, y + height / 2, z, 0.78, height, 0.78);
    component(cube, palette.metal, (x + head) / 2, y + height - 0.075, z, 0.42, 0.08, 0.08);
    component(housing, palette.metal, head, y + height - 0.13, z);
    component(lens, stepGlow, head, y + height - 0.224, z).castShadow = false;
    const poolX = head + direction * 1.02;
    const geometry = new THREE.PlaneGeometry(7.6, 7.6, 6, 6).rotateX(-Math.PI / 2).translate(poolX, 0, z);
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) vertices.setY(i, terrain.heightAt(vertices.getX(i), vertices.getZ(i)) + 0.31);
    const pool = new THREE.Mesh(geometry, poolMaterial);
    pool.name = 'Alumni Mall · approximate night light pool';
    group.add(pool);
  }

  const bollard = new THREE.CylinderGeometry(0.48, 0.56, 0.32, 18);
  const ornament = new THREE.SphereGeometry(0.11, 10, 7);
  for (const { xz_m: [x, z], height_m: height, finish } of central.flagpoles) {
    const yy = terrain.heightAt(x, z) + 0.18;
    component(pole, palette.metal, x, yy + height / 2, z, 1, height, 1);
    component(ornament, palette.metal, x, yy + height, z);
    const flag = makeFlag(finish);
    flag.position.set(x + 0.09, yy + height - 0.45, z);
    flag.rotation.y = 0.20;
    group.add(flag);
  }
  for (const [x, z] of central.bollards_xz_m) {
    component(bollard, palette.planter, x, terrain.heightAt(x, z) + 0.32, z);
  }

  const malone = central.buildings?.['way/420829714'];
  if (malone?.service_yard) group.add(buildMaloneArrivalGround(malone, terrain));
  const annexLawn = central.buildings?.['way/420829717']?.west_annex?.lawn_bounds_xz_m;
  if (annexLawn) {
    const [left, north, right, south] = annexLawn;
    const geometry = new THREE.PlaneGeometry(right - left, south - north, 8, 32)
      .rotateX(-Math.PI / 2).translate((left + right) / 2, 0, (north + south) / 2);
    const points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) points.setY(i, terrain.heightAt(points.getX(i), points.getZ(i)) + .14);
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const verge = new THREE.Mesh(geometry, groundMaterial('grass', 0x748852));
    verge.name = 'St. Robert’s west wing · lawn verge';
    verge.receiveShadow = true;
    group.add(verge);
  }
  if (central.coffee_cart) group.add(buildCoffeeCart(central.coffee_cart, terrain));
  const pond = central.foley_pond;
  if (pond) {
    const [left, north, right, south] = pond.bounds_xz_m;
    if (pond.round_paving) group.add(buildFoleyPaving(terrain,pond.round_paving,pond.bounds_xz_m));
    if (pond.south_arcade_steps) group.add(buildFoleySouthSteps(terrain,pond.south_arcade_steps));
    const water = new THREE.MeshStandardMaterial({ color: 0x569499, roughness: 0.38, side: THREE.DoubleSide });
    const waterSurface = [];
    const x = (left + right) / 2;
    const level = terrain.heightAt(x, (north + south) / 2) + 0.15;
    drapedStrip(waterSurface, [x, north + 0.15], [x, south - 0.15], right - left - 0.3,
      { heightAt: () => level }, 0);
    surface('Foley Pond · water surface', waterSurface, water);
    for (const [a, b] of [[[left, north], [right, north]], [[left, south], [right, south]],
      [[left, north], [left, south]], [[right, north], [right, south]]]) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.ceil(length / 2.5);
      const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const xx = THREE.MathUtils.lerp(a[0], b[0], t);
        const zz = THREE.MathUtils.lerp(a[1], b[1], t);
        const grade = terrain.heightAt(xx, zz);
        const cap = Math.max(level + 0.16, grade + 0.27);
        const bottom = Math.min(level - 0.06, grade - 0.03);
        component(cube, palette.light, xx, (bottom + cap) / 2, zz, length / count - 0.014, cap - bottom, 0.42).rotation.y = yaw;
      }
    }
  }
  if (pond) {
    const shade = new THREE.ConeGeometry(1.28, 0.39, 8);
    const fabric = material(0x773b43);
    const chairs = material(0x554f46);
    for (const [x, z] of pond.outdoor_tables_xz_m ?? []) {
      const y = terrain.heightAt(x, z) + 0.16;
      component(shade, fabric, x, y + 2.24, z);
      component(cube, palette.metal, x, y + 1.07, z, 0.046, 2.27, 0.046);
      component(bollard, palette.metal, x, y + 0.71, z, 1.16, 0.13, 1.16);
      for (const direction of [-1, 1]) {
        component(cube, chairs, x, y + 0.34, z + direction * 0.74, 0.44, 0.07, 0.41);
        component(cube, chairs, x, y + 0.50, z + direction * 0.94, 0.44, 0.41, 0.042);
      }
    }
  }
  group.add(buildFitzpatrickCourts(terrain,central.buildings?.['lmu/fitzpatrick-pavilion'],
    central.fitzpatrick_umbrellas_xz_m ?? []));

  const circle = central.loyola_circle;
  const [x, z] = circle.island_xz_m;
  const r = circle.radius_m;
  surface('Loyola Circle · paver curb', ellipse([x, z], [r, r], 0, 360, 0.22), palette.planter, roadMarkings);
  const island = surface('Loyola Circle · planted island', ellipse([x, z], [r - 0.30, r - 0.30], 0, 360, 0.24),
    palette.island, roadMarkings);
  if (roundabout) {
    island.userData.featureId = roundabout.id;
    island.userData.osmWayId = roundabout.ring_way_id;
  }
  // Low drought planting fills the island in the aerial and Street View images.
  const planting = [palette.shrub, material(0x8d8a45), material(0xa08f3f)];
  for (const [share, count] of [[.12, 3], [.36, 9], [.60, 15], [.83, 21]]) {
    for (let i = 0; i < count; i++) {
      const angle = (i + share * 3) * Math.PI * 2 / count;
      const xx = x + Math.cos(angle) * r * share, zz = z + Math.sin(angle) * r * share;
      const size = .82 + .2 * Math.sin(i * 2.4 + share * 9);
      component(foliage, planting[(i * 5 + count) % 3], xx, terrain.heightAt(xx, zz) + .37,
        zz, size, .3 + .07 * Math.cos(i * 1.7), size * .9, roadMarkings);
    }
  }
  for (const { from_xz_m: from, to_xz_m: to, width_m: width } of circle.median_strips) {
    const points = [];
    drapedStrip(points, from, to, width, terrain, 0.26);
    surface('Ignatian Circle · brick splitter island', points, palette.brick, roadMarkings);
  }
  for (const record of circle.stop_signs) stopMark(signs, record, terrain.heightAt);
  return group;
}
