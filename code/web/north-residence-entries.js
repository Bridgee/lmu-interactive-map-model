import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { signLettering } from './campus-sign-lettering.js';

const cube = new THREE.BoxGeometry(1, 1, 1);
const beamShape = new THREE.CylinderGeometry(.023, .023, 1, 8);
const finish = (color, roughness = .9) => new THREE.MeshStandardMaterial({ color, roughness });
const brick = finish(0xa98b66);
const mortar = finish(0xbca383);
const concrete = finish(0xc2bdb0);
const rail = finish(0x7d8175, .64);
const trim = finish(0xbabbb1, .57);
const glass = finish(0x515f59, .37);
glass.userData.windowLight = 'residential';
const glare = finish(0x647d78, .47);
const lamp = finish(0xefdfb0, .68);

function along(from, to) {
  const dx = to[0] - from[0], dz = to[1] - from[1], length = Math.hypot(dx, dz);
  return [dx / length, dz / length];
}

export function addNorthResidenceEntry(parent, spec, terrain, base, roof) {
  const [[a, b], [c, d]] = spec.wall_xz_m;
  const u = along([a, b], [c, d]);
  const v = [-u[1], u[0]];
  const origin = [(a + c) / 2, (b + d) / 2];
  const ground = (x, z) => terrain.heightAt(origin[0] + u[0] * x + v[0] * z,
    origin[1] + u[1] * x + v[1] * z) - base;
  const grade = ground(0, .42) + .12;
  const group = new THREE.Group();
  group.name = spec.name;
  group.position.set(...[origin[0], 0, origin[1]]);
  group.rotation.y = -Math.atan2(u[1], u[0]);
  parent.add(group);

  function part(name, mat, x, y, z, w, h, depth, walkSurface = false) {
    const mesh = new THREE.Mesh(cube, mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, depth);
    mesh.castShadow = mesh.receiveShadow = true;
    if (walkSurface) mesh.userData.walkSurface = true;
    group.add(mesh);
    return mesh;
  }

  function portal(level, x, width) {
    const start = level + .025, top = start + 2.49;
    part(spec.name + ' · glazed entrance doors', glass, x, (start + top) / 2, .085, width, top - start, .10);
    for (const offset of [-width / 2, 0, width / 2]) {
      part('Entrance · aluminum jamb', trim, x + offset, (start + top) / 2, .154, .062, top - start, .054);
    }
    part('Entrance · upper transom glazing', glare, x, top - .24, .146, width - .07, .43, .031);
    for (const y of [start + .095, start + 2.01, top]) {
      part('Entrance · aluminum door rail', trim, x, y, .174, width + .03, .072, .051);
    }
    for (const offset of [-.11, .11]) part('Entrance · paired pull grips', rail, x + offset, start + 1.03, .204, .042, .29, .065);
    part('Entrance threshold', concrete, x, level - .042, .26, width + .14, .084, .65, true);
  }

  if (spec.kind === 'brick-entry') {
    const width = spec.door_width_m;
    portal(grade, 0, width);
    const wings = [-1, 1];
    for (const side of wings) {
      const x = side * (width / 2 + .13);
      part('Desmond entrance · brick jamb', brick, x, (grade + roof) / 2, .055, .23, roof - grade, .19);
      for (let y = grade + .085; y < roof - .10; y += .085) {
        part('Desmond entrance · recessed mortar course', mortar, x, y, .151, .226, .012, .014);
      }
      part('Desmond entrance · circular wall light', lamp, side * (width / 2 + .13), grade + 2.12, .23, .125, .135, .12);
    }
    part('Desmond entrance · lintel', concrete, 0, grade + 2.57, .11, width + .48, .17, .27);
    for (const y of [grade + 4.22, grade + 7.05]) {
      if (y + .90 > roof) continue;
      part('Desmond tower · glazing and lower infill', glass, 0, y, .105, width, 1.85, .09);
      part('Desmond tower · pale window infill', trim, width * .24, y - .19, .164, width * .49, 1.45, .06);
      part('Desmond tower · horizontal concrete sill', concrete, 0, y - .94, .19, width + .35, .24, .33);
    }
    if (typeof document !== 'undefined') {
      const sign = signLettering('DESMOND HALL', width + .03, .19, { color: '#d2cbb6' });
      sign.position.set(0, grade + 2.61, .256);
      group.add(sign);
    }
    return;
  }

  const { run_m: run, clear_width_m: width, floor_rise_m: rise } = spec;
  const landing = 1.31, levels = [grade + rise, grade + rise * 2].filter((y) => y + 2.52 < roof);
  const stairLift = 0.175;
  part('Rosecrans · brick stair pier', brick, run / 2 - .48, (grade + levels.at(-1)) / 2,
    .34, .86, levels.at(-1) - grade, .66);
  const tube = (name, from, to) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const direction = b.clone().sub(a);
    const mesh = new THREE.Mesh(beamShape, rail);
    mesh.name = name;
    mesh.position.copy(a).lerp(b, .5);
    mesh.scale.y = direction.length();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    group.add(mesh);
  };
  function guard(points) {
    for (const height of [.52, 1.01]) {
      for (let i = 1; i < points.length; i++) {
        tube('Rosecrans · stair handrail', points[i - 1].map((n, j) => n + (j === 1 ? height : 0)),
          points[i].map((n, j) => n + (j === 1 ? height : 0)));
      }
    }
    for (const [x, y, z] of points) tube('Rosecrans · guard post', [x, y - .04, z], [x, y + 1.01, z]);
  }

  function flight(x0, x1, y0, y1, depth) {
    const steps = Math.ceil((y1 - y0) / stairLift);
    const tread = run / steps;
    for (let i = 0; i < steps; i++) {
      const mid = THREE.MathUtils.lerp(x0, x1, (i + .5) / steps);
      const y = THREE.MathUtils.lerp(y0, y1, (i + 1) / steps);
      part('Rosecrans · exterior concrete stair tread', concrete, mid, y - .096, depth, tread + .008, .192, width, true);
    }
    for (const side of [-1, 1]) {
      const edge = depth + side * (width / 2 - .047);
      const stringer = part('Rosecrans · concrete stair stringer', concrete, (x0 + x1) / 2,
        (y0 + y1) / 2 - .17, edge, Math.hypot(run, y1 - y0), .21, .13);
      stringer.rotation.z = Math.atan((y1 - y0) / (x1 - x0));
      guard([[x0,y0,edge],[(x0+x1)/2,(y0+y1)/2,edge],[x1,y1,edge]]);
    }
  }

  const x0 = -run / 2, x1 = run / 2, inner = width * .5 + .22, outer = inner + width + .04;
  for (const [i, floor] of levels.entries()) {
    const lower = i === 0 ? Math.max(grade - .10, ground(x0, outer) + .07) : levels[i - 1];
    const half = (lower + floor) / 2;
    flight(x0, x1, lower, half, outer);
    part('Rosecrans · switchback landing', concrete, x1 + landing / 2, half - .11,
      (inner + outer) / 2, landing + .018, .22, 2 * width + .05, true);
    guard([[x1,half,outer+width/2],[x1+landing,half,outer+width/2],[x1+landing,half,inner-width/2]]);
    flight(x1, x0, half, floor, inner);
    part('Rosecrans · entrance landing', concrete, x0 - landing / 2, floor - .11, outer / 2 + .16,
      landing + .025, .22, outer + width / 2 - .16, true);
    guard([[x0 - landing,floor,.39],[x0 - landing,floor,outer + width / 2],
      [x0,floor,outer + width / 2]]);
    portal(floor, x0 - landing / 2, spec.door_width_m);
  }
}

export function addNorthResidenceApproaches(group, terrain, buildings) {
  const finish = groundMaterial('concrete', 0xc2bba9);
  for (const { entry } of Object.values(buildings)) {
    const walk = entry?.walk;
    if (!walk) continue;
    const positions = [];
    for (let i = 1; i < walk.length; i++) drapedStrip(positions, walk[i-1], walk[i], 1.65, terrain, .105);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = entry.name + ' · concrete approach';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}
