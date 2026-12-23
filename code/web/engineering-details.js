import * as THREE from './vendor/three/three.module.min.js';
import { lifeSciencesTerrace, TERRACE_REFERENCE_HEIGHT } from './life-sciences.js?v=lsb-court-evening';
import { buildLifeSciencesAccess } from './life-sciences-access.js?v=gis-exhibit';
import { buildLifeSciencesPrefunction } from './life-sciences-prefunction.js?v=lsb-court-evening';
import { buildLifeSciencesCourtGlazing } from './life-sciences-court.js?v=lsb-court-evening';
import { clipSegment } from './model.js?v=bridge-walk';
import { drapeDetail, drapedStrip } from './campus-terrain.js?v=bridge-walk';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { signLettering } from './campus-sign-lettering.js';
import { buildEngineeringFrontages } from './engineering-frontages.js';

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);

export function buildEngineeringDetails(buildings, highways, terrain, quad, hannonCourt) {
  const group = new THREE.Group();
  const material = {
    glass: new THREE.MeshStandardMaterial({ color: 0x526f7a, roughness: 0.44 }),
    light: new THREE.MeshStandardMaterial({ color: 0xe2e3df, roughness: 0.89 }),
    screen: new THREE.MeshStandardMaterial({ color: 0xbfc6c7, roughness: 0.78 }),
    sash: new THREE.MeshStandardMaterial({ color: 0x819598, roughness: 0.90 }),
    asphalt: groundMaterial('asphalt'),
    sidewalk: groundMaterial('concrete', 0xc3bfb1),
    curb: new THREE.MeshStandardMaterial({ color: 0xad6759, roughness: 0.97 }),
    roadPaint: new THREE.MeshStandardMaterial({ color: 0xe5e1d5, roughness: 0.92 }),
  };
  material.glass.emissive.setHex(0xb4946c);
  material.glass.userData.nightGlow = 'evening';

  function add(name, color, dimensions, position) {
    const mesh = new THREE.Mesh(boxGeometry, material[color]);
    mesh.name = name;
    mesh.scale.set(...dimensions);
    mesh.receiveShadow = true;
    mesh.castShadow = dimensions[1] > 0.12 && color !== 'glass';
    mesh.position.set(...position);
    group.add(mesh);
    return mesh;
  }

  const lifeSciences = buildings.get('way/703233794');
  if (lifeSciences) {
    const start = group.children.length;
    // SV-02 (towards west): bands of glazing with pale perforated screens along Ignatian Circle.
    for (const y of [1.85, 5.05, 8.25]) {
      for (let i = 0; i < 17; i++) {
        const z = -7 + i * 5.15;
        const shift = y < 4 ? 0.85 : y < 7 ? -0.75 : 0;
        add('LSB east glazing', 'glass', [0.08, 2.68, 1.76], [-92.76, y, z + shift]);
        add('LSB east screen', 'screen', [0.095, 2.56, 1.06], [-92.71, y, z + shift - 1.49]);
        add('LSB east sash', 'sash', [0.10, 0.05, 1.80], [-92.70, y - 0.47, z + shift]);
      }
    }
    const terrace = lifeSciencesTerrace(lifeSciences.feature.height_m, terrain, lifeSciences.mesh.position.y);
    for (const [x, start, count] of (hannonCourt ? [] : [[-112.82, 37, 5]])) {
      for (let i = 0; i < count; i++) {
        const z = start + i * 4.05;
        for (const y of [1.65, 5.05, 8.45]) {
          add('LSB courtyard glazing', 'glass', [0.085, 2.70, 3.68], [x, y, z]);
          add('LSB courtyard frame', 'sash', [0.11, 0.045, 3.73], [x - 0.02, y - 0.42, z]);
        }
      }
    }
    const scale = lifeSciences.feature.height_m / TERRACE_REFERENCE_HEIGHT;
    for (const item of group.children.slice(start)) {
      item.position.y = item.position.y * scale + lifeSciences.mesh.position.y;
      item.scale.y *= scale;
    }
    terrace.position.y = lifeSciences.mesh.position.y;
    group.add(terrace);
    if (terrain) group.add(buildLifeSciencesAccess(terrain),
      buildLifeSciencesPrefunction(terrain,lifeSciences.mesh.position.y,lifeSciences.feature.height_m));
    if (terrain && hannonCourt) group.add(buildLifeSciencesCourtGlazing(terrain.referenceElevation));
    for (const part of group.children.slice(start)) part.userData.buildingOwnerId = lifeSciences.feature.id;
  }

  const pereira = buildings.get('way/420830480');
  if (pereira) {
    const start = group.children.length;
    // SV-02 (towards east): white horizontal eaves and ribbon windows behind the front lawn.
    const westWallX = (z) => -54.443 - (0.305 / 37.236) * (z - 2.618);
    const wallAngle = Math.atan2(-0.305, 37.236);
    const center = 21.2;
    for (const y of [1.72, 4.82]) {
      add('Pereira west ribbon glazing', 'glass', [0.105, 1.02, 34.5], [westWallX(center) - 0.035, y, center]).rotation.y = wallAngle;
      for (let z = 4.4; z < 38; z += 2.55) {
        add('Pereira west mullion', 'sash', [0.13, 1.06, 0.065], [westWallX(z) - 0.07, y, z]);
      }
      for (const offset of [-.34,.01,.35]) {
        add('Pereira west horizontal window frame', 'sash',[.14,.047,34.42],
          [westWallX(center)-.093,y+offset,center]).rotation.y=wallAngle;
      }
      add('Pereira west window sill','light',[.25,.087,34.6],
        [westWallX(center)-.12,y-.542,center]).rotation.y=wallAngle;
    }
    add('Pereira west light eave', 'light', [0.96, 0.28, 35.0], [westWallX(center) - 0.34, 6.15, center]).rotation.y = wallAngle;
    if (terrain) {
      // Follow the surveyed plan offsets. The two single-storey ends face west.
      for (const [side,x0,z0,x1,z1] of [
        ['north',-52.493,-24.736,-52.632,-5.35],
        ['south',-52.753,46.85,-52.946,66.708],
      ]) {
        const run = z1-z0, zMid = (z0+z1)/2;
        const grade = terrain.heightAt((x0+x1)/2,zMid) - pereira.mesh.position.y;
        const bay = (run-1.38)/6;
        function trim(name, material, depth, height, width, outset, y, z) {
          const x = x0+(x1-x0)*(z-z0)/run;
          const part = add('Pereira '+side+' wing · '+name,material,[depth,height,width],[x-outset,grade+y,z]);
          part.rotation.y = Math.atan2(x1-x0,run);
        }
        for (let i=0; i<6; i++) {
          const z = z0+.69+(i+.5)*bay;
          trim('window','glass',.10,2.21,bay-.19,.046,1.7,z);
          trim('mullion','light',.12,2.30,.09,.116,1.7,z);
          trim('transom','sash',.08,.056,bay-.19,.112,2.24,z);
          trim('sill','light',.28,.11,bay-.08,.105,.57,z);
        }
        trim('soffit edge','light',.55,.23,run-.35,.22,3.56,zMid);
      }
    }
    for (const item of group.children.slice(start)) item.position.y += pereira.mesh.position.y;
    if (quad && typeof document !== 'undefined') {
      const sign = signLettering('PEREIRA HALL', 3.29, .41, { color: '#555047', serif: true });
      const secondLine = signLettering('ENGINEERING', 2.76, .35, { color: '#555047', serif: true });
      const z = 9.5;
      const y = pereira.mesh.position.y + 3.40;
      for (const [lettering, elevation] of [[sign, y + .22], [secondLine, y - .22]]) {
        lettering.rotation.y = -Math.PI / 2;
        lettering.position.set(westWallX(z) - .12, elevation, z);
        group.add(lettering);
      }
    }
    for (const part of group.children.slice(start)) part.userData.buildingOwnerId = pereira.feature.id;
  }
  const ignatian = highways.find((way) => way.id === 'way/383830063');
  if (ignatian) {
    // SV-02/05–08: roadway and sidewalks follow the OSM centerline. Widths and marks are visual estimates.
    // Kerbs measured in the lidar put this street at about 10.9 m from the Burns bend to the Foley Annex.
    // Satellite views add a loading bay on the Life Sciences side. Earlier the asphalt was drawn up to 16 m wide,
    // with a jump at each map node. The outer edges of both sidewalks stay where they were.
    const way = ignatian.centerline_xz_m;
    const { smoothstep, lerp } = THREE.MathUtils;
    const outer = z => lerp(3.15,6.65,smoothstep(z,-50.448,-46.832)) + 1.35*smoothstep(z,-46.832,-27) - 3.625*smoothstep(z,43,71.32);
    const east = z => lerp(3.15,5.45,smoothstep(z,-50.448,-45.2)) - 1.075*smoothstep(z,46,71.32);
    const west = z => east(z) + 2.4*smoothstep(z,-24.5,-20.5)*(1-smoothstep(z,21,25));
    const strips = new Map();
    for (let i = 1; i < way.length; i++) {
      const segment = clipSegment(way[i - 1], way[i], [-93, -50.448, -61, 71.322]);
      if (!segment) continue;
      const [x1, z1, x2, z2] = segment;
      const pieces = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.2));
      const [wide1, wide2] = [outer(z1), outer(z2)];
      const at = t => {
        const x = lerp(x1,x2,t), z = lerp(z1,z2,t), rim = lerp(wide1,wide2,t);
        return { x, z, l: -west(z), r: east(z), lo: -rim-2.225, ro: rim+2.38 };
      };
      for (let k = 0; k < pieces; k++) {
        const p = at(k/pieces), q = at((k+1)/pieces);
        const addStrip = (label, material, from, to, top) => {
          if (!strips.has(label)) strips.set(label, { material, positions: [] });
          const { positions } = strips.get(label), lift = .17 + top;
          const [a,b,c,d] = [[p,from],[p,to],[q,from],[q,to]].map(([s,edge]) => [s.x+edge(s),lift,s.z]);
          for (const face of [[a,b,c],[b,d,c]]) {
            if (terrain?.drapeTriangle?.(positions,...face)) continue;
            for (const [x,y,z] of face) positions.push(x,(terrain?.heightAt(x,z) ?? -.17)+y,z);
          }
        };
        addStrip('Ignatian asphalt surface', 'asphalt', s => s.l, s => s.r, 0.034);
        addStrip('Life Sciences sidewalk', 'sidewalk', s => s.lo, s => s.l+.025, 0.039);
        addStrip('Pereira sidewalk', 'sidewalk', s => s.r-.02, s => s.ro, 0.039);
        // Leave the Facilities drive mouth open on the east side.
        if (Math.max(p.z,q.z) < 70) addStrip('Ignatian painted curb', 'curb', s => s.r-.01, s => s.r+.13, 0.045);
      }
    }
    for (const [label, { material, positions }] of strips) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.computeVertexNormals();
      if (material !== 'curb') setGroundUV(geometry);
      const strip = add(label,material,[1,1,1],[0,0,0]);
      strip.geometry = geometry;
      strip.userData.walkFinish = true;
      strip.castShadow = false;
    }
    // OSM way/816965811 and the light band in the May 2022 NAIP photo, in line with the walks on both sides
    for (let x = -82.2; x <= -74.4; x += 1.1) {
      const stripe = add('Ignatian crosswalk stripe · way/816965811', 'roadPaint', [0.58, 0.009, 2.8], [x, 0.037, -46.82]);
      if (terrain) drapeDetail(stripe, terrain,.184);
    }
  }
  if (terrain && quad) {
    if (quad.exteriors) group.add(buildEngineeringFrontages(terrain, quad.exteriors));
    const doolan = buildings.get('way/420829697');
    if (doolan) {
      const start = group.children.length;
      const roof = quad.doolan_main_roof_elevation_m - terrain.referenceElevation;
      for (const [x, z, w, d, h] of quad.doolan_roof_equipment) {
        add('Doolan Hall · rooftop equipment curb', 'light', [w + .16, .16, d + .16], [x, roof + .07, z]);
        add('Doolan Hall · rooftop equipment enclosure', 'screen', [w, h, d], [x, roof + .13 + h / 2, z]);
        add('Doolan Hall · rooftop louver', 'sash', [.063, h * .60, d - .20], [x - w / 2, roof + .13 + h / 2, z]);
      }
      for (const part of group.children.slice(start)) part.userData.buildingOwnerId = doolan.feature.id;
    }
    if (doolan && quad.doolan_access) {
      const towerLouver = quad.doolan_main_roof_elevation_m - terrain.referenceElevation + 2.26;
      for (const z of [20.27,21.92]) {
        add('Doolan Hall · east tower vent surround','light',[.13,.82,1.12],[10.52,towerLouver,z]);
        for (let k=-3;k<=3;k++) {
          add('Doolan Hall · east tower vent louver','sash',[.10,.037,.94],[10.60,towerLouver+.098*k,z]);
        }
      }
    }
    const grass = groundMaterial('grass', 0x788e52);
    const concrete = groundMaterial('concrete', 0xc7beaf);
    const curb = groundMaterial('concrete', 0xaba67f);
    function mesh(name, material, positions) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      setGroundUV(geometry);
      const part = new THREE.Mesh(geometry, material);
      part.name = name;
      part.receiveShadow = true;
      group.add(part);
    }
    for (const [label, top, bottom, width] of quad.lawns) {
      const positions = [];
      const divisions = Math.ceil(width / 1.15);
      const dx = bottom[0] - top[0], dz = bottom[1] - top[1];
      const length = Math.hypot(dx, dz);
      for (let column = 0; column < divisions; column++) {
        const offset = ((column + .5) / divisions - .5) * width;
        const shift = ([x, z]) => [x + offset * dz / length, z - offset * dx / length];
        drapedStrip(positions, shift(top), shift(bottom), width / divisions, terrain, () => .142);
      }
      mesh('Engineering · ' + label, grass, positions);
    }
    for (const [label, points, width] of quad.concrete_walks) {
      const top = [], edge = [];
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1], b = points[j];
        drapedStrip(top, a, b, width, terrain, .224);
        const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
        for (const direction of [-1, 1]) {
          const x = direction * dz / length * width / 2, z = -direction * dx / length * width / 2;
          const point = (p, lift) => [p[0] + x, terrain.heightAt(p[0] + x, p[1] + z) + lift, p[1] + z];
          const highA = point(a, .224), highB = point(b, .224), lowA = point(a, .085), lowB = point(b, .085);
          edge.push(...highA, ...lowA, ...highB, ...highB, ...lowA, ...lowB);
        }
      }
      mesh('Engineering · ' + label + ' concrete panels', concrete, top);
      mesh('Engineering · ' + label + ' concrete edge', curb, edge);
    }
    const [x, z, width, depth] = quad.planter;
    const ground = terrain.heightAt(x, z);
    for (const direction of [-1, 1]) {
      add('Pereira Quad · square planter edge', 'light', [width, .20, .22], [x, ground + .24, z + direction * depth / 2]);
      add('Pereira Quad · square planter edge', 'light', [.22, .20, depth], [x + direction * width / 2, ground + .24, z]);
    }
    for (const [trunkX, trunkZ, stature, spread] of quad.trees) {
      const y = terrain.heightAt(trunkX, trunkZ);
      const bark = new THREE.MeshStandardMaterial({ color: 0x796953, roughness: 1 });
      const leaf = new THREE.MeshStandardMaterial({ color: 0x557147, roughness: 1, flatShading: true });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(stature * .02, stature * .03, stature * .6, 9), bark);
      trunk.position.set(trunkX, y + stature * .33, trunkZ);
      trunk.castShadow = true;
      group.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), leaf);
      crown.position.set(trunkX, y + stature * .74, trunkZ);
      crown.scale.set(spread, stature * .32, spread * .86);
      crown.castShadow = crown.receiveShadow = true;
      group.add(crown);
    }
  }
  return group;
}
