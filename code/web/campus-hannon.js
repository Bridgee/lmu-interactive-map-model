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

export function hannonLowerFootprint(ring, settings) {
  const { replace_vertex_range: [first, last], ground_outline_xz_m: recess } = settings.entry_recess;
  return [...ring.slice(0, first), ...recess, ...ring.slice(last + 1)];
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
  const outline = feature.footprint_xz_m;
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
      box(mullion, bayX + nx * 0.05, y, bayZ + nz * 0.05, 0.078, 3.14, 0.09, yaw);
      box(wall, bayX + nx * 0.14, y + 2.0, bayZ + nz * 0.14, width + 0.02, 0.82, 0.29, yaw);
      for (const rail of [-1.29, 1.30]) {
        box(mullion, bayX + nx * 0.14, y + rail, bayZ + nz * 0.14, width, 0.071, 0.17, yaw);
      }
      if (i >= settings.shade_vertex_range[0] && i < settings.shade_vertex_range[1]) {
        box(shade, bayX - 0.31 * (bx - ax) + nx * 0.39, y, bayZ - 0.31 * (bz - az) + nz * 0.39,
          0.14, 3.05, 0.78, yaw);
      }
    }
  }

  const wing = settings.square_wing;
  if (wing) {
    const concrete = new THREE.MeshStandardMaterial({ color: 0xd0d0c8, roughness: 0.90 });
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
  box(glass, doorX, 1.46, doorZ + 0.075, width, 2.9, 0.20);
  for (const offset of [-0.45, 0, 0.45]) {
    box(mullion, doorX + width * offset, 1.46, doorZ + 0.095, 0.08, 2.90, 0.30);
  }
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
