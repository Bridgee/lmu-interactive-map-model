import * as THREE from './vendor/three/three.module.min.js';
import { EYE_HEIGHT, WALK_SPEED, buildReferenceShots } from './walk.js?v=outdoor-walks';

const wall = new THREE.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.85 });
const glass = new THREE.MeshStandardMaterial({ color: 0x4a6575, roughness: 0.31, metalness: 0.12 });
glass.userData.windowLight = true;
const shade = new THREE.MeshStandardMaterial({ color: 0x794e44, roughness: 0.87 });
const mullion = new THREE.MeshStandardMaterial({ color: 0xb9b8af, roughness: 0.76 });
const roofGlass = new THREE.MeshStandardMaterial({ color: 0x697985, roughness: 0.78, metalness: 0.02 });
const roofFrame = new THREE.MeshStandardMaterial({ color: 0xa6a9a4, roughness: 0.84 });
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);

const concrete = new THREE.MeshStandardMaterial({ color: 0xd0d0c8, roughness: 0.90 });
const stone = new THREE.MeshStandardMaterial({ color: 0xd9cdb6, roughness: 0.92 });
const joint = new THREE.MeshStandardMaterial({ color: 0xa79a84, roughness: 0.95 });
const frame = new THREE.MeshStandardMaterial({ color: 0x4b4a48, roughness: 0.6, metalness: 0.25 });
const soffit = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.9, emissive: 0xf0eee8, emissiveIntensity: 0.16, side: THREE.DoubleSide });

// The ground floor stands back under the upper floors, and the entry is a deep recess
export function hannonLowerFootprint(ring, settings) {
  const { replace_vertex_range: [first, last], ground_outline_xz_m: recess } = settings.entry_recess;
  const [cx, cz] = settings.round_center_xz_m, [from, to] = settings.curved_vertex_range;
  const inset = ring.map(([x, z], i) => {
    if (i < from || i > to) return [x, z];
    const f = 1 - settings.ground_inset_m / Math.hypot(x - cx, z - cz);
    return [cx + (x - cx) * f, cz + (z - cz) * f];
  });
  return [...inset.slice(0, first), ...recess, ...inset.slice(last + 1)];
}

// The mapped outline includes a canopy one storey high. The floors above it follow the circle
export function hannonUpperFootprint(ring, settings) {
  const [cx, cz] = settings.round_center_xz_m, [first, last] = settings.canopy_vertices;
  const polar = (i) => [Math.atan2(ring[i][1] - cz, ring[i][0] - cx), Math.hypot(ring[i][0] - cx, ring[i][1] - cz)];
  const [a, r] = polar(first), [b, s] = polar(last + 1);
  return ring.map((point, i) => {
    if (i <= first || i > last) return point;
    const f = (i - first) / (last + 1 - first), angle = a + (b - a) * f, radius = r + (s - r) * f;
    return [cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius];
  });
}

export function hannonRoofProfile(settings, terrain, base, fallbackHeight) {
  const wing = settings.square_wing;
  if (!wing) return { deck: fallbackHeight - settings.roof_light_rise_m, top: fallbackHeight };
  return { deck: wing.main_roof_elevation_m - terrain.referenceElevation - base,
    top: wing.skylight_top_elevation_m - terrain.referenceElevation - base };
}

export function buildHannonFacade(feature, settings, groundHeight, terrain, base, roof) {
  const group = new THREE.Group();
  group.name = 'Hannon Library · curved and square wing façades';
  const outline = hannonUpperFootprint(feature.footprint_xz_m, settings);
  const [centerX, centerZ] = settings.round_center_xz_m;
  const [first, last] = settings.curved_vertex_range;
  const { top, deck } = roof;
  const instances = new Map();
  const pose = new THREE.Object3D();
  function box(surface, x, y, z, w, h, d, yaw = 0) {
    if (!instances.has(surface)) instances.set(surface, []);
    pose.position.set(x, y, z);
    pose.rotation.y = yaw;
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    instances.get(surface).push(pose.matrix.clone());
  }

  for (let i = first; i < last; i++) {
    const [ax, az] = outline[i];
    const [bx, bz] = outline[i + 1];
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    const width = Math.hypot(bx - ax, bz - az);
    const yaw = -Math.atan2(bz - az, bx - ax);
    const radius = Math.hypot(x - centerX, z - centerZ);
    const nx = (x - centerX) / radius;
    const nz = (z - centerZ) / radius;
    const bayX = x + 0.06 * nx;
    const bayZ = z + 0.06 * nz;
    for (const y of [groundHeight + 1.85, groundHeight + 6.03]) {
      box(glass, bayX, y, bayZ, width - 0.035, 3.14, 0.09, yaw);
      const shaded = i >= settings.shade_vertex_range[0] && i < settings.shade_vertex_range[1];
      const along = (f) => [bayX + f * (bx - ax), bayZ + f * (bz - az)];
      for (const f of [-1/3, 0, 1/3]) {
        const [u, w] = along(f);
        box(mullion, u + nx * 0.05, y, w + nz * 0.05, 0.065, 3.14, 0.09, yaw);
      }
      box(wall, bayX + nx * 0.14, y + 2.0, bayZ + nz * 0.14, width + 0.02, 0.82, 0.29, yaw);
      for (const rail of shaded ? [-1.29, 1.30] : [-1.29, -0.95, 0.72, 1.01, 1.30]) {
        box(mullion, bayX + nx * 0.14, y + rail, bayZ + nz * 0.14, width, 0.071, 0.17, yaw);
      }
      if (shaded) for (const f of [-0.25, 0.25]) {
        const [u, w] = along(f);
        box(shade, u + nx * 0.39, y, w + nz * 0.39, 0.11, 3.05, 0.78, yaw);
      }
      if (i === settings.shade_vertex_range[0] || i === settings.shade_vertex_range[1] || (!shaded && (i - first) % 4 === 0)) {
        const [u, w] = along(-0.5);
        box(wall, u + nx * 0.22, y, w + nz * 0.22, 0.36, 3.2, 0.5, yaw);
      }
    }
  }

  const wing = settings.square_wing;
  if (wing) {
    const reveal = new THREE.MeshStandardMaterial({ color: 0x8f928e, roughness: 0.78, side:THREE.DoubleSide });
    const revealVertices=[];
    const addRevealQuad=(point,a,b,c,d)=>revealVertices.push(...point(...a),...point(...b),...point(...c),...point(...a),...point(...c),...point(...d));
    for (const side of ['east', 'north', 'south']) {
      const [a, b] = wing[side + '_edge_vertices'].map((i) => outline[i]);
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const lineLength = Math.hypot(dx, dz), yaw = -Math.atan2(dz, dx);
      const nx = -dz / lineLength, nz = dx / lineLength;
      const point = (metres,y,out) => [a[0]+dx*metres/lineLength+nx*out,y,a[1]+dz*metres/lineLength+nz*out];
      const at = (material, metres, y, w, h, d, out) => {
        const [x,,z] = point(metres,y,out);
        box(material,x,y,z,w,h,d,yaw);
      };
      const count = side === 'south' ? 2 : 9;
      const corner = side === 'east' ? 2.42 : side === 'south' ? 1.68 : 0;
      const bay = (lineLength - corner) / count;
      const grade = terrain.heightAt((a[0] + b[0]) / 2 + nx * 0.2, (a[1] + b[1]) / 2 + nz * 0.2) - base;
      for (const level of [0, 1, 2]) {
        const y = grade + 2.10 + level * 4.12;
        const sill = y - 1.25, span = level ? 2.38 : 2.67;
        for (let i = 0; i < count; i++) {
          const p = (i + 0.5) * bay + (side === 'east' ? corner : 0);
          const w = bay * (side === 'south' ? 0.62 : 0.67);
          at(glass, p, y, w, span, 0.091, 0.048);
          const half=w/2, bottom=y-span/2, high=y+span/2, outside=.251;
          for (const f of [-1,1]) {
            const inner=p+f*(half-.021), outer=p+f*(half+.13);
            addRevealQuad(point,[inner,bottom,.105],[outer,bottom-.045,outside],
              [outer,high+.073,outside],[inner,high,.105]);
            at(mullion,p+f*(half-.045),y,.047,span-.042,.065,.103);
          }
          addRevealQuad(point,[p-half,high,.105],[p+half,high,.105],
            [p+half+.13,high+.073,outside],[p-half-.13,high+.073,outside]);
          at(concrete,p,high+.10,w+.27,.055,.123,.198);
          at(mullion,p,bottom+.022,w+.11,.068,.27,.11);
          at(mullion,p,sill+.634,w-.08,.049,.042,.106);
        }
        at(concrete, lineLength / 2, y + 1.76, lineLength, 0.055, 0.11, 0.055);
        if (corner) {
          const middle = side === 'east' ? corner / 2 : lineLength - corner / 2;
          at(glass, middle, y + 0.14, corner - 0.032, 4.12, 0.091, 0.085);
          at(mullion, middle, y + 1.82, corner + 0.035, 0.076, 0.16, 0.14);
          at(mullion, middle + corner * 0.16, y + 0.14, 0.057, 4.16, 0.11, 0.13);
        }
      }
      at(concrete, lineLength / 2, deck - 0.22, lineLength, 0.37, 0.22, 0.07);
    }
    const revealGeometry=new THREE.BufferGeometry();
    revealGeometry.setAttribute('position',new THREE.Float32BufferAttribute(revealVertices,3));
    revealGeometry.computeVertexNormals();
    const recesses=new THREE.Mesh(revealGeometry,reveal);
    recesses.name='Hannon Library · square-wing angled window reveals';
    recesses.castShadow=recesses.receiveShadow=true;
    group.add(recesses);
    const shrubGeometry = new THREE.IcosahedronGeometry(1,1);
    const shrubColor = new THREE.MeshStandardMaterial({ color:0xffffff,roughness:.95 });
    const shrubRow = new THREE.InstancedMesh(shrubGeometry,shrubColor,19*6);
    shrubRow.name = 'Hannon Library · overlapping gray-green shrubs at the east facade';
    const greens=[0x626d57,0x76816c,0x8c977e,0x6f7b64].map(color=>new THREE.Color(color));
    for(let i=0;i<19;i++) {
      const z=-139.75-i*1.40, x=-409.23+Math.sin(i*3.8)*.16;
      const grade=terrain.heightAt(x,z)-base;
      for(let j=0;j<6;j++) {
        const angle=j*2.399+i*.83;
        const tall=j>2 ? .11 : .27;
        pose.position.set(x+.24*Math.cos(angle),grade+.32+j*.11,z+.41*Math.sin(angle));
        pose.rotation.set(-.14*Math.cos(angle),angle,.16*Math.sin(angle));
        pose.scale.set(.35,tall+.15,.35);
        pose.updateMatrix();
        shrubRow.setMatrixAt(i*6+j,pose.matrix);
        shrubRow.setColorAt(i*6+j,greens[(i+j)%greens.length]);
      }
    }
    pose.rotation.set(0,0,0);
    shrubRow.castShadow = shrubRow.receiveShadow = true;
    group.add(shrubRow);
  }

  const { xz_m: [doorX, doorZ], width_m: width } = settings.entry_door;
  const lower = hannonLowerFootprint(feature.footprint_xz_m, settings);
  const recess = settings.entry_recess.ground_outline_xz_m;
  const gradeAt = (x, z) => terrain ? terrain.heightAt(x, z) - base : 0;
  // A glazed front between two points of the ground floor, dark frames about every 1.3 m
  function storefront(a, b, material = glass, spacing = 1.3, name = '') {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    const yaw = -Math.atan2(dz, dx), nx = -dz, nz = dx, count = Math.max(1, Math.round(length / spacing));
    const low = Math.min(gradeAt(a[0] + nx, a[1] + nz), gradeAt(b[0] + nx, b[1] + nz)) - 0.05, high = groundHeight - 0.34;
    const at = (material, metres, y, w, h, d, out) => box(material, a[0] + dx * metres + nx * out, y, a[1] + dz * metres + nz * out, w, h, d, yaw);
    if (name) {
      const doors = new THREE.Mesh(boxGeometry, material);
      doors.position.set((a[0] + b[0]) / 2 + nx * 0.05, (low + high) / 2, (a[1] + b[1]) / 2 + nz * 0.05);
      doors.scale.set(length, high - low, 0.06);
      doors.rotation.y = yaw;
      doors.name = name;
      group.add(doors);
    } else at(material, length / 2, (low + high) / 2, length, high - low, 0.06, 0.05);
    for (let k = 0; k <= count; k++) at(frame, k * length / count, (low + high) / 2, 0.075, high - low, 0.14, 0.08);
    for (const y of [low + 0.16, high - 0.04]) at(frame, length / 2, y, length, 0.08, 0.13, 0.08);
  }
  const facing = (a, b) => (a[0] - centerX) * -(b[1] - a[1]) + (a[1] - centerZ) * (b[0] - a[0]) > 0 ? [a, b] : [b, a];
  const { replace_vertex_range: [open, close] } = settings.entry_recess;
  for (let i = first; i < open - 1; i++) storefront(...facing(lower[i], lower[i + 1]));
  for (let i = open + recess.length; i < lower.length - 1; i++) storefront(...facing(lower[i], lower[i + 1]));
  storefront([doorX - width / 2, doorZ], [doorX + width / 2, doorZ], glass, width / 4, 'Hannon Library · main entrance doors');
  const { xz_m: [sideX, sideZ], width_m: sideWidth } = settings.side_door;
  storefront([sideX - sideWidth / 2, sideZ], [sideX + sideWidth / 2, sideZ], glass, sideWidth / 2, 'Hannon Library · glazed side door');
  // Pale stone on the west side of the recess, laid in level courses, with its end facing the lawn
  const [front, back] = recess, wallLow = gradeAt(front[0] + 1, front[1]) - 0.1, wallTall = groundHeight - wallLow;
  box(stone, front[0] - 0.55, wallLow + wallTall / 2, (front[1] + back[1]) / 2, 1.3, wallTall, front[1] - back[1] + 0.3);
  for (let y = wallLow + 0.6; y < groundHeight - 0.2; y += 0.6) box(joint, front[0] - 0.55, y, (front[1] + back[1]) / 2, 1.31, 0.014, front[1] - back[1] + 0.31);
  // The flat canopy over the west half of the entry
  const [near, far] = settings.canopy_vertices.map((i) => feature.footprint_xz_m[i]);
  const edge = feature.footprint_xz_m[settings.canopy_vertices[0] + 1][1];
  const canopy = new THREE.Mesh(boxGeometry, wall);
  canopy.name = 'Hannon Library · flat entry canopy';
  canopy.position.set((near[0] + far[0]) / 2, groundHeight - 0.02, (edge + near[1] - 3) / 2);
  canopy.scale.set(Math.abs(far[0] - near[0]), 0.46, edge - near[1] + 3);
  canopy.castShadow = canopy.receiveShadow = true;
  group.add(canopy);
  const under = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)))).rotateX(Math.PI / 2), soffit);
  under.name = 'Hannon Library · underside of the overhang';
  under.position.y = groundHeight - 0.012;
  group.add(under);
  if (terrain && settings.entry_paving) group.add(entryPaving(settings.entry_paving.footprint_xz_m, terrain, base));
  const column = new THREE.CylinderGeometry(0.32, 0.34, groundHeight, 14);
  for (const [px, pz] of settings.column_xz_m) {
    const mesh = new THREE.Mesh(column, wall);
    mesh.position.set(px, groundHeight / 2, pz);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const { xz_m: [sx, sz], width_m: w, depth_m: d } = settings.skylight;
  // Keep the visible planes physically apart. The previous curb and
  // glazing shared the same upper plane and competed in the depth buffer.
  const skylight = new THREE.Group();
  skylight.name = 'Hannon Library · central skylight';
  group.add(skylight);
  function roofPart(name, material, x, y, z, width, height, depth) {
    const part = new THREE.Mesh(boxGeometry, material);
    part.name = name;
    part.position.set(x, y, z);
    part.scale.set(width, height, depth);
    part.castShadow = part.receiveShadow = true;
    skylight.add(part);
  }
  roofPart('Skylight curb below glazing', mullion, sx, (deck + top - .14) / 2, sz, w, top - deck - .14, d);
  roofPart('Matte skylight glazing', roofGlass, sx, top - .089, sz, w - 1.48, .076, d - 1.48);
  for (const offset of [-1, 1]) {
    roofPart('Skylight lengthwise frame', roofFrame, sx + offset * (w / 2 - .37), top - .068, sz, .74, .136, d);
    roofPart('Skylight crosswise frame', roofFrame, sx, top - .068, sz + offset * (d / 2 - .37), w - 1.48, .136, .74);
  }
  for (const offset of [-.25, 0, .25]) {
    roofPart('Skylight glass divider', roofFrame, sx + w * offset, top - .023, sz, .093, .046, d - 1.48);
  }

  for (const [surface, matrices] of instances) {
    const mesh = new THREE.InstancedMesh(boxGeometry, surface, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// Dark stone slabs under the overhang, draped on the ground, with fine joints
function entryPaving(ring, terrain, base) {
  const surface = new THREE.Group(), slabs = [[], []], rows = 1.2, columns = 0.9;
  surface.name = 'Hannon Library · dark stone paving at the entry';
  const [west, east] = [Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([x]) => x))];
  const [north, south] = [Math.min(...ring.map(([, z]) => z)), Math.max(...ring.map(([, z]) => z))];
  const back = (x) => x < ring[3][0] ? north : ring[2][1];
  for (let x = west, i = 0; x < east - 0.01; x += rows, i++) {
    const right = Math.min(x + rows, east);
    for (let z = south, j = 0; z > back((x + right) / 2) + 0.01; z -= columns, j++) {
      const top = Math.max(z - columns, back((x + right) / 2)), y = (u, v) => terrain.heightAt(u, v) - base + 0.165;
      const [a, b, c, d] = [[x + .006, z - .006], [right - .006, z - .006], [right - .006, top + .006], [x + .006, top + .006]];
      for (const [u, v] of [a, b, c, a, c, d]) slabs[(i * 7 + j * 3) % 5 > 2 ? 1 : 0].push(u, y(u, v), v);
    }
  }
  [0x6d6c69, 0x757470].forEach((color, k) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(slabs[k], 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.93 }));
    mesh.name = 'Dark stone slabs';
    mesh.receiveShadow = true;
    surface.add(mesh);
  });
  return surface;
}

export function buildHannonArrivalWalk(mappedRoute, terrain, stations, settings, walkHeight) {
  const points = [];
  const distances = [];
  let total = 0;
  const approach = [...mappedRoute.points, ...settings.arrival_extension.xz_m];
  for (let index = 0; index < approach.length - 1; index++) {
    const [start, end] = approach.slice(index, index + 2);
    const metres = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const divisions = Math.ceil(metres / 0.5);
    for (let sample = index === 0 ? 0 : 1; sample <= divisions; sample++) {
      const f = sample / divisions;
      const x = THREE.MathUtils.lerp(start[0], end[0], f);
      const z = THREE.MathUtils.lerp(start[1], end[1], f);
      const way = mappedRoute.edges[index]?.way;
      const surface = way === settings.entry_steps?.way_id && walkHeight
        ? walkHeight(way, x, z) : terrain.heightAt(x, z);
      points.push(new THREE.Vector3(x, surface + EYE_HEIGHT, z));
      distances.push(total + f * metres);
    }
    total += metres;
  }
  function at(distance, out) {
    const clamped = THREE.MathUtils.clamp(distance, 0, total);
    const index = distances.findIndex((value, i) => i > 0 && clamped <= value);
    const fraction = (clamped - distances[index - 1]) / (distances[index] - distances[index - 1]);
    return out.lerpVectors(points[index - 1], points[index], fraction);
  }
  function stageAt(distance) {
    if (distance >= total - 0.1) return 'Hannon Library · outside the entrance';
    if (distance < mappedRoute.edges[0].metres) return 'Lawton Plaza · library approach';
    if (distance < mappedRoute.metres - mappedRoute.edges.at(-1).metres) return 'Hannon Library · mapped stair approach';
    return 'Hannon Library · under the canopy';
  }

  const shots = buildReferenceShots(stations, 'hannon', (_, x, z) => terrain.heightAt(x, z));
  const [endX, endZ] = approach.at(-1);
  const [prevX, prevZ] = approach.at(-2);
  const [doorX, doorZ] = settings.entry_door.xz_m;
  const change = Math.atan2(doorX - endX, doorZ - endZ) - Math.atan2(endX - prevX, endZ - prevZ);
  const offset = Math.atan2(Math.sin(change), Math.cos(change));
  const headingBias = (metres) => offset * THREE.MathUtils.smoothstep(metres, total - 3.5, total);
  return { points, distances, shots, length: total, duration: total / WALK_SPEED, at, stageAt, headingBias };
}
