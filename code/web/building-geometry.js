import * as THREE from './vendor/three/three.module.min.js';

// How far the outline was moved to its measured walls. Fixed numbers in the drawing code were read on the first outline
export const buildingShift = (feature) => feature?.position_review?.shift_xz_m ?? [0, 0];

export function mergeBuildingSolids(parts) {
  const solids = parts.map((part) => part.index ? part.toNonIndexed() : part);
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const attributes = solids.map((part) => part.getAttribute(name).array);
    const combined = new Float32Array(attributes.reduce((sum, array) => sum + array.length, 0));
    let offset = 0;
    for (const attribute of attributes) {
      combined.set(attribute, offset);
      offset += attribute.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(combined, 3));
  }
  for (const [i, part] of parts.entries()) {
    part.dispose();
    if (solids[i] !== part) solids[i].dispose();
  }
  return merged;
}

function twiceProjectedTriangleArea([x, , z], [u, , v], [w, , q]) {
  return (v - z) * (w - x) - (u - x) * (q - z);
}

export function triangulateElevatedRings(rings) {
  const paths = rings.map((ring) => ring.slice(0, -1));
  const vertices = paths.flat();
  const triangulate = (axisSign) => {
    const [outline, ...holes] = paths.map((ring) => ring.map(([x, , z]) => new THREE.Vector2(x, axisSign * z)));
    return THREE.ShapeUtils.triangulateShape(outline, holes);
  };
  let triangles = triangulate(-1);
  if (paths.length > 1) {
    const [outerArea, ...holeAreas] = paths.map((ring) => Math.abs(ring.slice(1, -1).reduce(
      (area, point, i) => area + twiceProjectedTriangleArea(ring[0], point, ring[i + 2]), 0,
    )));
    const targetArea = outerArea - holeAreas.reduce((sum, area) => sum + area, 0);
    const areaError = (faces) => Math.abs(targetArea - faces.reduce((sum, [a, b, c]) =>
      sum + Math.abs(twiceProjectedTriangleArea(vertices[a], vertices[b], vertices[c])), 0));
    const error = areaError(triangles);
    if (error > Math.max(1e-7, targetArea * 1e-8)) {
      // Earcut's hole bridge can yield overlapping faces for concave rings. Try the reflected
      // projection so it chooses a different bridge while the real 3D vertices stay in place.
      const reflected = triangulate(1);
      if (areaError(reflected) < error) triangles = reflected;
    }
  }
  return triangles.flatMap(([a, b, c]) => {
    return twiceProjectedTriangleArea(vertices[a], vertices[b], vertices[c]) > 0
      ? [...vertices[a], ...vertices[b], ...vertices[c]]
      : [...vertices[a], ...vertices[c], ...vertices[b]];
  });
}
