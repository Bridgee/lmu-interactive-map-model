import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';

export const parkingStallLayerId = 'parking-stalls';

export function stallBands(dividers, rowId, use = 'unspecified') {
  return dividers.slice(1).flatMap((next, index) => {
    const previous = dividers[index];
    if (!previous || !next) return [];
    return [{ key: `${rowId}/${index + 1}`, ring_xz_m: [previous[0], next[0], next[1], previous[1]], use }];
  });
}

export function indexParkingPaint(mesh, areaId, sources, stalls, layoutId = areaId) {
  if (!mesh) return;
  mesh.userData.parkingStalls = stalls.map(({ key, ...stall }) => ({
    ...stall, id: `parking-stall/${layoutId}/${key}`, area_id: areaId, source_refs: sources,
    paint_mesh: mesh.name, basis: 'modeled_marking_layout',
  }));
}

// Spaces from the campus database name their lot, spaces from the paint their map area. Both lead to the area with a route
export function stallAreaId(stall, places = {}, endpoints = {}) {
  if (!stall.facility_name) return stall.area_id;
  return Object.keys(places).find((id) => places[id] === stall.area_id && endpoints[id]) ?? stall.area_id;
}

export const stallColors = { ordinary: '#f1b861', accessible: '#3f86e8', timed: '#3fa66a', blocked: '#8d8a84', unknown: '#cdbfae' };

export function buildParkingStallLayer(scene, terrain, painted = [], parking) {
  const points = [], colors = [], color = new THREE.Color();
  const kindOf = new Map(Object.entries(parking?.kinds ?? {}).flatMap(([kind, { stalls }]) => stalls.map((id) => [id, kind])));
  const pickPoints = [];
  const records = [];
  const add = (stalls) => {
    for (const stall of stalls) {
      const { ring_xz_m: ring } = stall;
      for (const [i, a] of ring.entries()) drapedStrip(points, a, ring[(i + 1) % ring.length], .14, terrain, .39);
      const kind = kindOf.get(stall.id) ?? 'ordinary';
      color.set(stallColors[kind] ?? stallColors.unknown);
      while (colors.length < points.length) colors.push(color.r, color.g, color.b);
      const corners = ring.map(([x, z]) => [x, terrain.heightAt(x, z) + .39, z]);
      pickPoints.push(...corners[0], ...corners[1], ...corners[2], ...corners[0], ...corners[2], ...corners[3]);
      records.push({ ...stall, kind, map_layer: parkingStallLayerId });
    }
  };
  scene.traverse((mesh) => add(mesh.userData.parkingStalls ?? []));
  // Stalls whose paint is drawn as plain lines, outlined from the campus database
  add(painted.map(({ facility, name, ...stall }) => ({ ...stall, facility_name: name, area_id: facility, use: 'unspecified' })));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const layer = new THREE.Mesh(geometry, material);
  layer.name = 'Indexed parking stall outlines';
  layer.visible = false;
  layer.userData.mapLayerId = parkingStallLayerId;
  const pickGeometry = new THREE.BufferGeometry();
  pickGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pickPoints, 3));
  // Keep the full stall interiors available to the raycaster without filling them on the map.
  const picker = new THREE.Mesh(pickGeometry, material);
  return { layer, picker, records, atFace: (index) => records[Math.floor(index / 2)] };
}
