import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';

const cube = new THREE.BoxGeometry(1, 1, 1);
const material = (color, roughness = 0.91) => new THREE.MeshStandardMaterial({ color, roughness });
const cream = material(0xe5dfd1);
const redTile = material(0x9b6041);
const stone = material(0xc3ae8e);
const frame = material(0x615d53, 0.65);
const window = material(0x526574, 0.46);
window.userData.windowLight = true;
const palmPier = material(0xece9df, .88);
const palmSpandrel = material(0xdbd6c8, .93);
const palmBase = material(0xb0a48c, .98);
const palmReveal = material(0xc1bbab, .86);
const palmGlazing = material(0x4f6474, .37);
const palmGlazingLight = material(0x5e7280, .42);
palmGlazing.userData.windowLight = palmGlazingLight.userData.windowLight = true;

const aggregate = new Uint8Array(64 * 64);
let grain = 18381;
for (let i = 0; i < aggregate.length; i++) {
  grain = (Math.imul(grain, 1664525) + 1013904223) >>> 0;
  aggregate[i] = 70 + (grain >>> 25);
}
const aggregateMap = new THREE.DataTexture(aggregate, 64, 64, THREE.RedFormat);
aggregateMap.magFilter = THREE.LinearFilter;
aggregateMap.minFilter = THREE.LinearMipmapLinearFilter;
aggregateMap.generateMipmaps = true;
aggregateMap.needsUpdate = true;
palmBase.bumpMap = aggregateMap;
palmBase.bumpScale = .027;

const metal = material(0x343d39, 0.68);
const lamp = material(0xeee2bf, 0.55);
lamp.emissive.setHex(0xcbb077);
lamp.userData.nightGlow = true;
const awning = material(0xbc562d);
const roofTile = new THREE.MeshStandardMaterial({ color: 0x99594a, roughness: .95, side: THREE.DoubleSide });
const gable = new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: .9, side: THREE.DoubleSide });
const ground = new THREE.MeshStandardMaterial({ color: 0xd0c5af, roughness: 0.96, side: THREE.DoubleSide });
const gravel = new THREE.MeshStandardMaterial({ color: 0xb3a88d, roughness: 1, side: THREE.DoubleSide });
const shrubs = material(0xffffff, 1);
const shrubGeometry = new THREE.IcosahedronGeometry(1, 1);
const red = new THREE.MeshStandardMaterial({ color: 0xa13e32, roughness: 0.96, side: THREE.DoubleSide });

function addBox(group, finish, x, y, z, w, h, d) {
  const part = new THREE.Mesh(cube, finish);
  part.position.set(x, y, z);
  part.scale.set(w, h, d);
  part.castShadow = part.receiveShadow = true;
  group.add(part);
  return part;
}

function within(x, z, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [[a, b], [c, d]] = [ring[i - 1], ring[i]];
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside;
  }
  return inside;
}

function addPalmBay(panel, bay) {
  const { t, length, bayWidth, floor, cap, localGround, rows, flush, end, tan, door } = bay;
  const pier = tan ? palmBase : palmPier, spandrel = tan ? palmBase : palmSpandrel;
  if (cap - localGround < 1.5) return;
  const height = cap - floor;
  const firstFloor = floor + height / rows;
  const baseHeight = firstFloor - .38 - localGround;
  if (baseHeight > .18) {
    panel(palmBase, t, localGround + baseHeight / 2 - .065, bayWidth + .006,
      baseHeight + .13, .092, .042);
  }
  const recess = Math.min(end ? 1.85 : 1.98, bayWidth * .65);
  const glassWidth = recess - .23;
  const revealSide = (bayWidth - recess) / 2;
  const revealOffset = flush ? .141 : .27;
  const baseCap = cap - .15;
  const minimum = Math.max(floor + .12, localGround - .05, localGround + baseHeight);
  for (const side of [-1, 1]) {
    panel(pier, t + side * (recess + revealSide) / (2 * length),
      (minimum + baseCap) / 2, revealSide + .004, baseCap - minimum, .21, revealOffset);
  }
  panel(palmPier, t, cap - .075, bayWidth + .012, .15, .30, revealOffset);
  for (let row = 0; row < rows; row++) {
    const storey = height / rows;
    const center = floor + (row + .53) * storey;
    const glassHeight = Math.min(flush ? 1.38 : 1.63, storey - .54);
    const sash = glassWidth / 2;
    const sill = center - glassHeight / 2;
    if (sill < localGround + .18) continue;
    const head = center + glassHeight / 2;
    if (door && row === 0) {   // recorded-entrances.js draws the doors on this wall
      panel(palmBase, t, (localGround + floor + storey) / 2, bayWidth, floor + storey - localGround, .2, .1);
      continue;
    }
    const bandTop = row === rows - 1 ? baseCap : floor + (row + 1) * storey;
    const bandFoot = row === 0 ? Math.max(localGround, floor + .085) : floor + row * storey;
    const bottomFinish = !row && flush ? palmBase : pier;
    if (sill - bandFoot > .015) {
      panel(bottomFinish, t, (sill + bandFoot) / 2, recess, sill - bandFoot, .135, revealOffset - .026);
    }
    if (bandTop - head > .015) {
      panel(spandrel, t, (bandTop + head) / 2, recess, bandTop - head, .12, revealOffset - .054);
    }
    panel(palmReveal, t, center, recess, glassHeight + .015, .10, .115);
    panel(frame, t, center, glassWidth + .09, glassHeight + .04, .055, .173);
    for (const [side, finish] of [[-1, palmGlazing], [1, palmGlazingLight]]) {
      panel(finish, t + side * (sash / 2 + .012) / length, center, sash - .022, glassHeight - .09, .024, .205);
    }
    panel(frame, t, center, .044, glassHeight - .05, .027, .22);
    panel(frame, t, sill + .19, glassWidth, .032, .026, .22);
    panel(palmReveal, t, sill - .013, recess, .065, .225, revealOffset - .022);
  }
}

function addPalmFeatureWall(panel, length, floor, roof) {
  panel(palmBase, .5, (floor + roof) / 2, length + .01, roof - floor, .23, .185);
  panel(palmPier, .5, roof - .065, length + .045, .13, .30, .23);
  for (const [t, fraction, width, height, lightWidth, lightHeight] of [
    [.34, .75, 2.72, 4.83, .60, 4.18],
    [.74, .47, 4.55, 1.88, 3.9, .52],
    [.21, .36, 1.54, 2.83, .82, 2.25],
  ]) {
    const y = floor + fraction * (roof - floor);
    panel(palmPier, t, y, width, height, .26, .39);
    panel(frame, t, y, lightWidth + .075, lightHeight + .075, .044, .53);
    panel(palmGlazing, t, y, lightWidth, lightHeight, .024, .561);
    if (lightHeight > 2) {
      const count = lightHeight > 4 ? 3 : 2;
      for (let i = 1; i < count; i++) panel(frame, t, y + (i / count - .5) * lightHeight,
        lightWidth, .034, .02, .576);
    }
  }
}

function addHousingFacade(group, feature, layout, base, terrain, y) {
  const outline = feature.footprint_xz_m;
  const palm = layout.kind === 'palm';
  const portalFront = layout.tower ? Math.min(...outline.map(([x]) => x)) : null;
  const groundLevel = y(layout.median_perimeter_ground_m);
  const finishes = palm
    ? [palmPier, palmSpandrel, palmBase, palmReveal, palmGlazing, palmGlazingLight, frame]
    : [cream, frame, window];
  const faces = new Map(finishes.map((finish) => [finish, []]));
  const fixture = new THREE.Object3D();
  const sign = Math.sign(outline.slice(1).reduce((sum, [x, z], i) => sum + outline[i][0] * z - x * outline[i][1], 0));

  for (let i = 1; i < outline.length; i++) {
    const [x, z] = outline[i - 1];
    const [dx, dz] = [outline[i][0] - x, outline[i][1] - z];
    const length = Math.hypot(dx, dz);
    if (length < 2.75) continue;
    // The belvedere assembly supplies the centered glazing on this wall.
    if (portalFront !== null && Math.abs(x - portalFront) < .04 && Math.abs(dx) < .04) continue;
    const normalX = sign * dz / length;
    const normalZ = -sign * dx / length;
    fixture.rotation.y = -Math.atan2(dz, dx);
    function panel(finish, t, level, width, height, depth, offset) {
      fixture.position.set(x + dx * t + normalX * offset, level, z + dz * t + normalZ * offset);
      fixture.scale.set(width, height, depth);
      fixture.updateMatrix();
      faces.get(finish).push(fixture.matrix.clone());
    }
    const bayWidthTarget = palm ? 3.36 : 3.95;
    const bayCount = Math.max(1, Math.round(length / bayWidthTarget));
    const recessedReturn = palm && length < 7;
    const accentWall = layout.framed_wall_segment === i - 1;
    const bayWidth = length / bayCount;
    for (let bay = 0; bay < bayCount; bay++) {
      const t = (bay + 0.5) / bayCount;
      const localGround = terrain.heightAt(x + dx * t, z + dz * t) - base;
      const zone = layout.roof_zones.findLast(({ ring_xz_m: ring }) =>
        within(x + dx * t - normalX * 0.19, z + dz * t - normalZ * 0.19, ring));
      const cap = y(zone?.roof_elevation_m ?? layout.roof_elevation_m);
      if (palm) {
        if (accentWall) {
          const ground = terrain.heightAt(x + dx * .5, z + dz * .5) - base;
          addPalmFeatureWall(panel, length, ground - .11, cap);
          break;
        }
        // Use the lower three-storey elevation only where its LiDAR roof reaches the perimeter.
        const rows = layout.low_roof_storeys && !zone ? layout.low_roof_storeys : 4;
        const floor = Math.max(groundLevel - .32, localGround - .95);
        addPalmBay(panel, {
          t, length, bayWidth, floor, cap, localGround, rows,
          flush: recessedReturn, end: bayCount === 1,
          tan: layout.tan_walls?.some((wall) => wall.segment === i - 1 && t * length > (wall.from_m ?? 0) && t * length < (wall.to_m ?? length)),
          door: layout.door_walls?.some((wall) => wall.segment === i - 1 && (t + .5 / bayCount) * length > wall.from_m + .2 && (t - .5 / bayCount) * length < wall.to_m - .2),
        });
        continue;
      }
      const rows = 3;
      const width = Math.min(1.47, bayWidth * .62);
      const floor = Math.max(groundLevel - 0.28, localGround - 1.1);
      panel(cream, t, cap - 0.05, length / bayCount + 0.03, 0.14, 0.21, 0.058);
      for (let level = 0; level < rows; level++) {
        const center = floor + (level + 0.56) * (cap - floor - 0.16) / rows;
        if (center - 0.72 < localGround + 0.25) continue;
        panel(frame, t, center, width + 0.13, 1.45, 0.075, 0.155);
        panel(window, t, center, width, 1.31, 0.036, 0.195);
        panel(frame, t + width * 0.12 / length, center, 0.036, 1.31, 0.024, 0.222);
      }
    }
  }

  for (const [finish, transforms] of faces) {
    if (!transforms.length) continue;
    const batch = new THREE.InstancedMesh(cube, finish, transforms.length);
    transforms.forEach((transform, i) => batch.setMatrixAt(i, transform));
    batch.receiveShadow = true;
    if (palm) {
      batch.name = finish.userData.windowLight ? 'Palm residence · exterior window glazing' : 'Palm residence · cladding and trim';
      batch.castShadow = finish === palmPier || finish === palmBase;
    }
    group.add(batch);
  }
}

function addDohenyBelvedereFace(pavilion, x, z, depth, walls, eaves) {
  const clear = (depth - 0.36) / 3;
  const opening = clear - .28;
  const spring = eaves - .97;
  const half = opening / 2;
  const infill = new THREE.Shape();
  infill.moveTo(-half, 0);
  infill.absarc(0, 0, half, Math.PI, 0, true);
  infill.lineTo(half, eaves - spring);
  infill.lineTo(-half, eaves - spring);
  infill.closePath();
  const lintel = new THREE.ExtrudeGeometry(infill, { depth: .22, bevelEnabled: false, curveSegments: 12 });
  for (const offset of [-clear,0,clear]) {
    const midpoint = z + offset;
    const arch = new THREE.Mesh(lintel, stone);
    arch.name = 'Doheny · curved belvedere opening';
    arch.rotation.y = -Math.PI / 2;
    arch.position.set(x, spring, midpoint);
    arch.castShadow = arch.receiveShadow = true;
    pavilion.add(arch);
    addBox(pavilion, metal, x + .07, walls + .67, midpoint, .055, .054, opening);
    for (let i = 0; i < 7; i++) {
      const zz = midpoint + (i / 6 - .5) * (opening - .065);
      addBox(pavilion, metal, x + .07, walls + .305, zz, .035, .65, .025);
    }
  }
}

function addPalmNorthStair(group, terrain, base, spec) {
  const [west, east] = spec.span_x_m;
  const [north, south] = spec.span_z_m;
  const center = (west + east) / 2;
  const start = terrain.heightAt(center,south) - base + .19;
  const run = south - north - 2 * spec.landing_depth_m;
  const rise = spec.storey_rise_m / 2;
  const flightWidth = (east - west - .25) / 2;
  const stepRun = run / spec.steps_per_flight;
  const stair = new THREE.Group();
  stair.name = 'Palm North · exterior switchback stairs';
  for (let floor = 0; floor < spec.storeys; floor++) {
    const level = start + floor * spec.storey_rise_m;
    for (const sign of [-1, 1]) {
      const x = center - sign * (flightWidth/2 + .11);
      const z = sign < 0 ? south - spec.landing_depth_m : north + spec.landing_depth_m;
      const y = level + (sign > 0 ? rise : 0);
      for (let j = 0; j < spec.steps_per_flight; j++) {
        addBox(stair, frame, x, y + rise * (j+1)/spec.steps_per_flight - .075,
          z + sign * (j+.5) * stepRun, flightWidth, .15, stepRun + .016);
      }
      const edge = x - sign * (flightWidth/2 - .035);
      const line = new THREE.Vector3(0,rise,sign*run);
      const rail = addBox(stair, metal, edge, y + rise/2 + .86, z + sign*run/2, .065, .057, line.length());
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),line.normalize());
      for (const t of [0,.33,.66,1]) addBox(stair, metal, edge, y + rise*t + .44, z + sign*run*t, .054, .88, .054);
    }
    for (const [z,y] of [[north + spec.landing_depth_m/2,level + rise],[south - spec.landing_depth_m/2,level + 2*rise]]) {
      addBox(stair, frame, center, y - .13, z, east-west, .25, spec.landing_depth_m);
      addBox(stair, metal, spec.open_side === 'west' ? west+.055 : east-.055, y + .45, z, .07, .90, spec.landing_depth_m);
    }
  }
  const screenFinish = material(0x65676a);
  for (let i = 0; i <= spec.storeys; i++) {
    const height = start + i * spec.storey_rise_m;
    addBox(stair, screenFinish, center, height + .50, south - .13, east-west, 1.0, .105);
  }
  const fullRise = spec.storeys * spec.storey_rise_m;
  for (const z of [north+.07,south-.10]) addBox(stair, frame, spec.open_side === 'west' ? west+.06 : east-.06, start + fullRise/2, z, .14, fullRise, .13);
  group.add(stair);
}

function addDohenyTower(group, terrain, base, tower, highest, y) {
  const { xz_m: [x, z], width_m: w, depth_m: d } = tower;
  const walls = y(tower.wall_top_m);
  const eaves = y(tower.eaves_m);
  const height = eaves - walls;
  const pavilion = new THREE.Group();
  pavilion.name = 'Doheny Hall · open belvedere';
  addBox(pavilion, cream, x, walls - 0.89, z, w, 2.04, d);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      addBox(pavilion, cream, x + side * (w / 2 - 0.18), walls + height / 2,
        z + (i / 3 - 0.5) * (d - 0.36), 0.46, height, i === 0 || i === 3 ? 0.46 : 0.24);
    }
    for (const t of [-0.16, 0.16]) {
      addBox(pavilion, cream, x + t * w, walls + height / 2, z + side * (d / 2 - 0.18), 0.22, height, 0.43);
    }
  }
  addBox(pavilion, cream, x, eaves - 0.16, z, w + 0.10, 0.36, d + 0.10);
  const hip = new THREE.CylinderGeometry(0.34, 0.76, highest - eaves, 4).rotateY(Math.PI / 4);
  const lid = new THREE.Mesh(hip, redTile);
  lid.scale.set(w, 1, d);
  lid.position.set(x, (highest + eaves) / 2, z);
  lid.castShadow = true;
  pavilion.add(lid);
  addDohenyBelvedereFace(pavilion, x - w / 2 + .19, z, d, walls, eaves);
  const entranceX = -5.48;
  const entranceGround = terrain.heightAt(entranceX, z) - base;
  addBox(pavilion, frame, entranceX, entranceGround + 1.49, z, 0.12, 2.69, 1.92);
  addBox(pavilion, window, entranceX - 0.062, entranceGround + 1.54, z, 0.075, 2.41, 1.69).name = 'Doheny Hall · west entrance doors';
  addBox(pavilion, cream, entranceX - 0.103, entranceGround + 1.55, z, 0.035, 2.42, 0.075);
  addBox(pavilion, frame, entranceX - .11, entranceGround + 2.23, z, .043, .065, 1.70);
  addBox(pavilion, cream, entranceX - .18, entranceGround + 3.03, z, .31, .14, 2.15);
  for (const dz of [-1.34, 1.34]) {
    addBox(pavilion, metal, entranceX - .10, entranceGround + 2.13, z + dz, .15, .28, .18);
  }
  for (const floor of [49.25, 52.50]) {
    const level = y(floor);
    addBox(pavilion, window, entranceX, level + 1.22, z, 0.12, 2.35, 1.56);
    addBox(pavilion, cream, entranceX - 0.35, level + 0.04, z, 0.87, 0.12, 1.81);
    addBox(pavilion, metal, entranceX - 0.77, level + 0.90, z, 0.052, 0.045, 1.74);
    for (const dz of [-0.84, -0.54, -0.26, 0, 0.26, 0.54, 0.84]) {
      addBox(pavilion, metal, entranceX - 0.77, level + 0.49, z + dz, 0.048, 0.83, 0.038);
    }
  }
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), frame);
  clock.rotation.y = -Math.PI / 2;
  clock.position.set(x - w / 2 - 0.014, walls - 0.58, z);
  pavilion.add(clock);
  group.add(pavilion);
}

// Two tiled slopes and their plastered gable ends over a straight ridge
function addTileRoof(group, { ridge_xz_m: [[x, z], [u, v]], half_width_m: half, ridge_elevation_m: ridge, eaves_elevation_m: eaves }, y) {
  const length = Math.hypot(u - x, v - z), [nx, nz] = [-(v - z) / length * half, (u - x) / length * half];
  const top = y(ridge), low = y(eaves), thick = .16;
  const slopes = [], gables = [];
  const quad = (a, b, c, d) => slopes.push(...a, ...b, ...c, ...c, ...b, ...d);
  for (const side of [-1, 1]) {
    const edge = ([px, pz], h) => [px + nx * side, h, pz + nz * side];
    quad([x, top, z], [u, top, v], edge([x, z], low), edge([u, v], low));
    quad(edge([x, z], low), edge([u, v], low), edge([x, z], low - thick), edge([u, v], low - thick));
  }
  for (const [px, pz] of [[x, z], [u, v]]) gables.push(px, top - .02, pz, px + nx, low - .02, pz + nz, px - nx, low - .02, pz - nz);
  for (const [name, points, finish] of [['Doheny Hall · red tile slopes', slopes, roofTile], ['Doheny Hall · gable ends', gables, gable]]) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.computeVertexNormals();
    const mesh = new THREE.Mesh(shape, finish);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function buildEastBuilding(feature, layout, terrain, base, foundation, extrudeFootprint) {
  const group = new THREE.Group();
  group.name = `${feature.name} · roof and exterior`;
  const y = (datum) => datum - terrain.referenceElevation - base;
  const roof = y(layout.roof_elevation_m);
  const top = y(layout.highest_elevation_m);
  const solids = [extrudeFootprint(feature.footprint_xz_m, feature.inner_rings_xz_m ?? [], roof + foundation).translate(0, -foundation, 0)];
  for (const zone of layout.roof_zones) {
    solids.push(extrudeFootprint(zone.ring_xz_m, [], y(zone.roof_elevation_m) - roof + 0.01).translate(0, roof - 0.01, 0));
  }
  if (layout.kind !== 'engineering-roof') addHousingFacade(group, feature, layout, base, terrain, y);
  for (const slope of layout.tile_roofs ?? []) addTileRoof(group, slope, y);
  if (layout.tower) addDohenyTower(group, terrain, base, layout.tower, top, y);
  for (const stair of [layout.exterior_stair, layout.second_stair]) if (stair) addPalmNorthStair(group, terrain, base, stair);
  const color = layout.kind === 'doheny' ? 0xe9e5da : layout.kind === 'palm' ? 0xe8e2d5 : 0xe5e6e1;
  return { geometry: mergeBuildingSolids(solids), group, top, color };
}

function textFace(lines) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 156;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#cdbda3';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#463e32';
  ctx.font = 'bold 27px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, 160, 39 + i * 39));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.86 });
}

export function buildEastQuadGround(terrain, layout, signs, roadMarkings) {
  const group = new THREE.Group();
  group.name = 'Palm Quad · court and street approach';
  const at = ([x, z]) => terrain.heightAt(x, z);
  function surface(name, lines, finish, lift, parent) {
    const positions = [];
    for (const { from_xz_m: a, to_xz_m: b, width_m: w } of lines) drapedStrip(positions, a, b, w, terrain, lift);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.computeVertexNormals();
    const layer = new THREE.Mesh(geom, finish);
    layer.name = name;
    layer.receiveShadow = true;
    parent.add(layer);
  }

  if (!layout.court_detail) surface('Palm Quad paving', layout.court_paving, ground, 0.135, group);
  surface('Palm Quad planting beds', layout.planting_beds, gravel, 0.105, group);
  const shrubCount = layout.planting_beds.reduce((sum, bed) => sum + bed.count, 0);
  const planting = new THREE.InstancedMesh(shrubGeometry, shrubs, shrubCount);
  const clump = new THREE.Object3D();
  const shades = [0x64734f, 0x828d60, 0xa39670, 0x697e65, 0x8c9072].map((color) => new THREE.Color(color));
  let index = 0;
  for (const { from_xz_m: a, to_xz_m: b, width_m: width, count } of layout.planting_beds) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const across = Math.sin(index * 17.31) * width * 0.34;
      const x = a[0] + dx * t + dz * across / length;
      const z = a[1] + dz * t - dx * across / length;
      const size = 0.34 + 0.34 * Math.abs(Math.sin(index * 3.80));
      clump.position.set(x, at([x, z]) + size * 0.50, z);
      clump.rotation.y = index * 1.85;
      clump.scale.set(size * 1.36, size * 0.77, size);
      clump.updateMatrix();
      planting.setMatrixAt(index, clump.matrix);
      planting.setColorAt(index, shades[index % shades.length]);
      index++;
    }
  }
  planting.name = 'Palm Quad · border planting';
  planting.castShadow = planting.receiveShadow = true;
  group.add(planting);
  const curbLengths = [layout.red_curb, layout.red_curb_south].filter(Boolean).flatMap((line) =>
    line.slice(1).map((point, i) => ({ from_xz_m: line[i], to_xz_m: point, width_m: 0.23 })));
  if (curbLengths.length) surface('Ignatian Circle red curb edge', curbLengths, red, 0.186, roadMarkings);
  for (const point of layout.bollards_xz_m) {
    const [x, z] = point;
    addBox(group, metal, x, at(point) + 0.57, z, 0.085, 0.87, 0.085);
  }

  const wayfinding = layout.wayfinding;
  const name = new THREE.Group();
  name.name = 'Doheny and Palm Hall wayfinding';
  const [x, z] = wayfinding.xz_m;
  name.position.set(x, at([x, z]) + wayfinding.height_m / 2, z);
  name.rotation.y = Math.PI - THREE.MathUtils.degToRad(wayfinding.bearing_degrees);
  addBox(name, stone, 0, 0, -0.14, wayfinding.width_m, wayfinding.height_m, 0.28);
  name.add(new THREE.Mesh(new THREE.PlaneGeometry(wayfinding.width_m, wayfinding.height_m), textFace(wayfinding.lines)));
  signs.add(name);
  const umbrella = new THREE.ConeGeometry(1.38, 0.28, 8);
  const tabletop = new THREE.CylinderGeometry(0.68, 0.68, 0.045, 12);
  for (const point of layout.umbrellas_xz_m) {
    const [x, z] = point;
    const height = at(point) + 0.16;
    addBox(group, metal, x, height + 1.1, z, 0.05, 2.2, 0.05);
    const cover = new THREE.Mesh(umbrella, awning);
    cover.name = 'Palm Quad · terracotta shade umbrella';
    cover.position.set(x, height + 2.15, z);
    cover.castShadow = true;
    group.add(cover);
    const table = new THREE.Mesh(tabletop, frame);
    table.position.set(x, height + 0.76, z);
    table.castShadow = true;
    group.add(table);
    for (const dx of [-0.81, 0.81]) {
      addBox(group, frame, x + dx, height + 0.46, z, 0.43, 0.09, 0.47);
      addBox(group, metal, x + dx, height + 0.23, z, 0.30, 0.44, 0.31);
    }
  }
  for (const point of layout.light_posts_xz_m) {
    const [x, z] = point;
    const height = at(point);
    addBox(group, metal, x, height + 1.95, z, 0.102, 3.9, 0.102);
    addBox(group, lamp, x, height + 3.88, z, 0.15, 0.30, 0.15);
  }
  return group;
}
