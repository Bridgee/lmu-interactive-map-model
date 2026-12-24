import { areaSwitch, keepAboveGround, travelAreaFeatureId, travelAreaLayerId } from './campus-map-layers.js';
import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=ground-extent-2';

const PALETTES = {
  walk: { fill: 0x2c8278, line: 0x195d55 },
  drive: { fill: 0xb2753d, line: 0x884d27 },
};
const GARAGE = { fill: 0x7a5a86, line: 0x553a60 };
const FAINT = .2;

function fillTriangle(out, a, b, c, divisions, terrain) {
  if (divisions === 0) {
    for (const { x, y: z } of [a, b, c]) out.push(x, terrain.heightAt(x, z) + 0.26, z);
    return;
  }
  const ab = a.clone().lerp(b, 0.5);
  const bc = b.clone().lerp(c, 0.5);
  const ca = c.clone().lerp(a, 0.5);
  const next = divisions - 1;
  fillTriangle(out, a, ab, ca, next, terrain);
  fillTriangle(out, ab, b, bc, next, terrain);
  fillTriangle(out, bc, c, ca, next, terrain);
  fillTriangle(out, ab, bc, ca, next, terrain);
}

function makeGeometry(positions) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeBoundingBox();
  return geometry;
}

function polygonMesh(record, terrain, fill, line) {
  const surface = Number.isFinite(record.surface_elevation_m)
    ? { heightAt: () => record.surface_elevation_m - terrain.referenceElevation - 0.20 } : terrain;
  const ring = record.ring_xz_m;
  const closed = ring[0].every((value, i) => value === ring.at(-1)[i]) ? ring : [...ring, ring[0]];
  const outline = closed.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z));
  if (outline.length < 3) return null;
  const triangles = THREE.ShapeUtils.triangulateShape(outline, []);
  const maxLength = Math.max(1, ...triangles.flatMap(([a, b, c]) =>
    [outline[a].distanceTo(outline[b]), outline[b].distanceTo(outline[c]), outline[c].distanceTo(outline[a])]));
  const spacing = record.osmId ? 8 : 3.5;
  const subdivide = THREE.MathUtils.clamp(Math.ceil(Math.log2(maxLength / spacing)), 0, 4);
  const positions = [];
  for (const [a, b, c] of triangles) {
    const [p, q, r] = [outline[a], outline[b], outline[c]];
    if (!surface.drapeTriangle?.(positions, [p.x, .26, p.y], [q.x, .26, q.y], [r.x, .26, r.y])) {
      fillTriangle(positions, p, q, r, subdivide, surface);
    }
  }
  if (!positions.length) return null;
  const border = [];
  for (let i = 1; i < closed.length; i++) drapedStrip(border, closed[i - 1], closed[i], 0.24, surface, record.mode === 'walk' ? .39 : .36, .01, true);

  const mesh = new THREE.Mesh(makeGeometry(positions), fill.clone());
  const edge = new THREE.Mesh(makeGeometry(border), line);
  mesh.name = record.name;
  mesh.userData = { ...record, featureId: travelAreaFeatureId(record.id), mapLayerId: travelAreaLayerId(record.mode),
    geometry_basis: 'area_outline' };
  mesh.renderOrder = 2;
  edge.renderOrder = 3;
  mesh.add(edge);
  return mesh;
}

function parkingRecord(area, facility) {
  return {
    id: area.id,
    name: facility?.name ?? area.name ?? (area.parking === 'street_side' ? 'On-street parking' : 'Mapped parking area'),
    ring_xz_m: area.footprint_xz_m,
    mode: 'drive',
    detail: facility ? undefined : 'Check posted stall markings and lot signs.',
    osmId: area.id,
    access: area.access,
  };
}

export function mobilityAreaOutlines(landSurfaces, sites, parkingFacilities = {}) {
  return [
    ...sites,
    ...landSurfaces.filter(({ surface }) => surface === 'parking').map((area) => parkingRecord(area, parkingFacilities[area.id])),
    ...landSurfaces.filter(({ surface }) => ['pedestrian_area', 'drivable_area'].includes(surface))
      .map(({ id, name, footprint_xz_m: ring, surface, access }) => {
        const mode = surface === 'pedestrian_area' ? 'walk' : 'drive';
        return { id, name: name ?? 'Mapped travel area', mode, ring_xz_m: ring, osmId: id, access };
      }),
  ];
}

export function bindGarageSurface(mesh, config, ring) {
  mesh.userData.garageSurface = {
    ...config, ring_xz_m: ring, name: mesh.name, model_feature_id: travelAreaFeatureId(config.id),
    geometry_basis: 'model_surface', material: mesh.material.userData.gisFinish,
  };
  mesh.userData.featureId = travelAreaFeatureId(config.id);
  return mesh;
}

export function buildMobilityAreas(terrain, landSurfaces, sites, scene, parkingFacilities) {
  const records = mobilityAreaOutlines(landSurfaces, sites, parkingFacilities);
  const modelAreas = new Map();
  scene.traverse((mesh) => {
    if (mesh.userData.garageSurface) modelAreas.set(mesh, mesh.userData.garageSurface);
  });
  scene.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.name = 'Paved pedestrian areas, vehicle areas and parking';
  const layers = {};
  const meshes = new Map();
  for (const [mode, palette] of Object.entries(PALETTES)) {
    const layer = new THREE.Group();
    const fill = new THREE.MeshBasicMaterial({
      color: palette.fill, opacity: FAINT, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
    });
    const line = new THREE.MeshBasicMaterial({
      color: palette.line, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    for (const record of records.filter((record) => record.mode === mode)) {
      const mesh = polygonMesh(record, terrain, fill, line);
      if (!mesh) continue;
      layer.add(mesh);
      meshes.set(record.id, mesh);
    }
    for (const [source, record] of modelAreas) {
      if (record.mode !== mode) continue;
      const overlayLift = .05;
      const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld).translate(0, overlayLift, 0);
      geometry.computeBoundingBox();
      const mesh = new THREE.Mesh(geometry, fill.clone());
      mesh.name = record.name;
      const bounds = geometry.boundingBox;
      const range = [bounds.min.y, bounds.max.y].map((y) => Number((y + terrain.referenceElevation - overlayLift).toFixed(3)));
      mesh.userData = { ...record, featureId: record.model_feature_id, mapLayerId: travelAreaLayerId(mode),
        overlay_lift_m: overlayLift, elevation_range_m: range, surface_elevation_m: range[0] === range[1] ? range[0] : null };
      mesh.renderOrder = 2;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 180),
        new THREE.LineBasicMaterial({ color: palette.line, depthWrite: false, toneMapped: false }));
      outline.renderOrder = 3;
      mesh.add(outline);
      layer.add(mesh);
      meshes.set(record.id, mesh);
    }
    layer.visible = false;
    layers[mode] = layer;
    group.add(layer);
  }
  // One color per switch of the map panel
  for (const mesh of meshes.values()) {
    const color = { 'area-garages': GARAGE, 'area-lots': PALETTES.drive }[areaSwitch(mesh.userData, parkingFacilities)];
    if (!color) continue;
    mesh.material.color.set(color.fill);
    const [edge] = mesh.children;
    edge.material = edge.material.clone();
    edge.material.color.set(color.line);
  }
  keepAboveGround(group);
  function highlight(record) {
    for (const [id, mesh] of meshes) {
      const selected = id === record?.id;
      const throughStructure = selected && mesh.userData.geometry_basis === 'model_surface';
      mesh.material.depthTest = !throughStructure;
      mesh.material.opacity = throughStructure ? .5 : selected ? .42 : FAINT;
      mesh.renderOrder = throughStructure ? 4 : 2;
    }
  }
  return { group, layers, meshes, highlight };
}
