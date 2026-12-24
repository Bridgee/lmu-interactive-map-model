import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { buildLifeSciencesGarden } from './life-sciences-garden.js?v=b5m';

import { lifeSciencesStoreys } from './life-sciences-north.js?v=b5m';

const box = new THREE.BoxGeometry(1, 1, 1);

export function lifeSciencesGeometry(feature, extrudeFootprint, foundation = 0) {
  const storeys = lifeSciencesStoreys(feature.footprint_xz_m, feature.height_m);
  // Keep one pickable solid and one shared exterior material under the original OSM ID.
  return storeys && mergeBuildingSolids(storeys.map(({ ring, from, to }) => {
    const floor = from ?? -foundation;
    return extrudeFootprint(ring, [], to - floor).translate(0, floor, 0);
  }));
}

export function lifeSciencesGreenRoof(terrain, base, buildingHeight = localRoofDatum(terrain, base)) {
  const group = new THREE.Group();
  group.name = 'Life Sciences · green roof, teaching terraces and mechanical roof';
  const green = new THREE.Group();
  green.name = 'Life Sciences · planted roof beds';
  group.add(green);
  const local = (elevation) => elevation - terrain.referenceElevation - base;
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9d99, roughness: 0.62 });
  const roofCap = new THREE.MeshStandardMaterial({ color: 0xd4d5ce, roughness: 0.81 });
  function mesh(name, shape, material, position, scale, parent = group) {
    const m = new THREE.Mesh(shape, material);
    m.name = name;
    m.position.set(...position);
    m.scale.set(...scale);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  buildLifeSciencesGarden(group, green, terrain, base);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  // The northern roof plan shows a cantilever cutout at this bay, not a stack over the open terrace.
  for (const [x, z, radius, elevation] of [[-99.3, -15, 0.55, 64.45],
    [-99.1, -6.1, 0.74, 64.52], [-99.4, 41.2, 0.8, 64.22], [-98.7, 48.2, 1.05, 64.89],
    [-98.8, 52.5, 0.86, 65.18], [-99.0, 56.5, 0.74, 64.75], [-98.6, 64.5, 0.69, 63.76]]) {
    const lower = buildingHeight-.03, h = Math.max(.3,Math.min(local(elevation),x>-102.7 ? local(65.05-.0296*(z+37.5)) : 1e9) - lower);
    mesh('LSB rooftop exhaust stack', cylinder, steel, [x, lower + h / 2, z], [radius, h, radius]);
    mesh('LSB exhaust stack cap', cylinder, roofCap, [x, lower + h, z], [radius + 0.1, 0.12, radius + 0.1]);
  }
  for (const [x, z, w, d, elevation] of [[-99.4, 3.2, 3.5, 6.3, 63.19], [-99.5, 22.2, 3.6, 7.3, 64.21],
    [-110.6, 74.6, 9.6, 7.2, 63.1]]) {
    const lower = buildingHeight-.03, h = Math.max(.3,Math.min(local(elevation),x>-102.7 ? local(65.05-.0296*(z+37.5)) : 1e9) - lower);
    mesh('LSB rooftop mechanical enclosure', box, steel, [x, lower + h / 2, z], [w, h, d]);
    mesh('LSB rooftop mechanical cap', box, roofCap, [x, lower + h + 0.049, z], [w + 0.27, 0.10, d + 0.28]);
  }
  return { group, green, top: local(65.24) };
}

function localRoofDatum(terrain, base) {
  return 60.83-terrain.referenceElevation-base;
}
