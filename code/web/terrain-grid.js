import * as THREE from './vendor/three/three.module.min.js';

const crossXZ = (ax, az, bx, bz) => ax * bz - az * bx;

function clipToEdge(vertices, start, end, sign) {
  const dx = end[0] - start[0], dz = end[2] - start[2];
  const distance = ([x, , z]) => sign * crossXZ(dx, dz, x - start[0], z - start[2]);
  const polygon = [];
  let previous = vertices.at(-1);
  let before = distance(previous);
  for (const point of vertices) {
    const after = distance(point);
    if ((before >= 0) !== (after >= 0)) {
      const t = before / (before - after);
      polygon.push(previous.map((value, i) => value + (point[i] - value) * t));
    }
    if (after >= 0) polygon.push(point);
    previous = point;
    before = after;
  }
  return polygon;
}

// Refine only cells that intersect the detailed DEM or lie beside a road (roadDetail 1, or 2 for one step more). Fan the transition cells to
// their shared edge vertices so the detailed and coarse meshes stay continuous.
export function terrainGrid([west, north, east, south], columns, rows, patches, elevation, roadDetail = null) {
  const cellColumns = columns - 1;
  const cellRows = rows - 1;
  const dx = (east - west) / cellColumns;
  const dz = (south - north) / cellRows;
  const subdivisions = Math.ceil(Math.max(dx, dz) / 2.5);
  const units = subdivisions * 2;
  const eastKey = cellColumns * units;
  const southKey = cellRows * units;
  const stride = eastKey + 1;
  const key = (x, z) => z * stride + x;
  const position = [];
  const indices = [];
  const vertices = new Map();
  const dense = new Uint8Array(cellColumns * cellRows);
  const starts = new Uint32Array(dense.length + 1);
  const cellIndex = (x, z) => z * cellColumns + x;
  const level = (x, z) => x >= 0 && x < cellColumns && z >= 0 && z < cellRows ? dense[cellIndex(x, z)] : 0;

  function vertex(i, j) {
    const id = key(i, j);
    const existing = vertices.get(id);
    if (existing !== undefined) return existing;
    const idx = position.length / 3;
    const x = west + i / units * dx;
    const z = north + j / units * dz;
    position.push(x, elevation(x, z), z);
    vertices.set(id, idx);
    return idx;
  }
  function quad(x, z, size) {
    const a = vertex(x, z);
    const b = vertex(x + size, z);
    const c = vertex(x, z + size);
    const d = vertex(x + size, z + size);
    indices.push(a, c, b, b, c, d);
  }
  // A square as a fan around its middle, with vertices every gap along each side: west, south, east, north.
  function fan(x, z, size, gaps) {
    const sides = [[x, z, 0, 1], [x, z + size, 1, 0], [x + size, z + size, 0, -1], [x + size, z, -1, 0]];
    const ring = sides.flatMap(([a, b, sx, sz], side) =>
      Array.from({ length: size / gaps[side] }, (_, k) => vertex(a + sx * k * gaps[side], b + sz * k * gaps[side])));
    const center = vertex(x + size / 2, z + size / 2);
    for (let k = 0; k < ring.length; k++) indices.push(center, ring[k], ring[(k + 1) % ring.length]);
  }
  for (let j = 0; j < cellRows; j++) {
    const z = north + j * dz;
    for (let i = 0; i < cellColumns; i++) {
      const x = west + i * dx;
      dense[cellIndex(i, j)] = Math.max(Number(patches.some(({ bounds_xz_m: [left, top, right, bottom] }) =>
        x < right && x + dx > left && z < bottom && z + dz > top)), roadDetail?.(x, z, x + dx, z + dz) ?? 0);
    }
  }
  for (let j = 0; j < cellRows; j++) {
    for (let i = 0; i < cellColumns; i++) {
      const x = i * units;
      const z = j * units;
      const cell = cellIndex(i, j);
      starts[cell] = indices.length;
      const neighbors = [level(i - 1, j), level(i, j + 1), level(i + 1, j), level(i, j - 1)];
      if (dense[cell]) {
        const size = dense[cell] === 2 ? 1 : 2;
        for (let v = 0; v < units; v += size) {
          for (let u = 0; u < units; u += size) {
            const finer = size === 2 && [u === 0, v + 2 === units, u + 2 === units, v === 0].map((edge, k) => edge && neighbors[k] === 2);
            if (finer && finer.some(Boolean)) fan(x + u, z + v, 2, finer.map((edge) => (edge ? 1 : 2)));
            else quad(x + u, z + v, size);
          }
        }
        continue;
      }
      if (!neighbors.some(Boolean)) {
        quad(x, z, units);
        continue;
      }
      fan(x, z, units, neighbors.map((detail) => [units, 2, 1][detail]));
    }
  }
  starts[dense.length] = indices.length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(indices);

  const perimeter = (count, x, z, sx, sz) => Array.from({ length: count + 1 }, (_, i) => vertices.get(key(x + i * sx, z + i * sz)))
    .filter((id) => id !== undefined);
  const boundaries = [
    perimeter(eastKey, 0, 0, 1, 0), perimeter(southKey, eastKey, 0, 0, 1),
    perimeter(eastKey, eastKey, southKey, -1, 0), perimeter(southKey, 0, southKey, 0, -1),
  ];

  function heightAt(x, z) {
    x = THREE.MathUtils.clamp(x, west, east);
    z = THREE.MathUtils.clamp(z, north, south);
    const column = Math.min(cellColumns - 1, Math.floor((x - west) / dx));
    const row = Math.min(cellRows - 1, Math.floor((z - north) / dz));
    const cell = cellIndex(column, row);
    const faces = geometry.index.array;
    const coords = geometry.attributes.position.array;
    for (let i = starts[cell]; i < starts[cell + 1]; i += 3) {
      const a = faces[i] * 3;
      const b = faces[i + 1] * 3;
      const c = faces[i + 2] * 3;
      const ax = coords[a], az = coords[a + 2];
      const bx = coords[b] - ax, bz = coords[b + 2] - az;
      const cx = coords[c] - ax, cz = coords[c + 2] - az;
      const determinant = bx * cz - bz * cx;
      const u = ((x - ax) * cz - (z - az) * cx) / determinant;
      const v = (bx * (z - az) - bz * (x - ax)) / determinant;
      if (u > -0.00005 && v > -0.00005 && u + v < 1.00005) {
        return coords[a + 1] + u * (coords[b + 1] - coords[a + 1]) + v * (coords[c + 1] - coords[a + 1]);
      }
    }
    return elevation(x, z);
  }

  // Carry the actual terrain triangles through the cut. Retriangulating a
  // drape across DEM grade breaks lets the ground poke through the finish.
  function drapeTriangle(output, a, b, c) {
    const left = Math.min(a[0], b[0], c[0]), right = Math.max(a[0], b[0], c[0]);
    const top = Math.min(a[2], b[2], c[2]), bottom = Math.max(a[2], b[2], c[2]);
    if (left < west || right > east || top < north || bottom > south) return false;
    const ux = b[0] - a[0], uz = b[2] - a[2];
    const vx = c[0] - a[0], vz = c[2] - a[2];
    const determinant = crossXZ(ux, uz, vx, vz);
    if (Math.abs(determinant) < 1e-9) return true;
    const sign = Math.sign(determinant);
    const faces = geometry.index.array;
    const coords = geometry.attributes.position.array;
    const point = (i) => {
      const offset = faces[i] * 3;
      return [coords[offset], coords[offset + 1], coords[offset + 2]];
    };
    const firstY = Math.min(cellRows - 1, Math.floor((top - north) / dz));
    const lastY = Math.min(cellRows - 1, Math.floor((bottom - north) / dz));
    const firstX = Math.min(cellColumns - 1, Math.floor((left - west) / dx));
    const lastX = Math.min(cellColumns - 1, Math.floor((right - west) / dx));
    for (let row = firstY; row <= lastY; row++) {
      for (let column = firstX; column <= lastX; column++) {
        const cell = cellIndex(column, row);
        for (let i = starts[cell]; i < starts[cell + 1]; i += 3) {
          const land = [point(i), point(i + 1), point(i + 2)];
          if (land.every(([x]) => x < left) || land.every(([x]) => x > right)
              || land.every(([, , z]) => z < top) || land.every(([, , z]) => z > bottom)) continue;
          let polygon = clipToEdge(land, a, b, sign);
          if (polygon.length < 3) continue;
          polygon = clipToEdge(polygon, b, c, sign);
          if (polygon.length < 3) continue;
          polygon = clipToEdge(polygon, c, a, sign);
          if (polygon.length < 3) continue;
          const draped = polygon.map(([x, y, z]) => {
            const u = crossXZ(x - a[0], z - a[2], vx, vz) / determinant;
            const v = crossXZ(ux, uz, x - a[0], z - a[2]) / determinant;
            return [x, y + a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]), z];
          });
          const [p] = draped;
          for (let j = 1; j < draped.length - 1; j++) {
            const q = draped[j], r = draped[j + 1];
            if (Math.abs(crossXZ(q[0] - p[0], q[2] - p[2], r[0] - p[0], r[2] - p[2])) > 1e-9) {
              output.push(...p, ...q, ...r);
            }
          }
        }
      }
    }
    return true;
  }

  return { geometry, boundaries, heightAt, drapeTriangle };
}

// The part of the ground mesh inside a ring, cut exactly along it, and the cut edges for a skirt.
// A face the ring crosses is split along each edge that reaches it. The pieces inside are kept.
export function trimGround(source, ring) {
  const names = Object.keys(source.attributes), sizes = names.map((name) => source.attributes[name].itemSize);
  const at = names.indexOf('position'), offset = sizes.slice(0, at).reduce((sum, size) => sum + size, 0), width = sizes.reduce((sum, size) => sum + size, 0);
  const read = (i) => names.flatMap((name, k) => Array.from(source.attributes[name].array.subarray(i * sizes[k], (i + 1) * sizes[k])));
  const edges = ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
  const inside = (x, z) => edges.reduce((odd, [[ax, az], [bx, bz]]) => (az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az) ? !odd : odd, false);
  const split = (polygon, [[ax, az], [bx, bz]], sign) => {
    const side = (p) => sign * crossXZ(bx - ax, bz - az, p[offset] - ax, p[offset + 2] - az);
    const out = [];
    polygon.forEach((point, i) => {
      const previous = polygon.at(i - 1), before = side(previous), after = side(point);
      if ((before > 0 && after < 0) || (before < 0 && after > 0)) out.push(previous.map((value, k) => value + (point[k] - value) * before / (before - after)));
      if (after >= 0) out.push(point);
    });
    return out;
  };
  // Vertices keep their first index, so whole faces go on sharing them.
  const data = [], index = [], known = new Map(), rim = [], faces = source.index.array, p = source.attributes.position.array;
  const add = (point) => { data.push(...point); return data.length / width - 1; };
  const kept = (i) => { if (!known.has(i)) known.set(i, add(read(i))); return known.get(i); };
  const state = new Int8Array(p.length / 3).fill(-1);
  const isInside = (i) => (state[i] < 0 ? (state[i] = Number(inside(p[i * 3], p[i * 3 + 2]))) : state[i]);
  const boxes = edges.map(([a, b]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
  for (let i = 0; i < faces.length; i += 3) {
    const face = [faces[i], faces[i + 1], faces[i + 2]], xs = face.map((k) => p[k * 3]), zs = face.map((k) => p[k * 3 + 2]);
    const [left, top, right, bottom] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const near = edges.filter((_, k) => boxes[k][0] <= right && boxes[k][2] >= left && boxes[k][1] <= bottom && boxes[k][3] >= top);
    if (!near.length) {
      if (isInside(face[0])) index.push(...face.map(kept));
      continue;
    }
    let pieces = [face.map(read)];
    for (const edge of near) pieces = pieces.flatMap((piece) => [split(piece, edge, 1), split(piece, edge, -1)]).filter((piece) => piece.length > 2);
    for (const piece of pieces) {
      const x = piece.reduce((sum, v) => sum + v[offset], 0) / piece.length, z = piece.reduce((sum, v) => sum + v[offset + 2], 0) / piece.length;
      let area = 0;
      piece.forEach((v, k) => { const u = piece.at(k - 1); area += crossXZ(u[offset] - x, u[offset + 2] - z, v[offset] - x, v[offset + 2] - z); });
      if (Math.abs(area) < 1e-7 || !inside(x, z)) continue;
      const ids = piece.map(add);
      for (let k = 2; k < ids.length; k++) index.push(ids[0], ids[k - 1], ids[k]);
      piece.forEach((v, k) => {
        const u = piece.at(k - 1), mx = (u[offset] + v[offset]) / 2, mz = (u[offset + 2] + v[offset + 2]) / 2;
        if (near.some(([[ax, az], [bx, bz]]) => {
          const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), along = ((mx - ax) * dx + (mz - az) * dz) / length;
          return along > -.001 && along < length + .001 && [u, v].every((q) => Math.abs(crossXZ(dx, dz, q[offset] - ax, q[offset + 2] - az)) / length < .002);
        })) rim.push([u.slice(offset, offset + 3), v.slice(offset, offset + 3)]);
      });
    }
  }
  const geometry = new THREE.BufferGeometry();
  let from = 0;
  names.forEach((name, k) => {
    const values = new Float32Array(data.length / width * sizes[k]);
    for (let row = 0, o = 0; row < data.length; row += width) for (let c = 0; c < sizes[k]; c++) values[o++] = data[row + from + c];
    geometry.setAttribute(name, new THREE.BufferAttribute(values, sizes[k]));
    from += sizes[k];
  });
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return { geometry, rim };
}

// Subtract a convex CCW opening in XZ from non-indexed, world-space strips.
// Each cut emits only the outside piece. The remainder goes to the next edge.
// Remap vertex spans so GIS picking and finish queries use the same geometry.
export function cutSurfaceOpening(mesh, ring, spans = []) {
  const geometry = mesh.geometry, { position } = geometry.attributes;
  if (geometry.index || position.itemSize !== 3 || position.count % 3) throw Error(mesh.name);
  const xs=ring.map(v=>v[0]), zs=ring.map(v=>v[2]);
  const lo=Math.min(...xs), hi=Math.max(...xs), top=Math.min(...zs), bottom=Math.max(...zs);
  const src=position.array, edits=[];
  for(let i=0;i<src.length;i+=9) {
    if(Math.max(src[i],src[i+3],src[i+6])<lo || Math.min(src[i],src[i+3],src[i+6])>hi ||
       Math.max(src[i+2],src[i+5],src[i+8])<top || Math.min(src[i+2],src[i+5],src[i+8])>bottom) continue;
    let poly=[i,i+3,i+6].map(j=>[src[j],src[j+1],src[j+2]]);
    const out=[];
    for(let k=0;k<ring.length && poly.length>=3;k++) {
      const a=ring[k], b=ring[(k+1)%ring.length];
      const piece=clipToEdge(poly,a,b,-1);
      for(let j=2;j<piece.length;j++) out.push(...piece[0],...piece[j-1],...piece[j]);
      poly=clipToEdge(poly,a,b,1);
    }
    if(poly.length>=3) edits.push({i,out});
  }
  if(!edits.length) return false;
  const dest=new Float32Array(src.length+edits.reduce((n,e)=>n+e.out.length-9,0));
  let cursor=0,delta=0;
  for(const {i,out} of edits) {
    dest.set(src.subarray(cursor,i),cursor+delta);
    dest.set(out,i+delta);
    cursor=i+9;
    delta+=out.length-9;
  }
  dest.set(src.subarray(cursor),cursor+delta);
  const remap=n=>edits.reduce((v,e)=>v+(e.i<n*3 ? e.out.length/3-3 : 0),n);
  for(const span of spans) {
    const end=remap(span.start+span.count);
    span.start=remap(span.start);
    span.count=end-span.start;
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(dest,3));
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return true;
}
