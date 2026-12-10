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

// Refine only cells that intersect the detailed DEM. Fan the transition cells to
// their shared edge vertices so the detailed and coarse meshes stay continuous.
export function terrainGrid([west, north, east, south], columns, rows, patches, elevation) {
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
  const refined = (x, z) => x >= 0 && x < cellColumns && z >= 0 && z < cellRows && dense[cellIndex(x, z)];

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
  for (let j = 0; j < cellRows; j++) {
    const z = north + j * dz;
    for (let i = 0; i < cellColumns; i++) {
      const x = west + i * dx;
      dense[cellIndex(i, j)] = Number(patches.some(({ bounds_xz_m: [left, top, right, bottom] }) =>
        x < right && x + dx > left && z < bottom && z + dz > top));
    }
  }
  for (let j = 0; j < cellRows; j++) {
    for (let i = 0; i < cellColumns; i++) {
      const x = i * units;
      const z = j * units;
      const cell = cellIndex(i, j);
      starts[cell] = indices.length;
      if (dense[cell]) {
        for (let v = 0; v < units; v += 2) {
          for (let u = 0; u < units; u += 2) quad(x + u, z + v, 2);
        }
        continue;
      }
      const neighbors = [refined(i - 1, j), refined(i, j + 1), refined(i + 1, j), refined(i, j - 1)];
      if (!neighbors.some(Boolean)) {
        quad(x, z, units);
        continue;
      }
      const edges = [[x, z, 0, 1], [x, z + units, 1, 0], [x + units, z + units, 0, -1], [x + units, z, -1, 0]];
      const ring = [];
      edges.forEach(([a, b, sx, sz], edge) => {
        const gap = neighbors[edge] ? 2 : units;
        for (let t = 0; t < units; t += gap) ring.push(vertex(a + sx * t, b + sz * t));
      });
      const center = vertex(x + units / 2, z + units / 2);
      for (let k = 0; k < ring.length; k++) indices.push(center, ring[k], ring[(k + 1) % ring.length]);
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
