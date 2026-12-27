import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { buildDrollingerGarage } from './drollinger-parking.js?v=b8a';
import { signLettering } from './campus-sign-lettering.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';

const surface = (color, roughness = 0.92) => new THREE.MeshStandardMaterial({
  color, roughness, side: THREE.DoubleSide,
});
const turf = groundMaterial('grass', 0x537749);
const turfLight = groundMaterial('grass', 0x5a7e4e);
const infield = groundMaterial('soil', 0xa36e4a);
const pathDirt = groundMaterial('soil', 0xb19265);
const white = surface(0xf2eee1);
const blue = surface(0x2a4c78);
const concrete = surface(0xc9c6b9);
const aluminum = surface(0xbac0c0, 0.61);
const dark = surface(0x313f46, 0.78);
const box = new THREE.BoxGeometry(1, 1, 1);

function curve(points, material, name) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

export function tintRing(ring, holes, terrain, lift, material, label) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  shape.holes = holes.map((hole) => new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
  const planar = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  planar.computeBoundingBox();
  const size = planar.boundingBox.getSize(new THREE.Vector3());
  const divisions = Math.min(14, Math.max(1, Math.ceil(Math.max(size.x, size.z) / 6)));
  const vertices = planar.attributes.position;
  const triangleIndices = planar.index.array;
  const positions = [];
  for (let i = 0; i < triangleIndices.length; i += 3) {
    const [a, b, c] = [triangleIndices[i], triangleIndices[i + 1], triangleIndices[i + 2]];
    if (terrain.drapeTriangle?.(positions, ...[a, b, c].map((i) => [vertices.getX(i), lift, vertices.getZ(i)]))) continue;
    const ax = vertices.getX(a);
    const az = vertices.getZ(a);
    const bx = vertices.getX(b) - ax;
    const bz = vertices.getZ(b) - az;
    const cx = vertices.getX(c) - ax;
    const cz = vertices.getZ(c) - az;
    const point = (u, v) => {
      const x = ax + (bx * u + cx * v) / divisions;
      const z = az + (bz * u + cz * v) / divisions;
      return [x, terrain.heightAt(x, z) + lift, z];
    };
    for (let u = 0; u < divisions; u++) {
      for (let v = 0; v < divisions - u; v++) {
        positions.push(...point(u, v), ...point(u + 1, v), ...point(u, v + 1));
        if (u + v + 2 <= divisions) positions.push(...point(u + 1, v), ...point(u + 1, v + 1), ...point(u, v + 1));
      }
    }
  }
  planar.dispose();
  const mesh = curve(positions, material, label);
  if (terrain.drapeTriangle && lift >= 0 && lift <= .42 && material.userData.gisFinish?.kind !== 'water') {
    mesh.userData.walkFinish = true;
  }
  if (material.map) setGroundUV(mesh.geometry);
  return mesh;
}

function rail(group, name, mat, start, finish, height, width) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...finish);
  const direction = b.clone().sub(a);
  const part = new THREE.Mesh(box, mat);
  part.name = name;
  part.position.copy(a).lerp(b, 0.5);
  part.scale.set(direction.length(), height, width);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction.normalize());
  part.castShadow = height > 0.25;
  part.receiveShadow = true;
  group.add(part);
  return part;
}

function projectedLine(group, terrain, points, width, lift, material, name) {
  const positions = [];
  for (let i = 1; i < points.length; i++) drapedStrip(positions, points[i - 1], points[i], width, terrain, lift);
  group.add(curve(positions, material, name));
}

function soccerField(group, terrain, spec) {
  const [nw, ne, se, sw] = spec.corners_xz_m;
  const label = spec.label ?? 'Sullivan Field';
  const width = Math.hypot(ne[0] - nw[0], ne[1] - nw[1]);
  const length = Math.hypot(sw[0] - nw[0], sw[1] - nw[1]);
  const point = (x, z) => {
    const u = x / width;
    const v = z / length;
    return [
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(nw[0], ne[0], u), THREE.MathUtils.lerp(sw[0], se[0], u), v),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(nw[1], ne[1], u), THREE.MathUtils.lerp(sw[1], se[1], u), v),
    ];
  };
  for (let strip = 0; strip < 10; strip++) {
    const a = strip * length / 10;
    const b = (strip + 1) * length / 10;
    const band = [point(0, a), point(width, a), point(width, b), point(0, b)];
    group.add(tintRing(band, [], terrain, 0.24, strip % 2 ? turf : turfLight, `${label} grass mowing stripe`));
  }
  const positions = [];
  const lineWidth = spec.deck_elevation_m ? 0.17 : 0.12;
  const line = ([a, b], [c, d]) => drapedStrip(positions, point(a, b), point(c, d), lineWidth, terrain, 0.31);
  const outline = [[0, 0], [width, 0], [width, length], [0, length], [0, 0]];
  outline.slice(1).forEach((vertex, i) => line(outline[i], vertex));
  line([0, length / 2], [width, length / 2]);
  const centre = (i) => [width / 2 + 9.15 * Math.cos(i * Math.PI / 16), length / 2 + 9.15 * Math.sin(i * Math.PI / 16)];
  for (let i = 1; i <= 32; i++) line(centre(i - 1), centre(i));
  for (const edge of [0, length]) {
    const direction = edge === 0 ? 1 : -1;
    for (const [halfWidth, depth] of [[20.16, 16.5], [9.16, 5.5]]) {
      const left = width / 2 - halfWidth;
      const right = width / 2 + halfWidth;
      const front = edge + direction * depth;
      line([left, edge], [left, front]);
      line([left, front], [right, front]);
      line([right, front], [right, edge]);
    }
    const [left, right] = [point(width / 2 - 3.66, edge), point(width / 2 + 3.66, edge)];
    const base = terrain.heightAt(...left) + 0.25;
    const top = base + 2.44;
    for (const [x, z] of [left, right]) rail(group, 'Soccer goal upright', white, [x, base, z], [x, top, z], 0.095, 0.095);
    rail(group, 'Soccer goal crossbar', white, [left[0], top, left[1]], [right[0], top, right[1]], 0.095, 0.095);
  }
  group.add(curve(positions, white, `${label} pitch boundaries and standard field markings`));
}

function diamondField(group, terrain, spec) {
  if (spec.track_xz_m) group.add(tintRing(spec.track_xz_m, [], terrain, 0.17, pathDirt, `${spec.label} warning track`));
  group.add(tintRing(spec.grass_xz_m, [], terrain, 0.21, turf, `${spec.label} playing surface`));
  group.add(tintRing(spec.clay_xz_m, spec.infield_grass_xz_m ? [spec.infield_grass_xz_m] : [],
    terrain, 0.25, infield, `${spec.label} infield clay`));
  for (const line of spec.warning_track_xz_m ?? []) {
    projectedLine(group, terrain, line, 1.6, 0.27, pathDirt, `${spec.label} warning track`);
  }
  const [home, first, second, third] = spec.bases_xz_m;
  for (const point of [first, second, third, home]) {
    const [x, z] = point;
    const size = point === home ? 0.43 : 0.38;
    const patch = [[x - size / 2, z - size / 2], [x + size / 2, z - size / 2],
      [x + size / 2, z + size / 2], [x - size / 2, z + size / 2]];
    group.add(tintRing(patch, [], terrain, 0.32, white, `${spec.label} base`));
  }
  for (const foul of spec.foul_lines_xz_m) {
    projectedLine(group, terrain, [home, foul], 0.10, 0.30, white, `${spec.label} foul line`);
  }
  if (spec.mound_xz_m) {
    const [x, z] = spec.mound_xz_m;
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.12, 28), infield);
    mound.name = 'Page Stadium pitcher mound';
    mound.position.set(x, terrain.heightAt(x, z) + 0.32, z);
    mound.receiveShadow = true;
    group.add(mound);
  }
}

export function addOutdoorBleachers(group, terrain, stand) {
  const [[x, z], [u, v]] = stand.front_xz_m;
  const length = Math.hypot(u - x, v - z);
  const normal = [(v - z) / length * stand.side, (x - u) / length * stand.side];
  const start = terrain.heightAt(x, z) + 0.21;
  const end = terrain.heightAt(u, v) + 0.21;
  // Block the seating footprint, including the open space between aluminum rows.
  // Keep the volume out of the fixture batch so it retains its world transform.
  const depth = stand.rows * stand.row_depth_m;
  const volume = new THREE.Mesh(new THREE.BoxGeometry(length,
    Math.abs(end-start)+stand.rows*stand.row_rise_m+1.25,depth), dark);
  volume.position.set((x+u)/2 + normal[0]*depth/2,
    (start+end+stand.rows*stand.row_rise_m)/2, (z+v)/2 + normal[1]*depth/2);
  volume.rotation.y = -Math.atan2(v-z,u-x);
  volume.visible = false;
  volume.name = stand.label + ' · seating footprint';
  volume.userData.walkSolid = volume.userData.walkBlocker = true;
  volume.userData.seatingFootprint = true;
  group.add(volume);
  const material = stand.finish === 'concrete' ? concrete : aluminum;
  for (let row = 0; row < stand.rows; row++) {
    const step = (row + 0.5) * stand.row_depth_m;
    const sx = normal[0] * step;
    const sz = normal[1] * step;
    const y = (row + 0.5) * stand.row_rise_m;
    const solid = stand.finish === 'concrete';
    const treadHeight = solid ? y + 0.20 : 0.12;
    const center = solid ? (y - 0.20) / 2 : y;
    rail(group, stand.label, material, [x + sx, start + center, z + sz], [u + sx, end + center, v + sz],
      treadHeight, stand.row_depth_m * 0.99);
    if (!solid && (row === 0 || row === stand.rows - 1)) {
      for (let i = 1; i < 10; i++) {
        const px = THREE.MathUtils.lerp(x, u, i / 10) + sx;
        const pz = THREE.MathUtils.lerp(z, v, i / 10) + sz;
        const top = THREE.MathUtils.lerp(start, end, i / 10) + y;
        const bottom = terrain.heightAt(px, pz);
        if (top - bottom > 0.12) rail(group, 'Bleacher support', dark, [px, bottom, pz], [px, top, pz], 0.10, 0.10);
      }
    }
  }
  for (const side of [0, stand.rows]) {
    const step = side * stand.row_depth_m;
    const sx = normal[0] * step;
    const sz = normal[1] * step;
    const y = 0.98 + side * stand.row_rise_m;
    const lengthwise = [[x + sx, start + y, z + sz], [u + sx, end + y, v + sz]];
    rail(group, 'Seating guardrail', aluminum, lengthwise[0], lengthwise[1], 0.066, 0.066);
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const px = THREE.MathUtils.lerp(x, u, t) + sx;
      const pz = THREE.MathUtils.lerp(z, v, t) + sz;
      const py = THREE.MathUtils.lerp(start, end, t) + y;
      rail(group, 'Seating rail upright', aluminum, [px, py - 0.99, pz], [px, py, pz], 0.055, 0.055);
    }
  }
  for (const canopy of stand.canopies ?? []) {
    const [f0,f1] = canopy.fraction;
    const at = (t, side, height) => [
      THREE.MathUtils.lerp(x,u,t) + normal[0] * side,
      THREE.MathUtils.lerp(start,end,t) + height,
      THREE.MathUtils.lerp(z,v,t) + normal[1] * side,
    ];
    rail(group, 'Page Stadium · grandstand roof wing', aluminum,
      at(f0,canopy.rear_m,canopy.height_m), at(f1,canopy.rear_m,canopy.height_m), .21, 3.1);
    for (const t of [f0, f1]) {
      const top = at(t, canopy.rear_m + 1.21, canopy.height_m - .085);
      const bottom = [top[0],terrain.heightAt(top[0],top[2]),top[2]];
      rail(group, 'Page Stadium · back-row canopy post', dark, bottom, top, .145,.17);
    }
  }
}

function stadiumFence(group, terrain, record, base = 0) {
  const canopyMesh = new THREE.MeshStandardMaterial({
    color: 0x435844, roughness: .92, opacity: .14, transparent: true,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const panels = [];
  const line = record.line_xz_m;
  const height = record.height_m;
  const name = record.label;
  for (let i = 1; i < line.length; i++) {
    const [a,b] = [line[i - 1],line[i]];
    const span = Math.hypot(b[0]-a[0],b[1]-a[1]);
    const count = Math.ceil(span / 4.1);
    const point = (t,dy) => {
      const x = THREE.MathUtils.lerp(a[0],b[0],t);
      const z = THREE.MathUtils.lerp(a[1],b[1],t);
      return [x,terrain.heightAt(x,z)+base+dy,z];
    };
    for (let j = 0; j < count; j++) {
      const lo = j / count, hi = (j + 1) / count;
      const p = point(lo, .045), q = point(hi, .045);
      const u = point(lo, height), v = point(hi, height);
      panels.push(...p,...q,...u,...u,...q,...v);
      rail(group, 'Stadium fence post', dark, p, u, .067, .067);
      rail(group, 'Stadium fence top rail', aluminum, u, v, .036, .036);
      if (record.band_height_m) {
        const band = record.band_height_m;
        rail(group, 'Page Stadium · low protective field screen', dark, point(lo,band/2),point(hi,band/2),band,.16);
      }
      if (i === line.length - 1 && j === count - 1) rail(group,'Stadium fence post',dark,q,v,.067,.067);
    }
  }
  const screen = curve(panels,canopyMesh,name);
  screen.userData.walkBlocker = true;
  group.add(screen);
}

function drawManualScoreboard(group, wall, terrain) {
  const [a,b] = wall.line_xz_m;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const center = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const x = (b[0] - a[0]) / length;
  const z = (b[1] - a[1]) / length;
  const datum = terrain.heightAt(...center);
  const [width, boardHeight] = wall.scoreboard;
  const boardY = datum + .48 + boardHeight / 2;
  const point = (along,height,offset=0) => [center[0] + x * along - z * offset, height, center[1] + z * along + x * offset];
  rail(group, wall.name, surface(0x286b94), point(-length/2,datum+wall.height_m/2),point(length/2,datum+wall.height_m/2),
    wall.height_m,.35).userData.walkBlocker = true;
  rail(group, 'Page Stadium · manual scoreboard', surface(0xc6d4c8), point(-width/2,boardY,.292),
    point(width/2,boardY,.292), boardHeight, .36);

  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 301;
  const context = canvas.getContext('2d');
  context.fillStyle = '#3c5960';
  context.strokeStyle = '#628482';
  context.lineWidth = 2;
  context.textAlign = 'center';
  context.font = '600 27px sans-serif';
  context.fillText('PAGE STADIUM', 384, 48);
  for (let column = 0; column <= 10; column++) {
    const left = 100 + column * 53;
    context.font = '600 17px sans-serif';
    context.fillText(column < 9 ? String(column+1) : ['R','H'][column-9],left+24,102);
    for (let row = 0; row < 2; row++) context.strokeRect(left, 122 + row * 51, 48, 46);
  }
  context.textAlign = 'left';
  context.font = '600 17px sans-serif';
  context.fillText('VISITOR', 10,151);
  context.fillText('LMU', 10,202);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const text = new THREE.Mesh(new THREE.PlaneGeometry(width, boardHeight),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  text.name = 'Page Stadium · manual scorecard grid';
  text.position.set(...point(0,boardY,.479));
  text.rotation.y = -Math.atan2(z, x);
  group.add(text);
  const brand = signLettering('LMU', 4.3, 1.75, { block: { fill: '#b3223a', edge: '#f4efe8', outer: null } });
  brand.name = 'Page Stadium · Blue Monster lettering';
  brand.position.set(...point(0,datum+wall.height_m-1.33,.191));
  brand.rotation.y = text.rotation.y;
  group.add(brand);
}

function fieldWall(group, terrain, wall) {
  if (wall.scoreboard) {
    drawManualScoreboard(group, wall, terrain);
    return;
  }
  const { line_xz_m: line, height_m: height, color, name } = wall;
  const material = color === 'blue' ? blue : dark;
  const positions = [];
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1];
    const [u, v] = line[i];
    const a = terrain.heightAt(x, z);
    const b = terrain.heightAt(u, v);
    positions.push(x, a, z, u, b, v, x, a + height, z, x, a + height, z, u, b, v, u, b + height, v);
  }
  const mesh = curve(positions, material, name);
  mesh.userData.walkBlocker = true;
  mesh.castShadow = true;
  group.add(mesh);
  if (wall.upper_mesh_m) stadiumFence(group, terrain, {
    label: `${name} · upper ball net`, line_xz_m: line, height_m: wall.upper_mesh_m,
  }, height);
}

function floodlights(group, terrain, poles) {
  for (const { xz_m: [x, z], height_m: height, array_degrees: turn = 0 } of poles) {
    const dx = 1.7 * Math.cos(turn * Math.PI / 180), dz = 1.7 * Math.sin(turn * Math.PI / 180);
    const ground = terrain.heightAt(x, z);
    const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, height, 9), aluminum);
    upright.name = 'Athletics floodlight mast';
    upright.userData.walkBlocker = true;
    upright.position.set(x, ground + height / 2, z);
    upright.castShadow = true;
    group.add(upright);
    for (const rise of [-0.24, 0.21]) {
      const y = ground + height + rise;
      rail(group, 'Floodlight array', dark, [x - dx, y, z - dz], [x + dx, y, z + dz], 0.32, 0.18);
    }
  }
}

function batchFieldFixtures(group) {
  const materials = new Set(group.children.filter((mesh) => mesh.geometry === box)
    .map((mesh) => mesh.material));
  for (const material of materials) {
    for (const castShadow of [false, true]) {
      const fixtures = group.children.filter((mesh) => mesh.geometry === box
        && !mesh.userData.walkBlocker && mesh.material === material && mesh.castShadow === castShadow);
      if (fixtures.length < 3) continue;
      const mesh = new THREE.InstancedMesh(box, material, fixtures.length);
      mesh.name = 'Batched field seating and fixtures';
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      for (const [index, fixture] of fixtures.entries()) {
        fixture.updateMatrix();
        mesh.setMatrixAt(index, fixture.matrix);
      }
      group.remove(...fixtures);
      group.add(mesh);
    }
  }
}

export function gradeDrollingerDeck(field, spec, reference) {
  if (!field || !spec) return (_, __, ground) => ground;
  const vertices = field.footprint_xz_m;
  const xs = vertices.map(([x]) => x), zs = vertices.map(([, z]) => z);
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const edgePairs = vertices.slice(1).map((end, i) => [vertices[i], end]);
  return (x, z, ground) => {
    if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) return ground;
    let within = false, nearest = Infinity;
    for (const [[a, b], [c, d]] of edgePairs) {
      if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) within = !within;
      const dx = c - a, dz = d - b;
      const t = THREE.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      nearest = Math.min(nearest, Math.hypot(x - a - dx * t, z - b - dz * t));
    }
    if (!within) return ground;
    const deck = spec.deck_elevation_m - reference;
    return THREE.MathUtils.lerp(ground, Math.min(ground, deck - 0.14), THREE.MathUtils.smoothstep(nearest, 0, 2.50));
  };
}

function drollingerField(group, terrain, spec, field) {
  const grade = spec.deck_elevation_m - terrain.referenceElevation;
  const deck = { heightAt: () => grade };
  const structure = [];
  const outline = field.footprint_xz_m;
  for (let i = 1; i < outline.length; i++) {
    const [a, b] = [outline[i - 1], outline[i]];
    const bottom = ([x, z]) => [x, Math.min(grade - 0.12, terrain.heightAt(x, z) - 0.12), z];
    const top = ([x, z]) => [x, grade + 0.15, z];
    structure.push(...bottom(a), ...top(a), ...bottom(b), ...bottom(b), ...top(a), ...top(b));
  }
  if (spec.garage) group.add(buildDrollingerGarage(field,spec,terrain,tintRing));
  else group.add(curve(structure, concrete, 'Drollinger Parking Plaza · exposed roof edge'));
  const grass = tintRing(outline, [], deck, 0.16, turf, 'Drollinger Field · triangular rooftop turf');
  grass.userData.walkSurface = true;
  group.add(grass);
  soccerField(group, deck, spec);
  if (typeof document !== 'undefined') {
    const [x, z] = spec.lettering_xz_m;
    const words = signLettering('D R O L L I N G E R   F I E L D', 33.8, 1.95, { color: '#efeee1' });
    words.rotation.order = 'YXZ';
    words.rotation.set(-Math.PI / 2, Math.PI * 0.25, 0);
    words.position.set(x, grade + 0.21, z);
    words.name = 'Drollinger Field · white sideline lettering';
    const logo = signLettering('LMU', 15.6, 8.6, { block: {} });
    const centre = spec.corners_xz_m.reduce(([x, z], [a, b]) => [x + a / 4, z + b / 4], [0, 0]);
    logo.rotation.order = 'YXZ';
    logo.rotation.set(-Math.PI / 2, Math.PI * 0.25, 0);
    logo.position.set(centre[0], grade + 0.325, centre[1]);
    logo.name = 'Drollinger Field · LMU centre mark';
    group.add(words, logo);
  }
}

function addVolleyballEnclosure(group, terrain, spec) {
  const fence = surface(0x2d332f);
  const curb = surface(0xbbbaae);
  const planting = groundMaterial('grass', 0x697d48);
  const pole = surface(0x2c312e);
  const perimeter = new THREE.Group();
  perimeter.name = 'Burns beach volleyball · court entrance and fence';
  group.add(perimeter);
  const line = spec.fence_line_xz_m;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i];
    const length = Math.hypot(bx - ax, bz - az);
    const point = (t, height) => {
      const x = THREE.MathUtils.lerp(ax, bx, t), z = THREE.MathUtils.lerp(az, bz, t);
      return [x, terrain.heightAt(x, z) + height, z];
    };
    const panels = Math.max(1, Math.round(length / 3.6));
    for (let n = i === 1 ? 0 : 1; n <= panels; n++) {
      const t = n / panels;
      rail(perimeter, 'Dark perimeter post', pole, point(t,.16), point(t,spec.height_m), .08,.08);
    }
    for (const ht of [.30,spec.height_m - .07]) {
      rail(perimeter, 'Dark perimeter mesh support', fence, point(0, ht), point(1, ht), .028,.028);
    }
    for (let n = 0; n < Math.ceil(length / .95); n++) {
      const segments = Math.ceil(length / .95);
      const y = .19 + spec.curb_height_m / 2;
      rail(perimeter, 'Low concrete sand curb', curb, point(n/segments,y), point((n+1)/segments,y),
        spec.curb_height_m, spec.curb_width_m);
    }
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(length, spec.height_m - .34),
      new THREE.MeshStandardMaterial({ color: 0x344638, side: THREE.DoubleSide, opacity: .082,
        transparent: true, depthWrite: false, roughness: .9 }),
    );
    backing.name = 'Burns · thin black perimeter mesh';
    backing.userData.walkBlocker = true;
    backing.position.set(...point(.5, (spec.height_m + .24) / 2));
    backing.rotation.y = -Math.atan2(bz - az, bx - ax);
    perimeter.add(backing);
  }
  const foliage = tintRing(spec.planting_ring_xz_m, [], terrain, .13, planting, 'Burns · ground cover along court edge');
  setGroundUV(foliage.geometry);
  perimeter.add(foliage);
  const hedge = new THREE.IcosahedronGeometry(1,1);
  const counts = line.slice(1).map(([x,z],i)=>Math.ceil(Math.hypot(x-line[i][0],z-line[i][1])/.75));
  const leaves = new THREE.InstancedMesh(hedge, surface(0x6c7d49), counts.reduce((sum,n)=>sum+n,0));
  leaves.name = 'Burns · trimmed low court hedge';
  leaves.receiveShadow = true;
  const middle = new THREE.Object3D();
  let count = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax,az]=line[i-1], [bx,bz]=line[i];
    const length=Math.hypot(bx-ax,bz-az);
    const dx=(bz-az)/length * -.42, dz=(ax-bx)/length * -.42;
    const parts = counts[i - 1];
    for (let n=0;n<parts;n++) {
      const x=THREE.MathUtils.lerp(ax,bx,(n+.50)/parts)+dx;
      const z=THREE.MathUtils.lerp(az,bz,(n+.50)/parts)+dz;
      middle.position.set(x,terrain.heightAt(x,z)+.22,z);
      middle.scale.set(.41,.22,.47);
      middle.updateMatrix();
      leaves.setMatrixAt(count++,middle.matrix);
    }
  }
  leaves.count=count;
  perimeter.add(leaves);
  batchFieldFixtures(perimeter);
}

export function addSandVolleyball(group, terrain, spec) {
  const sand = groundMaterial('sand'), tape = surface(0x425f77);
  const postPad = surface(0x4d829e);
  for (const outline of spec.sand_areas_xz_m) {
    const court = tintRing(outline, [], terrain, .21, sand, spec.sand_name ?? 'Burns · beach volleyball sand');
    setGroundUV(court.geometry);
    group.add(court);
  }
  if (spec.enclosure) addVolleyballEnclosure(group, terrain, spec.enclosure);
  const courtGroup = new THREE.Group();
  courtGroup.name = spec.label;
  group.add(courtGroup);
  for (const court of spec.courts) {
    const [x, z] = court.center_xz_m;
    const heading = THREE.MathUtils.degToRad(court.long_axis_degrees);
    const point = (along, across) => [
      x + Math.sin(heading) * along + Math.cos(heading) * across,
      z - Math.cos(heading) * along + Math.sin(heading) * across,
    ];
    const perimeter = [[-8, -4], [8, -4], [8, 4], [-8, 4], [-8, -4]].map(([u, v]) => point(u, v));
    projectedLine(courtGroup, terrain, perimeter, 0.067, 0.254, tape, 'Beach volleyball boundary tape');
    const fixture = (across, lift) => {
      const [u, v] = point(0, across);
      return [u, terrain.heightAt(u, v) + lift, v];
    };
    for (const across of [-4.8, 4.8]) {
      rail(courtGroup, 'Beach volleyball net post', tape, fixture(across, 0.21), fixture(across, 2.65), 0.14, 0.14);
      rail(courtGroup, 'Beach volleyball blue post pad', postPad, fixture(across, .26), fixture(across, 1.73), .21, .21);
    }
    for (let row = 0; row <= 7; row++) {
      rail(courtGroup, 'Beach volleyball net mesh', row ? dark : white,
        fixture(-4.41, 2.58 - row * 0.109), fixture(4.41, 2.58 - row * 0.109), row ? 0.009 : 0.048, 0.016);
    }
    for (let i = 0; i <= 40; i++) {
      const x = -4.41 + i * 8.82 / 40;
      rail(courtGroup, 'Beach volleyball net mesh', dark, fixture(x, 1.82), fixture(x, 2.58), 0.008, 0.008);
    }
  }
  batchFieldFixtures(courtGroup);
}

export function buildSportsFields(terrain, sites, landSurfaces) {
  const group = new THREE.Group();
  group.name = 'Campus playing fields and courts';
  const drollinger = sites.drollinger && landSurfaces.find(({ id }) => id === sites.drollinger.id);
  if (drollinger) drollingerField(group, terrain, sites.drollinger, drollinger);
  if (sites.sand_volleyball) addSandVolleyball(group, terrain, sites.sand_volleyball);
  soccerField(group, terrain, sites.sullivan);
  for (const field of sites.diamonds) diamondField(group, terrain, field);
  for (const stand of sites.stands) addOutdoorBleachers(group, terrain, stand);
  for (const wall of sites.walls) fieldWall(group, terrain, wall);
  for (const fence of sites.stadium_fences ?? []) stadiumFence(group, terrain, fence);
  floodlights(group, terrain, sites.floodlights);
  batchFieldFixtures(group);
  return group;
}

export function buildEastParking(terrain, layout) {
  const group = new THREE.Group();
  group.name = layout.label;
  const [west, north, east, south] = layout.bounds_xz_m;
  const asphalt = groundMaterial('asphalt', 0x878075), curb = surface(0xbab7a9), gray = surface(0xa0a39c);
  group.add(tintRing([[west, north], [east, north], [east, south], [west, south]], [], terrain,
    0.20, asphalt, 'Lot F · continuous asphalt'));
  const stripes = [];
  const stalls = [];
  for (const [r, { x, length_m: depth, spaces, read_from_paint }] of layout.rows.entries()) {
    for (const [run, [a, b, count = Math.round((b - a) / 2.71)]] of spaces.entries()) {
      if (count < 1) continue;
      const dividers = Array.from({ length: count + 1 }, (_, i) => {
        const z = THREE.MathUtils.lerp(a, b, i / count);
        const inTreeIsland = (layout.tree_islands_xz_m ?? []).some(([cx, cz, , length]) =>
          Math.sign(depth) === 1 && Math.abs(z - cz) < length / 2 && Math.abs(x - cx) < 3);
        if (inTreeIsland) return null;
        for (const line of [z - .095, z + .095]) {
          drapedStrip(stripes, [x, line], [x + depth, line], .077, terrain, .24);
        }
        return [[x, z], [x + depth, z]];
      });
      // campus_stalls.py names the others by their place, so that a redrawn row never reuses an old name
      if (!read_from_paint) stalls.push(...stallBands(dividers, `row-${r + 1}-run-${run + 1}`));
    }
  }
  const striped = curve(stripes, white, 'Lot F · perpendicular white parking stripes');
  indexParkingPaint(striped, 'lot-f-parking', layout.source_ids, stalls, 'lot-f');
  group.add(striped);
  const curbZ = [];
  drapedStrip(curbZ, [layout.wall_x_m - 0.19, north], [layout.wall_x_m - 0.19, south], 0.21, terrain, 0.273);
  group.add(curve(curbZ, curb, 'Lot F · concrete parking curb'));
  const islandSoil = surface(0x655e4c);
  for (const [x, z, width, length] of layout.tree_islands_xz_m ?? []) {
    const ring = Array.from({ length: 16 }, (_, i) => {
      const angle = i * Math.PI / 8;
      return [x + width / 2 * Math.cos(angle), z + length / 2 * Math.sin(angle)];
    });
    group.add(tintRing(ring, [], terrain, 0.285, islandSoil, 'Lot F · planted island'));
    projectedLine(group, terrain, [...ring, ring[0]], 0.14, 0.32, curb, 'Lot F · island curb');
  }
  const wall = [[layout.wall_x_m, north], [layout.wall_x_m, layout.south_wall_z_m], [west, layout.south_wall_z_m]];
  for (let i = 1; i < wall.length; i++) {
    const [a, b] = wall.slice(i - 1, i + 1);
    const segments = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5);
    for (let j = 0; j < segments; j++) {
      const at = (n) => {
        const t = n / segments;
        const x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[1], b[1], t);
        return [x, terrain.heightAt(x, z) + 0.88, z];
      };
      rail(group, 'Lot F · existing perimeter wall', gray, at(j), at(j + 1), 1.69, 0.15);
    }
  }
  if (typeof document !== 'undefined') {
    const x = (west + east) / 2, z = layout.south_wall_z_m - 0.088;
    const sign = signLettering(['LOT F', 'NO THRU TRAFFIC'], 4.5, 0.69, { color: '#5c5e54' });
    sign.position.set(x, terrain.heightAt(x, z) + 1.13, z);
    sign.rotation.y = Math.PI;
    sign.name = 'Lot F · No Thru Traffic';
    group.add(sign);
  }
  return group;
}
