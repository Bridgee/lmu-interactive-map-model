import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

export function mappedStairProfile(way, terrain, fallback) {
  const { centerline_xz_m: points, step_count: count = fallback } = way;
  if (count < 2 || !Number.isFinite(count)) return null;
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances.at(-1) + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const length = distances.at(-1);
  if (length < 0.1) return null;
  const y0 = terrain.heightAt(...points[0]) + 0.25;
  const y1 = terrain.heightAt(...points.at(-1)) + 0.25;
  const run = length / count;
  const rise = Math.abs(y1 - y0) / (count - 1);
  const elevation = (index) => THREE.MathUtils.lerp(y0, y1, index / (count - 1));

  function heightAt(x, z) {
    let closest = Infinity;
    let distance = 0;
    for (let i = 1; i < points.length; i++) {
      const [[a, b], [c, d]] = points.slice(i - 1, i + 1);
      const dx = c - a;
      const dz = d - b;
      const t = THREE.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / (dx ** 2 + dz ** 2), 0, 1);
      const separation = (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2;
      if (separation >= closest) continue;
      closest = separation;
      distance = THREE.MathUtils.lerp(distances[i - 1], distances[i], t);
    }
    return elevation(Math.min(Math.floor(distance / run), count - 1));
  }

  function pointAt(metres) {
    const end = distances.findIndex((distance, index) => index > 0 && distance >= metres);
    const [a, b] = points.slice(end - 1, end + 1);
    const ab = distances[end] - distances[end - 1];
    const t = (metres - distances[end - 1]) / ab;
    const dx = (b[0] - a[0]) / ab;
    const dz = (b[1] - a[1]) / ab;
    return { x: a[0] + t * (b[0] - a[0]), z: a[1] + t * (b[1] - a[1]), dx, dz };
  }

  return { count, length, run, rise, elevation, pointAt, heightAt, distances };
}

// Fills the outside wedge left by two square-ended strips at a bend.
export function walkCornerTriangle(before, corner, after, incomingHalf, outgoingHalf, overlap = 0) {
  const dx = corner[0] - before[0], dz = corner[1] - before[1];
  const ux = after[0] - corner[0], uz = after[1] - corner[1];
  const entry = Math.hypot(dx, dz), exit = Math.hypot(ux, uz);
  const turn = dx * uz - dz * ux;
  if (Math.abs(turn) < entry * exit * .001 || !entry || !exit) return [];
  const side = Math.sign(turn);
  const a = [corner[0] + (side * dz * incomingHalf - dx * overlap) / entry,
    corner[1] + (-side * dx * incomingHalf - dz * overlap) / entry];
  const b = [corner[0] + (side * uz * outgoingHalf + ux * overlap) / exit,
    corner[1] + (-side * ux * outgoingHalf + uz * overlap) / exit];
  return turn > 0 ? [corner, b, a] : [corner, a, b];
}

export function buildMappedStairs(way, terrain, { label, width_m: width, model_treads: fallback, handrails = false, postInset = .045, landingDepth = .58,
  finish, tread_widths_m: widths, flank_walls_xz_m: flanks = [] }) {
  const stairs = new THREE.Group();
  stairs.name = label;
  const profile = mappedStairProfile(way, terrain, fallback);
  if (!profile) return stairs;
  const { count, length, run, rise, elevation, pointAt } = profile;
  const concrete = finish === 'pavers' ? groundMaterial('pavers', 0xb17e65) : new THREE.MeshStandardMaterial({ color: 0xbfb29b, roughness: 0.92 });
  const widthAt = (i) => widths?.[i] ?? width;
  const metal = new THREE.MeshStandardMaterial({ color: 0x727067, roughness: 0.64, metalness: 0.26 });
  const tread = new THREE.BoxGeometry(run + 0.06, rise + 0.30, width);
  for (let i = 0; i < count; i++) {
    const { x, z, dx, dz } = pointAt((i + 0.5) * run);
    const height = elevation(i);
    const step = new THREE.Mesh(tread, concrete);
    if (finish === 'pavers') {      // bricks keep their size on treads of any width
      step.geometry = new THREE.BoxGeometry(run + 0.06, rise + 0.30, widthAt(i));
      setGroundUV(step.geometry);
    }
    step.position.set(x, height - (rise + 0.30) / 2, z);
    step.rotation.y = -Math.atan2(dz, dx);
    if (finish !== 'pavers') step.scale.z = widthAt(i) / width;
    step.castShadow = step.receiveShadow = true;
    step.userData.walkSurface = true;
    step.userData.walkStair = true;
    stairs.add(step);
  }

  for (let i = 1; i < way.centerline_xz_m.length - 1; i++) {
    const [before, corner, after] = way.centerline_xz_m.slice(i - 1, i + 2);
    const join = walkCornerTriangle(before, corner, after, width / 2, width / 2, .08);
    if (!join.length) continue;
    const y = profile.heightAt(...corner) - .002;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(join.flatMap(([x, z]) => [x, y, z]), 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, concrete);
    mesh.name = label + ' · turn tread';
    mesh.userData.walkSurface = mesh.userData.walkStair = true;
    mesh.receiveShadow = true;
    stairs.add(mesh);
  }

  if (handrails || way.handrail === 'yes') {
    const post = new THREE.CylinderGeometry(0.032, 0.032, 0.94, 7);
    const up = new THREE.Vector3(0, 1, 0);
    // Leave space at each landing to turn across the end of the flight.
    const setback = Math.min(landingDepth, length * .22);
    // Anchor bends at the intersection of the two offset runs. A single chord
    // between regularly spaced posts cuts across the walking line at a bend.
    const knots = [setback, ...profile.distances.filter(d=>d>setback && d<length-setback), length-setback];
    const stations = [setback];
    for (let j=1;j<knots.length;j++) {
      const start=knots[j-1], end=knots[j], count=Math.ceil((end-start)/1.6);
      for (let k=1;k<=count;k++) stations.push(k===count ? end : start+(end-start)*k/count);
    }
    for (const side of [-1, 1]) {
      let previous;
      for (const d of stations) {
        const { x, z, dx, dz } = pointAt(d);
        const next=pointAt(d+.00001);
        const edge=side*(widthAt(Math.min(count-1,Math.floor(d/run)))/2-(widths ? .32 : postInset))/Math.max(.8,1+dx*next.dx+dz*next.dz);
        const top = new THREE.Vector3(x+(dz+next.dz)*edge, elevation(d/length*(count-1))+.94, z-(dx+next.dx)*edge);
        const support = new THREE.Mesh(post, metal);
        support.position.copy(top).y -= 0.47;
        support.castShadow = true;
        stairs.add(support);
        if (previous) {
          const axis = top.clone().sub(previous);
          const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, axis.length(), 7), metal);
          handrail.quaternion.setFromUnitVectors(up, axis.normalize());
          handrail.position.copy(previous).lerp(top, 0.5);
          handrail.castShadow = true;
          stairs.add(handrail);
          const span = new THREE.Mesh(new THREE.BoxGeometry(1,1,1),metal);
          span.name = label + ' · stair side guard';
          // Keep the collision surface plumb. A shortest-arc rotation of the
          // entire box rolls the lower edge toward the centre of a steep stair.
          const along=top.clone().sub(previous);
          const across=new THREE.Vector3(-along.z,0,along.x).setLength(.07);
          span.matrixAutoUpdate=false;
          span.matrix.makeBasis(along,new THREE.Vector3(0,.94,0),across);
          span.matrix.setPosition(handrail.position.clone().addScaledVector(up,-.47));
          span.visible = false;
          span.userData.walkBlocker = true;
          stairs.add(span);
        }
        previous = top;
      }
    }
  }
  // Low walls beside a flight that widens. The top follows the higher of ground and landing edge
  const pale = new THREE.MeshStandardMaterial({ color: 0xebe7dc, roughness: .9 });
  for (const line of flanks) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]].map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z) + .16, z));
      const along = b.clone().sub(a), wall = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(along.x, along.z) + .26, .84, .3), pale);
      wall.position.copy(a).lerp(b, .5);
      wall.rotation.set(0, -Math.atan2(along.z, along.x), Math.atan2(along.y, Math.hypot(along.x, along.z)), 'YXZ');
      wall.name = label + ' · low white wall';
      wall.castShadow = wall.receiveShadow = true;
      wall.userData.walkBlocker = true;
      stairs.add(wall);
    }
  }
  return stairs;
}
