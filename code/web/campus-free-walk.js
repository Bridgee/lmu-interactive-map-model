import * as THREE from './vendor/three/three.module.min.js';

const stepLength = 0.22;
const stepRise = 0.34;
const seatRise = 0.66;      // a concrete seat wall can be stepped onto and off, anything else of that height blocks
const glideReach = 1.1;
const glide = [[.61,.82],[1.22,.34]];   // turn in radians and share of the step, to pass a post, a trunk or an oblique edge
// A landing can overlap the first tread at a turn. The next sample may
// reach the tread below it, but only identified stair treads get this allowance.
const stairDropAllowance = 0.06;
const routeSupportTolerance = 0.55;
const bodyClearance = 0.18;
const shoulderWidth = 0.135;
const heightProbes = [0.43, 0.55, 0.93];
const cellSize = 12;

function spatialIndex(meshes) {
  const cells = new Map();
  const bounds = new THREE.Box3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    for (let x = Math.floor(bounds.min.x / cellSize); x <= Math.floor(bounds.max.x / cellSize); x++) {
      for (let z = Math.floor(bounds.min.z / cellSize); z <= Math.floor(bounds.max.z / cellSize); z++) {
        const key = `${x},${z}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(mesh);
      }
    }
  }
  return (x, z, reach = 0) => {
    const firstX = Math.floor((x - reach) / cellSize), lastX = Math.floor((x + reach) / cellSize);
    const firstZ = Math.floor((z - reach) / cellSize), lastZ = Math.floor((z + reach) / cellSize);
    if (firstX === lastX && firstZ === lastZ) return cells.get(`${firstX},${firstZ}`) ?? [];
    const nearby = new Set();
    for (let i = firstX; i <= lastX; i++) for (let j = firstZ; j <= lastZ; j++) {
      for (const mesh of cells.get(`${i},${j}`) ?? []) nearby.add(mesh);
    }
    return [...nearby];
  };
}

// Rendered finishes are indexed by face because a single pavement mesh can
// contain paths across the entire campus. Most only affect the avatar’s feet.
function finishSampler(meshes, ways = null) {
  const size = 4;
  const cells = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (x, z) => `${x},${z}`;
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes: { position } } = mesh.geometry;
    const spans = ways ? (mesh.userData.pavementSegments ?? []).filter(s=>ways.has(s.way_id))
      : [{start:0, count:index?.count ?? position.count}];
    for (const {start,count} of spans) for (let i = start; i < start+count; i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
      const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
      const cx = c.x - a.x, cy = c.y - a.y, cz = c.z - a.z;
      const area = bx * cz - bz * cx;
      if (Math.abs(area) < 1e-7 || Math.abs(area) < .55 * Math.hypot(by * cz - bz * cy, area, bx * cy - by * cx)) continue;
      // Use a distance tolerance at shared float32 edges (sub-millimetre),
      // independent of triangle aspect ratio or distance from campus origin.
      const eps=.00008/Math.abs(area);
      const face = [a.x, a.y, a.z, bx, by, bz, cx, cy, cz, 1 / area,
        eps*Math.hypot(cx,cz),eps*Math.hypot(bx,bz),eps*Math.hypot(cx-bx,cz-bz)];
      const minX = Math.floor(Math.min(a.x, b.x, c.x) / size);
      const maxX = Math.floor(Math.max(a.x, b.x, c.x) / size);
      const minZ = Math.floor(Math.min(a.z, b.z, c.z) / size);
      const maxZ = Math.floor(Math.max(a.z, b.z, c.z) / size);
      for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
        const id = key(x, z);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(face);
      }
    }
  }
  return (x, z, feet, tolerance, ground) => {
    let result = ground;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz, scale, eu, ev, ew] of cells.get(key(Math.floor(x / size), Math.floor(z / size))) ?? []) {
      const u = ((x - ax) * cz - (z - az) * cx) * scale;
      const v = (bx * (z - az) - bz * (x - ax)) * scale;
      if (u < -eu || v < -ev || u + v > 1 + ew) continue;
      const y = ay + u * by + v * cy;
      if (Math.abs(y - feet) <= tolerance && (result === null || y > result)) result = y;
    }
    return result;
  };
}

export function makeFreeWalk({ scene, buildings, bounds, groundHeight, eyeHeight, allowed = () => true, joins = [] }) {
  const floorMeshes = [];
  const finishMeshes = [];
  const obstacles = [...buildings];
  const solids = [...buildings];
  scene.traverse((object) => {
    if (!object.isMesh) return;
    if (object.userData.walkSurface) floorMeshes.push(object);
    else if (object.userData.walkFinish) finishMeshes.push(object);
    if (object.userData.walkBlocker) obstacles.push(object);
    if (object.userData.walkSolid) solids.push(object);
  });
  const floorsNear = spatialIndex(floorMeshes);
  // Rains curb apron and jointed walk meet raised, rendered paving.
  // Use the clipped triangles, including gaps cut for the Lot L west flight.
  const pavingHeight = finishSampler(finishMeshes, new Set(joins.map(j=>j.way)));
  // Ground-level finishes share the same clipped triangles as the render.
  // Only add support over valid terrain. Elevated decks, planting and
  // stair voids retain their own floors and collision rules.
  const atGrade = finishSampler(finishMeshes.filter(m=>m.userData.pavementSegments || m.userData.gradeSupport));
  const parkingJoints = finishMeshes.filter(m => m.userData.gradeJoint).map(mesh => ({
    ...mesh.userData.gradeJoint, sample:finishSampler([mesh]),
  }));
  let finishHeight;
  const twoSided = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const proxyMeshes = new Map();
  function twoSidedMesh(mesh) {
    if (proxyMeshes.has(mesh)) return proxyMeshes.get(mesh);
    mesh.updateWorldMatrix(true, false);
    const solid = new THREE.Mesh(mesh.geometry,twoSided);
    solid.matrixAutoUpdate = false;
    solid.matrix.copy(mesh.matrixWorld);
    proxyMeshes.set(mesh, solid);
    return solid;
  }
  const outside = spatialIndex([...new Set(obstacles)].map(twoSidedMesh));
  const solidsNear = spatialIndex([...new Set(solids)].map(twoSidedMesh));
  const ray = new THREE.Raycaster();
  ray.layers.enableAll();
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const origin = new THREE.Vector3(), direction = new THREE.Vector3();
  const hits = [];
  const bodyHeights = [...heightProbes, eyeHeight + .075];
  const within = (x, z) => x >= bounds[0] && x <= bounds[2] && z >= bounds[1] && z <= bounds[3];

  function permits(x,z,feet) {
    if (!within(x,z) || !allowed(x,z,feet)) return false;
    ray.set(origin.set(x,feet+.055,z),up);
    ray.near=0;
    ray.far=Infinity;
    for (const solid of solidsNear(x,z)) {
      hits.length=0;
      ray.intersectObject(solid,false,hits);
      for (const hit of hits) {
        const facing = normal.copy(hit.face.normal).transformDirection(solid.matrixWorld).y;
        if (Math.abs(facing)<1e-5) continue;
        // An upward exit face means the feet are inside the shell. A downward
        // entry face is an overhang; keep the passage when it has headroom.
        if (facing>0 || hit.distance<eyeHeight+.075) return false;
        break;
      }
    }
    return true;
  }

  function floor(x, z, feet, tolerance, stairDrop = 0) {
    if (!within(x, z)) return null;
    const ground = groundHeight(x, z);
    let result = Number.isFinite(ground) && Math.abs(ground - feet) <= tolerance ? ground : null;
    // Blend back to ordinary terrain support beyond each landing. Keep the
    // underlying ground exclusions, stair faces and avatar finish test intact.
    for (const {point:[u,v],pavedSeam} of joins) {
      if (Math.abs(x-u)>6 || Math.abs(z-v)>6) continue;
      const blend = 1-THREE.MathUtils.smoothstep(Math.hypot(x-u,z-v),1.7,6);
      if (result!==null && blend>0) result += blend*(pavingHeight(x,z,feet,tolerance,result)-result);
      // A terrain cut or a curb above the terrain tolerance may still have
      // a real, clipped pavement triangle at the joint. Never bridge a void.
      else if (result===null && pavedSeam && blend===1)
        result=pavingHeight(x,z,feet,tolerance,null);
    }
    if (result!==null && Number.isFinite(ground))
      result=atGrade(x,z,feet,tolerance,result);
    // Meet the visible lot at the walk, tapering to the existing terrain
    // support away from the joint. Never create a floor over an excluded area.
    if (result !== null && Number.isFinite(ground)) {
      for (const {point:[u,v], inner, outer, sample} of parkingJoints) {
        if (Math.abs(x-u)>=outer || Math.abs(z-v)>=outer) continue;
        const weight = 1-THREE.MathUtils.smoothstep(Math.hypot(x-u,z-v), inner, outer);
        if (weight>0) result += weight*(sample(x,z,feet,tolerance,result)-result);
      }
    }
    const nearby = floorsNear(x, z);
    if (!nearby.length) return result;
    ray.set(origin.set(x, feet + tolerance + 0.001, z), down);
    ray.near = 0;
    ray.far = 2 * tolerance + stairDrop + 0.002;
    hits.length = 0;
    ray.intersectObjects(nearby, false, hits);
    for (const { point, object, face } of hits) {
      const upward = normal.copy(face.normal).transformDirection(object.matrixWorld).y;
      if (upward <= .05 || (point.y < feet - tolerance && (!object.userData.walkStair || upward < .55))) continue;
      if (result === null || point.y > result) { result = point.y; support = object; }
    }
    return result;
  }

  function blocks(x, z, feet, dx, dz) {
    const span = Math.hypot(dx, dz);
    if (span < 1e-6) return false;
    const nearby = outside(x, z, span + bodyClearance + shoulderWidth);
    if (!nearby.length) return false;
    direction.set(dx / span, 0, dz / span);
    ray.near = 0;
    ray.far = span + bodyClearance;
    for (const side of [0, -shoulderWidth, shoulderWidth]) {
      const ox = x - direction.z * side, oz = z + direction.x * side;
      for (const height of bodyHeights) {
        ray.set(origin.set(ox, feet + height, oz), direction);
        hits.length = 0;
        for (const obstacle of nearby) {
          ray.intersectObject(obstacle, false, hits);
          if (hits.length) return true;
        }
      }
    }
    return false;
  }

  function cameraClearance(from, toward) {
    const span = direction.subVectors(toward, from).length();
    if (span < 1e-4) return 0;
    ray.set(from, direction.multiplyScalar(1 / span));
    ray.near = .04;
    ray.far = span;
    hits.length = 0;
    ray.intersectObjects(outside(from.x, from.z, span), false, hits);
    return hits[0]?.distance ?? span;
  }

  function clearHeading(point, preferred) {
    const start = new THREE.Vector3(...point);
    const target = new THREE.Vector3();
    let best = preferred;
    let score = 0;
    for (const angle of [0, .40, -.40, .78, -.78, 1.27, -1.27, 1.9, -1.9, Math.PI]) {
      const yaw = preferred + angle;
      target.set(start.x + Math.sin(yaw) * 12, start.y, start.z + Math.cos(yaw) * 12);
      const distance = cameraClearance(start, target);
      if (angle === 0 && distance >= 6) return preferred;
      const value = distance - Math.abs(angle) * 1.9;
      if (value <= score) continue;
      best = yaw;
      score = value;
    }
    return best;
  }

  let support = null, side = 0;                    // object under the last floor, side on which the walker is passing an obstacle
  function leg(point, dx, dz, seat = false) {
    const [x, y, z] = point;
    const feet = y - eyeHeight;
    const landing = floor(x + dx, z + dz, feet, seat ? seatRise : stepRise, stairDropAllowance);
    if (seat) {                                   // up onto a seat wall, or down from the one stood on
      if (landing === null) return null;
      const onto = support?.userData.walkSeat;
      if (!onto && (floor(x, z, feet, .05) === null || !support?.userData.walkSeat)) return null;
    }
    if (landing === null || !permits(x+dx,z+dz,landing)
      || !allowed(x+dx/2,z+dz/2,(feet+landing)/2)
      || blocks(x,z,seat ? Math.max(feet,landing) : Math.min(feet,landing),dx,dz)) return null;
    return [x + dx, landing + eyeHeight, z + dz];
  }

  // Round a post, a trunk or a corner: to one side only when the way ahead opens within about a metre. A wall or a rail
  // stops the walker, who does not slide along it. The side is kept until the way is open, so that nobody swings to and fro.
  function around(point, dx, dz) {
    for (const way of side ? [side] : [1, -1]) for (const [turn, share] of glide) {
      const c = Math.cos(turn) * share, s = Math.sin(turn) * share * way;
      const u = dx * c - dz * s, v = dx * s + dz * c, first = leg(point, u, v), tries = Math.ceil(glideReach / Math.hypot(u, v));
      for (let next = first, i = 0; next && i < tries; next = leg(next, u, v), i++) {
        if (leg(next, dx, dz)) { side = way; return first; }
      }
    }
    return null;
  }

  function supportedPosition([x, y, z], tolerance) {
    const feet = floor(x, z, y - eyeHeight, tolerance);
    return feet === null || !permits(x, z, feet) ? null : [x, feet + eyeHeight, z];
  }

  return {
    cameraClearance,
    clearHeading,
    visualSupport(x, z, feet) {
      if (!within(x, z)) return null;
      const tolerance = .48;
      finishHeight ??= finishSampler(finishMeshes);
      return finishHeight(x, z, feet, tolerance, floor(x, z, feet, tolerance));
    },
    start(point) {
      return supportedPosition(point, .65);
    },
    routePosition(point) {
      return supportedPosition(point, routeSupportTolerance);
    },
    move(point, x, z, metres) {
      const count = Math.max(1, Math.ceil(metres / stepLength));
      const dx = x * metres / count, dz = z * metres / count;
      for (let i = 0; i < count; i++) {
        let next = leg(point, dx, dz) ?? leg(point, dx, dz, true);
        if (next) side = 0;
        else next = (dx && dz ? leg(point, dx, 0) ?? leg(point, 0, dz) : null) ?? around(point, dx, dz);
        if (!next) break;
        point = next;
      }
      return point;
    },
    canFollow(from, to) {
      const [x, y, z] = from;
      const [u, v, w] = to;
      const landing = supportedPosition(to, routeSupportTolerance);
      return landing !== null
        && allowed((x + u) / 2, (z + w) / 2, (y + v) / 2 - eyeHeight)
        && !blocks(x, z, Math.min(y, v) - eyeHeight, u - x, w - z);
    },
    canJoin(point, target) {
      if (Math.abs(point[1] - target[1]) > 0.64) return false;
      const dx = target[0] - point[0], dz = target[2] - point[2];
      const span = Math.hypot(dx, dz);
      const count = Math.max(1, Math.ceil(span / stepLength));
      for (let i = 0; i < count; i++) {
        point = leg(point, dx / count, dz / count);
        if (!point) return false;
      }
      // A matching plan position on the terrain below a raised landing
      // is not a connection. Use the same vertical tolerance as OD replay.
      return Math.abs(point[1] - target[1]) <= 0.20;
    },
  };
}
