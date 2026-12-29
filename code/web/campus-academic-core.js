import * as THREE from './vendor/three/three.module.min.js';
import { addPlantFront } from './hilton-passage.js?v=b8a';
import { buildCommunicationArtsEntries, buildCommunicationArtsGround } from './communication-arts-entries.js?v=b7a';
import { buildLeaveySouthCourtFacade, buildLeaveySouthCourtGround } from './leavey-south-court.js?v=b8a';
import { finishLeaveyChapel } from './leavey-chapel-frontage.js?v=leavey-chapel';
import { buildingShift, mergeBuildingSolids } from './building-geometry.js';
import { buildVonDerAheRoof } from './von-der-ahe-roof.js?v=library-roofs';
import { finishFoleyAnnex } from './foley-annex.js?v=b8a';
import { finishNorthHallTheatre } from './campus-native-meadows.js?v=b8a';
import { finishEastAnnexBuilding } from './campus-eastern-aisle.js?v=b8a';
import { addLeaveyCenterFacade, buildLeaveyCenterApproaches } from './leavey-center-approaches.js?v=b8a';
import { finishBurnsCourtyard, finishHoganFrontage, buildDunningLevels } from './burns-fine-arts-court.js?v=b8a';
import { buildMappedStairs } from './campus-stairs.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { signLettering } from './campus-sign-lettering.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

const cube = new THREE.BoxGeometry(1, 1, 1);
const material = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const concrete = material(0xe2ded1);
const brick = material(0xa18364);
const yellowBrick = material(0xc5a375);
const tan = material(0xbfa887);
const glass = material(0x43545d, 0.53);
glass.userData.windowLight = true;
const frame = material(0x908b7d, 0.71);
const teal = material(0x416c78, 0.77);
const cap = material(0xd2cec2);
const walk = material(0xc3bdb1);
const mulch = material(0x77715b);
const roofEquipment = material(0x8a8d88);
const formworkSeam = material(0x959084);
const formworkTies = material(0x625e55);
const casting = [material(0xb3ac9d), material(0xb8b1a2), material(0xafa99c)];
const vineLeaf = new THREE.IcosahedronGeometry(1, 1);
const vineGreen = [material(0x4d6439), material(0x6d7842)];
const vineWood = material(0x514c34);

function box(parent, finish, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(cube, finish);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function screenMaterial() {
  if (typeof document === 'undefined') return brick;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ac8d69';
  ctx.fillRect(0, 0, 256, 96);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 32; col++) {
      ctx.fillStyle = (col + row * 5) % 7 === 0 ? '#5f4938' : '#664f3d';
      ctx.fillRect(2 + col * 8, 1 + row * 8, 4, 5);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
}

function contains(x, z, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i];
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside;
  }
  return inside;
}

function referenceSign(parent, text, x, y, z, heading, width, height, options) {
  if (typeof document === 'undefined') return;
  const sign = signLettering(text, width, height, options);
  sign.name = Array.isArray(text) ? text.join(' ') : text;
  sign.position.set(x, y, z);
  sign.rotation.y = Math.PI - THREE.MathUtils.degToRad(heading);
  parent.add(sign);
}

function openings(parent, kind, feature, layout, local, terrain, base) {
  const parts = layout.zones.flatMap((zone) => zone.parts.map((rings) => ({ zone, rings })));
  const screens = kind === 'seaver' ? screenMaterial() : brick;
  const pose = new THREE.Object3D();
  const batches = new Map();
  const exteriors = kind === 'seaver'
    ? parts.filter(({ zone }) => !zone.shell).map(({ rings: [outer] }) => outer)
    : [feature.footprint_xz_m];
  const courtyards = feature.inner_rings_xz_m ?? [];
  for (const ring of [...exteriors, ...courtyards]) {
    const innerCourt = courtyards.includes(ring);
    const side = Math.sign(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0))
      * (innerCourt ? -1 : 1);
    for (let i = 1; i < ring.length; i++) {
      const [x, z] = ring[i - 1], [u, v] = ring[i];
      const face = layout.south_glazed_frontage?.face_xz_m;
      if (!innerCourt && face && face.every(([a, b]) =>
        Math.hypot(x - a, z - b) < .07 || Math.hypot(u - a, v - b) < .07)) continue;
      if (layout.dunning_elevations && innerCourt && ring.some(([cx,cz]) => cx < -279 && cz > 40 && cz < 59)
        && (Math.min(x,u)<-279.5 || (Math.min(z,v)>58 && Math.max(z,v)<58.5)
          || (Math.max(z,v)<41 && x>-278 && u>-278))) continue;
      const dx = u - x, dz = v - z;
      const length = Math.hypot(dx, dz);
      if (length < 1.6) continue;
      const nx = side * dz / length, nz = -side * dx / length;
      pose.rotation.y = -Math.atan2(dz, dx);
      const bays = Math.max(1, Math.round(length / (kind === 'seaver' ? 7.1 : kind === 'von' ? 7.3 : 5.0)));
      const width = length / bays;
      function panel(finish, t, y, w, h, d, out = 0.05) {
        let matrices = batches.get(finish);
        if (!matrices) batches.set(finish, matrices = []);
        pose.position.set(x + dx * t + nx * out, y, z + dz * t + nz * out);
        pose.scale.set(w, h, d);
        pose.updateMatrix();
        matrices.push(pose.matrix.clone());
      }
      for (let bay = 0; bay < bays; bay++) {
        const position = (bay + 0.5) / bays;
        const xx = x + dx * position, zz = z + dz * position;
        if (layout.hogan_west && !innerCourt && nx < -.8 && xx < -301.5 && zz > 43.12 && zz < 87.73) continue;
        const section = parts.find(({ rings: [outer, ...holes] }) =>
          contains(xx - nx * 0.12, zz - nz * 0.12, outer)
          && !holes.some((hole) => contains(xx - nx * 0.12, zz - nz * 0.12, hole)));
        if (!section || section.zone.shell) continue;
        const roof = local(section.zone.roof_elevation_m);
        const ground = terrain.heightAt(xx + nx * 0.33, zz + nz * 0.33) - base;
        const span = roof - ground;
        const lengthwise = Math.abs(nx) > 0.75;
        if (kind === 'seaver') {
          const screened = section.zone.id === 'south-wing' && lengthwise;
          if (screened) {
            for (const fraction of [0.26, 0.52, 0.78]) {
              const y = ground + span * fraction;
              panel(glass, position, y, width - 0.32, 0.87, 0.11, 0.095);
              panel(screens, position, y + 1.39, width - 0.32, 1.82, 0.108, 0.095);
              for (let f = 1; f <= 8; f++) {
                const offset = position + (f / 9 - 0.5) * (width - 0.24) / length;
                panel(concrete, offset, y + 0.06, 0.145, 1.03, 0.28, 0.13);
              }
            }
          } else {
            panel(brick, position, ground + span * 0.51, width - 0.16, span * 0.90, 0.105);
            if (nx > 0.7 && section.zone.id === 'north-wing') {
              panel(glass, position, ground + span * 0.30, width * 0.77, 0.95, 0.12, 0.11);
            }
            panel(concrete, position, ground + span * 0.50, width + 0.028, 0.20, 0.15, 0.074);
          }
          panel(concrete, bay / bays + 0.014 / length, (ground + roof) / 2, 0.24, span, 0.21, 0.095);
          panel(concrete, position, roof - 0.12, width + 0.065, 0.23, 0.18, 0.09);
        } else if (kind === 'von') {
          const lower = section.zone.id !== 'main-roof';
          const facingMall = nx > 0.65 && zz < -50 && zz > -94;
          panel(brick, position, roof - (lower ? 0.8 : 2.1), width - 0.44, lower ? 0.83 : 3.4, 0.11);
          if (lower || facingMall || nz > 0.5) {
            const y = ground + (lower ? 1.80 : 2.03);
            panel(glass, position, y, width - 0.58, lower ? 2.35 : 2.50, 0.14, 0.105);
            for (const f of [-0.27, 0, 0.27]) panel(frame, position + f * width / length, y, 0.068, 2.45, 0.16, 0.18);
          }
          panel(concrete, bay / bays + 0.016 / length, (ground + roof) / 2, 0.34, span, 0.30, 0.12);
          panel(concrete, position, ground + span * 0.55, width, 0.26, 0.26, 0.13);
        } else if (kind === 'communication') {
          const stage = section.zone.id === 'soundstage';
          const eastOffice = section.zone.id === 'east-block' && (nz > 0.65 || nx > 0.65);
          panel(frame, bay / bays + 0.024 / length, ground + span * 0.5, 0.042, span - 0.20, 0.032, 0.024);
          panel(cap, position, roof - 0.16, width + 0.02, 0.25, 0.12, 0.07);
          if (stage) {
            for (const fraction of [0.33, 0.69]) {
              panel(frame, position, ground + span * fraction, width, 0.036, 0.032, 0.024);
            }
          }
          if (eastOffice) {
            const entry = layout.exterior_entries?.east;
            const belowEntryHeader = entry && nx > .65 && Math.abs(zz - entry.xz_m[1]) < (entry.width_m + width) / 2;
            const windowHeights = belowEntryHeader ? [ground + 6.55, roof - 1.5] : [ground + 2.05, ground + 6.55, roof - 1.5];
            for (const y of windowHeights) {
              panel(glass, position, y, width * 0.63, 1.72, 0.087);
              panel(concrete, position, y - 0.87, width * 0.75, 0.18, 0.24, 0.10);
              panel(frame, position, y, 0.058, 1.74, 0.10, 0.12);
            }
          }
        } else if (['north-hall', 'daum-annex', 'research-annex'].includes(kind)) {
          panel(cap, position, roof - 0.098, width + 0.026, 0.19, 0.17, 0.085);
          if (kind === 'daum-annex') {
            const ribs = Math.max(2, Math.round(width / 0.43));
            for (let r = 0; r < ribs; r++) {
              panel(cap, position + ((r + 0.5) / ribs - 0.5) / bays, ground + span * 0.5,
                0.035, span - 0.19, 0.064);
            }
          }
          const levels = kind === 'north-hall' ? [span - 1.82, 1.48] : [1.70];
          const surveyedFace = (nx > 0.70 && (layout.daum_annex_east || layout.north_hall_east || layout.research_annex_front))
            || (nz < -0.70 && layout.research_annex_front);
          for (const y of levels) {
            if (surveyedFace || (nx < 0.50 && Math.abs(nz) < 0.55)) continue;
            const w = Math.min(1.88, width * 0.58);
            panel(frame, position, ground + y, w + 0.12, 1.26, 0.085);
            panel(glass, position, ground + y, w, 1.10, 0.044, 0.105);
            panel(cap, position, ground + y - 0.65, w + 0.19, 0.13, 0.21, 0.14);
            panel(frame, position, ground + y, 0.042, 1.13, 0.054, 0.13);
          }
          if (kind === 'research-annex') {
            for (let h = 0.40; h < span - 0.20; h += 0.41) {
              panel(cap, position, ground + h, width, 0.023, 0.034, 0.025);
            }
          }
        } else if (kind === 'leavey-hall' || kind === 'leavey-chapel') {
          const north = nz < -0.6, towardsCourt = (nx > 0.55 && xx < -350 && zz > 20 && zz < 40)
            || (Math.abs(nz) > 0.55 && zz > 18 && zz < 42 && xx > -364);
          panel(cap, position, roof - 0.11, width + 0.05, 0.19, 0.15, 0.063);
          if (kind === 'leavey-chapel' && length > 1.8) {
            panel(glass, position, roof - 0.88, Math.min(width * 0.48, 1.43), 0.55, 0.075);
            panel(cap, position, roof - 0.56, width * 0.74, 0.105, 0.33, 0.134);
          } else if (north) {
            panel(frame, bay / bays + 0.031 / length, ground + span * 0.5, 0.085, span - 0.22, 0.038, 0.036);
          } else if (towardsCourt || nx > 0.80) {
            const court=layout.exterior_review?.south_court;
            if (court && nz > .8 && Math.abs(zz-court.wall_xz_m[0][1])<.2 &&
                Math.abs(xx-court.canopy_center_x_m)<court.canopy_width_m/2+.28) continue;
            if (kind === 'leavey-hall' && layout.exterior_review?.east_windows.some(({wall_x_m: wx,center_z_m:wz}) =>
              Math.abs(wx-xx)<.36 && Math.abs(wz-zz)<2.36)) continue;
            panel(glass, position, ground + 1.90, width * 0.68, 2.30, 0.08, 0.083);
            panel(frame, position, ground + 1.90, 0.057, 2.31, 0.09, 0.145);
            panel(cap, position, ground + 3.13, width * 0.78, 0.17, 0.39, 0.153);
          }
        } else if (kind.startsWith('hilton')) {
          const entry = kind === 'hilton' && Math.abs(xx + 376.7) < 4.5 && nz > 0.20;
          const westWall = kind === 'hilton' && nx < -0.72 && xx < -388;
          const survey = layout.surveyed_concrete;
          const northBlind = survey && nz < -.68 && zz < -171.5 &&
            survey.north_blind_limits_x_m.some(([a,b]) => xx >= a && xx <= b);
          const southBlind = survey?.south_blind_limits_x_m && nz > .6 && zz > -143 &&
            survey.south_blind_limits_x_m.some(([a,b]) => xx >= a && xx <= b);
          // Solid side walls of the covered passage and the service front of the plant: no windows
          const passageWall = Math.abs(nx) > .7 && xx > -347.5 && xx < -335.5;
          const plantRecess = kind === 'hilton-east' && Math.abs(nz) > .7 && xx > -328.5 && zz > -167 && zz < -148;
          if (passageWall || plantRecess || kind === 'hilton-east' && nx > .7) {
            for (let level = passageWall ? .1 : 5.6; level + 1.2 < span; level += 1.25) panel(formworkSeam, position, ground + level, width, .03, .04, .03);
            if (passageWall) for (const f of [-.33, 0, .33]) panel(cap, position + f * width / length, ground + 6.2 + (span - 6.2) / 2, .75, Math.max(.4, span - 6.4), .5, .1);
            panel(cap, position, roof - .13, width + .03, .31, .35, .13);
            continue;
          }
          if (survey && (westWall || northBlind || southBlind)) {
            const louver = westWall && survey.west_louver_z_m.some((z) => Math.abs(zz - z) < width * .51);
            const height = Math.min(southBlind ? 4.8 : westWall ? 5.9 : 6.3, span - 2.65);
            panel(cap, bay / bays + .024 / length, ground + span / 2 + .16,
              .42, span + .26, .48, .17);
            panel(concrete, position, ground + .30, width + .022, .56, .38, .09);
            panel(cap, position, ground + height + .36, width + .018, .61, .55, .19);
            for (let level = .65, j = 0; level + .48 < height; level += 1.02, j++) {
              const panelWidth = width - .47;
              panel(casting[(j + bay * 2) % casting.length], position, ground + level + .50,
                panelWidth, .984, .066, .057);
              panel(formworkSeam, position, ground + level, panelWidth, .027, .033, .10);
              if (louver && level >= 2.1) continue;
              for (const x of [-.29, -.10, .10, .29]) {
                panel(formworkTies, position + x * width / length, ground + level + .81, .044, .035, .018, .099);
              }
            }
            if (louver) {
              panel(formworkTies, position, ground + 4.10, width * .78, 2.11, .12, .119);
              for (let slat = 0; slat < 17; slat++) panel(frame, position, ground + 3.13 + slat * .12,
                width * .74, .037, .10, .205);
            }
            for (let y = ground + height + 1.52; y < roof - .66; y += 3.0) {
              const paneWidth = width * .70;
              panel(glass, position, y, paneWidth, 1.58, .088, .067);
              panel(frame, position, y, .065, 1.56, .092, .14);
              panel(cap, position, y + .86, paneWidth + .25, .17, .35, .205);
              panel(concrete, position, y - .86, paneWidth + .15, .15, .24, .14);
            }
            panel(cap, position, roof - .13, width + .03, .31, .35, .13);
            continue;
          }
          if (westWall) {
            const capY = roof - 0.16;
            panel(cap, bay / bays + 0.019 / length, ground + span / 2 + 0.31, 0.46, span + 0.59, 0.52, 0.17);
            for (const level of [1.22, 2.52, 3.80, 5.06]) {
              panel(frame, position, ground + level, width + 0.01, 0.034, 0.05, 0.045);
            }
            panel(cap, position, roof - 2.54, width, 0.41, 0.36, 0.17);
            panel(glass, position, roof - 1.32, width * 0.72, 1.33, 0.10, 0.05);
            panel(frame, position, roof - 1.32, 0.062, 1.33, 0.12, 0.14);
            panel(concrete, position, capY, width + 0.03, 0.34, 0.28, 0.15);
            if (bay % 3 === 0) {
              panel(frame, position, ground + 4.13, width * 0.71, 1.84, 0.10, 0.11);
              for (let slat = 0; slat < 12; slat++) {
                panel(cap, position, ground + 3.30 + slat * 0.144, width * 0.68, 0.035, 0.092, 0.18);
              }
            }
            continue;
          }
          const levels = entry ? [ground + 2.16, ground + 5.62, ground + 9.08]
            : [ground + 2.08, ground + 5.27, ground + 8.44, ground + 11.65];
          for (const y of levels) {
            if (y + 1.15 > roof) continue;
            const recessWidth = width * (entry ? 0.78 : 0.64);
            if (entry && y === levels[0] && Math.abs(xx + 376.1) < 1) {
              const doors = new THREE.Mesh(new THREE.BoxGeometry(recessWidth, 2.65, 0.09), glass);
              doors.position.set(x + dx * position + nx * .05, y, z + dz * position + nz * .05);
              doors.rotation.copy(pose.rotation);
              doors.name = 'Hilton Center · south entrance doors';
              parent.add(doors);
            } else panel(glass, position, y, recessWidth, entry ? 2.65 : 1.52, 0.09);
            panel(frame, position, y, 0.20, entry ? 2.65 : 1.52, 0.21, 0.10);
            for (const side of [-1, 1]) {
              panel(concrete, position + side * recessWidth * 0.52 / length, y, 0.29, 2.04, 0.44, 0.18);
            }
            panel(cap, position, y + (entry ? 1.33 : 0.91), recessWidth + 0.56, 0.29, 0.76, 0.30);
            panel(concrete, position, y - (entry ? 1.33 : 0.90), recessWidth + 0.39, 0.22, 0.55, 0.22);
          }
          panel(cap, position, roof - 0.22, width + 0.05, 0.41, 0.32, 0.10);
        } else {
          const eastPerformance = nx > 0.4 && zz > 58;
          const finish = innerCourt || (!eastPerformance && nz < 0.7) ? yellowBrick : tan;
          panel(finish, position, ground + span * 0.52, width + 0.025, span - 0.27, 0.07);
          for (let floor = 0; floor < 2; floor++) {
            const y = ground + 1.95 + floor * 3.25;
            if (y + 1.0 > roof || (floor === 0 && !innerCourt && nz < -0.65)) continue;
            const offset = innerCourt ? 0.085 : 0.10;
            panel(innerCourt ? teal : frame, position, y, width * 0.68, 1.63, 0.095, offset);
            panel(glass, position, y, width * 0.62, 1.51, 0.049, offset + 0.07);
            for (const f of [-0.18, 0.17]) panel(innerCourt ? teal : frame, position + f * width / length, y,
              0.069, 1.51, 0.06, offset + 0.105);
          }
          panel(innerCourt ? teal : cap, position, roof - 0.10, width + 0.02, 0.19, 0.17, 0.06);
        }
      }
    }
  }
  for (const [finish, matrices] of batches) {
    const instance = new THREE.InstancedMesh(cube, finish, matrices.length);
    if (finish === glass) instance.name = 'Exterior window glazing';
    else if (finish === screens && kind === 'seaver') instance.name = 'Seaver perforated facade screen';
    matrices.forEach((matrix, index) => instance.setMatrixAt(index, matrix));
    instance.castShadow = instance.receiveShadow = true;
    parent.add(instance);
  }
}

function setEntry(parent, layout, terrain, local, base, [sx, sz]) {
  if (layout.plant_front) addPlantFront(parent, layout.plant_front, terrain, base);
  const gradeAt = (x, z) => terrain.heightAt(x, z) - base + 0.13;
  if (layout.kind === 'seaver') {
    const x = -179.9, z = 22.75, eave = local(48.05);
    const grade = gradeAt(x, z);
    const beamHeight = 0.46;
    box(parent, concrete, x, eave - beamHeight / 2, z, 6.2, beamHeight, 14.65);
    for (const zz of [15.95, 20.57, 25.08, 29.57]) {
      const y = gradeAt(-182.18, zz);
      box(parent, concrete, -182.12, (y + eave - beamHeight) / 2, zz, 0.42, eave - beamHeight - y, 0.43);
    }
    box(parent, glass, -176.42, grade + 1.38, z, 0.22, 2.75, 3.72).name = 'Seaver west glazed entrance doors';
    for (const offset of [-1.76, -0.69, 0.69, 1.76]) {
      box(parent, frame, -176.58, grade + 1.38, z + offset, 0.20, 2.76, 0.051);
    }
    referenceSign(parent, 'FRANK R. SEAVER SCIENCE HALL', -183.023, eave - 0.23, z, 270, 7.8, 0.24, { color: '#4b473f' });

    const floor = local(44.75), linkTop = local(54.02);
    const xz = [-163.83, -17.03];
    box(parent, concrete, xz[0], floor + 3.02, xz[1], 3.86, 0.34, 12.23);
    for (const side of [-1, 1]) {
      const face = xz[0] + side * 1.94;
      for (const zz of [-20.57, -17.01, -13.53]) {
        box(parent, glass, face, floor + 1.37, zz, 0.115, 2.77, 3.37);
        box(parent, glass, face, (floor + 3.41 + linkTop) / 2, zz, 0.11, linkTop - floor - 3.55, 3.38);
        box(parent, concrete, face, (floor + linkTop) / 2, zz - 1.73, 0.24, linkTop - floor, 0.19);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(face, linkTop - 2.45, zz - 1.63),
          new THREE.Vector3(face, linkTop - 0.85, zz),
          new THREE.Vector3(face, linkTop - 2.45, zz + 1.63),
        ]);
        const mullion = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.078, 5), concrete);
        parent.add(mullion);
      }
    }
  } else if (layout.kind === 'von') {
    const x = -228.96, z = -71.5;
    const grade = gradeAt(x, z);
    box(parent, concrete, x + 0.30, grade + 3.48, z, 1.0, 0.38, 8.48);
    box(parent, glass, x + 0.39, grade + 1.36, z, 0.10, 2.64, 6.2).name = 'Von der Ahe · Alumni Mall entrance doors';
    for (const offset of [-3.11, -1.92, -0.70, 0.60, 1.86, 3.08]) {
      box(parent, frame, x + 0.46, grade + 1.36, z + offset, 0.12, 2.65, 0.087);
    }
    referenceSign(parent, 'CHARLES VON DER AHE BUILDING', x + 0.814, grade + 3.48, z, 90, 6.95, 0.26, { color: '#4a504f' });
  } else if (layout.kind === 'communication') {
    const x = -313.052 + sx, z = -18.7 + sz;
    referenceSign(parent, ['SCHOOL', 'OF', 'FILM AND TELEVISION'], x, gradeAt(x, z) + 5.05, z, 270, 5.8, 1.40,
      { color: '#655f53' });
    if (layout.exterior_entries) buildCommunicationArtsEntries(parent, layout.exterior_entries, terrain, base);
  } else if (layout.kind === 'north-hall') {
    const wall = 48.17, middle = -84.65, north = -93.08;
    const floor = gradeAt(wall + 1.7, north), flightRun = middle - north;
    const rise = 3.62, metal = material(0x43494a, 0.71);
    const stepCount = 12;
    for (const [flight, x, direction] of [[0, wall + 2.72, 1], [1, wall + 1.33, -1]]) {
      for (let t = 0; t < stepCount; t++) {
        const run = flightRun / stepCount;
        const z = (direction > 0 ? north : middle) + direction * (t + 0.5) * run;
        const y = floor + (flight + (t + 1) / stepCount) * rise / 2;
        box(parent, metal, x, y, z, 1.34, 0.12, run + 0.02);
        if (t % 3 === 0) {
          for (const offset of [-0.65, 0.65]) box(parent, metal, x + offset, y + 0.46, z, 0.043, 0.92, 0.043);
        }
      }
      for (const offset of [-0.65, 0.65]) {
        const rail = box(parent, metal, x + offset, floor + (flight + 0.5) * rise / 2 + 0.94, (north + middle) / 2,
          0.046, 0.058, Math.hypot(flightRun, rise / 2));
        rail.rotation.x = -direction * Math.atan2(rise / 2, flightRun);
      }
    }
    box(parent, metal, wall + 2.05, floor + rise / 2, middle + 0.38, 2.82, 0.15, 1.01);
    box(parent, metal, wall + 0.82, floor + rise, north - 0.55, 1.64, 0.17, 1.52);
    box(parent, glass, wall + 0.09, floor + rise + 1.06, north - 0.55, 0.13, 2.16, 0.87);
  } else if (layout.kind === 'daum-annex' && !layout.daum_annex_east) {
    const x = 51.09, z = -118.44, floor = gradeAt(x, z);
    box(parent, frame, x + 0.055, floor + 1.08, z, 0.15, 2.15, 1.24);
    box(parent, concrete, x + 0.148, floor + 1.10, z, 0.052, 2.03, 1.14);
    box(parent, cap, x + 0.39, floor + 2.23, z, 0.83, 0.17, 1.73);
  } else if (layout.kind === 'research-annex' && !layout.research_annex_front) {
    const x = 58.36, z = -50.12, floor = gradeAt(x, z);
    box(parent, cap, x + 0.12, floor + 3.06, z, 0.32, 0.18, 0.43);
    box(parent, frame, x + 0.082, floor + 1.04, z + 3.51, 0.13, 2.15, 1.09);
  } else if (layout.kind === 'leavey-hall') {
    if (layout.exterior_review) {
      addLeaveyHallExterior(parent, layout.exterior_review, terrain, base);
      return;
    }
    const x = -356.14, edge = 4.79;
    const low = gradeAt(x, 0.74), sill = low + 0.81;
    const timber = material(0x675b50);
    const posts = new THREE.Vector3();
    for (const offset of [-1.14, 1.14]) {
      box(parent, timber, x + offset, sill + 1.23, edge - 0.12, 0.17, 2.45, 0.18);
      for (const j of [0, 2, 4]) {
        const t = j / 5;
        box(parent, frame, x + offset, low + t * 0.81 + 0.44, 1.45 + j * 0.43, 0.038, 0.87, 0.043);
      }
      posts.set(0, 0.81, 5 * 0.43);
      const rail = box(parent, frame, x + offset, low + 1.27, 2.53, 0.047, 0.048, posts.length());
      rail.rotation.x = -Math.atan2(posts.y, posts.z);
    }
    for (let i = 0; i < 5; i++) {
      const height = (i + 1) * 0.162;
      box(parent, tan, x, low + height / 2, 1.44 + i * 0.43, 2.54, height, 0.434);
    }
    box(parent, concrete, x, sill - 0.07, 4.18, 2.64, 0.14, 1.43);
    box(parent, timber, x, sill + 2.47, edge - 0.68, 2.84, 0.20, 1.93);
    box(parent, glass, x, sill + 1.13, edge - 0.018, 1.97, 2.24, 0.07);
    box(parent, timber, x, sill + 1.13, edge - 0.085, 0.065, 2.25, 0.09);
  } else if (layout.kind === 'hilton') {
    const x = -375.65, z = -137.91;
    const grade = gradeAt(x,z);
    if (layout.surveyed_concrete?.south_entry) {
      const center = -376.56, wall = -138.54;
      box(parent, glass, center, grade + 1.34, wall, 2.56, 2.60, .13);
      for (const offset of [-1.27, 0, 1.27]) box(parent, frame, center + offset, grade+1.36, wall+.10, .069, 2.60, .074);
      for (const y of [3.13,6.22,9.53]) {
        box(parent, cap, center, grade+y, wall-.14, 3.32, .29, 1.02);
        box(parent, glass, center, grade+y+1.39, wall-.29, 2.68, 1.9, .13);
      }
    }
    referenceSign(parent, ['CONRAD N. HILTON', 'CENTER FOR BUSINESS'], x, grade + 3.75, z, 180, 4.55, 0.62,
      { color: '#5b5145' });
  } else if (layout.kind === 'arts') {
    const [a, b] = [-229.64 + sx, 65.7 + sz];
    referenceSign(parent, 'MURPHY RECITAL HALL', a, gradeAt(a, b) + 4.70, b, 90, 4.42, 0.29, { color: '#465d69' });
  }
}

function addLeaveyHallExterior(parent, layout, terrain, base) {
  const grade = (x,z) => terrain.heightAt(x,z) - base;
  const x = -356.12;
  const edge = 4.91;
  const low = grade(x,.93);
  const landing = low + .81;
  const timber = material(0x716052);
  const darkBronze = material(0x4d5550,.66);
  const stucco = material(0xd4c8b6);
  const coping = material(0xb6ab97);
  const stone = material(0xc8b89d);
  const group = new THREE.Group();
  group.name = 'Leavey Hall · recessed Hughes Terrace arrival';
  parent.add(group);
  for (let i=0;i<5;i++) {
    const h=(i+1)*.162;
    const tread = box(group,stone,x,low+h/2,1.41+i*.42,2.58,h,.43);
    tread.name='Leavey Hall · stone stair tread';
    tread.userData.walkSurface = true;
    box(group,coping,x,low+h-.014,1.21+i*.42,2.57,.029,.047).name='Leavey Hall · stair nosing';
  }
  const landingMesh = box(group,stone,x,landing-.08,5.55,2.51,.16,4.94);
  landingMesh.name='Leavey Hall · sheltered concrete landing';
  landingMesh.userData.walkSurface = true;
  for (const dx of [-1.17,1.17]) {
    for (let k=0;k<=14;k++) {
      const t=k/14;
      box(group,darkBronze,x+dx,low+t*.81+.45,1.24+2.11*t,.036,.88,.040).name='Leavey Hall · stair rail baluster';
    }
    const rail = box(group,darkBronze,x+dx,low+1.29,2.295,.053,.052,Math.hypot(2.11,.81)+.12);
    rail.rotation.x = -Math.atan2(.81,2.11);
    rail.name='Leavey Hall · sloped north entry handrail';
    for (let z=3.46;z<5.15;z+=.21) {
      box(group,darkBronze,x+dx,landing+.46,z,.037,.92,.038);
    }
    box(group,darkBronze,x+dx,landing+.91,4.18,.05,.05,1.71);
    box(group,timber,x+dx,landing+1.22,edge-.12,.165,2.45,.171).name='Leavey Hall · covered-entry timber post';
  }
  box(group,timber,x,landing+2.52,4.74,2.78,.24,3.52).name='Leavey Hall · timber north canopy';
  for (let xBeam=x-1.22;xBeam<x+1.29;xBeam+=.20) {
    box(group,coping,xBeam,landing+2.393,4.76,.061,.067,3.37).name='Leavey Hall · canopy soffit battens';
  }
  box(group,glass,x,landing+1.15,8.07,1.91,2.28,.061).name='Leavey Hall · set-back door glazing';
  for (const dx of [-.95,0,.95]) box(group,timber,x+dx,landing+1.17,8.018,.058,2.34,.095);
  box(group,timber,x,landing+1.99,8.02,1.91,.069,.093);
  const sign = [-359.48,1.99];
  const signY=grade(...sign);
  for (const dx of [-.53,.53]) box(group,darkBronze,sign[0]+dx,signY+.75,sign[1],.062,1.50,.065);
  box(group,darkBronze,sign[0],signY+1.208,sign[1],1.09,.59,.072).name='Leavey Center · directory board';
  referenceSign(group,'LEAVEY CENTER',sign[0],signY+1.27,sign[1]-.041,0,.94,.22,{color:'#e6d9b6'});
  for (const wing of layout.east_windows) {
    const xx=wing.wall_x_m, zz=wing.center_z_m;
    if (layout.collins_east && Math.abs(layout.collins_east.door_xz_m[1]-zz)<.45) continue;
    const y=grade(xx+.12,zz)+1.53;
    const {width_m:w,height_m:h}=wing;
    box(parent,stucco,xx+.061,y,zz,.16,h+.16,w+.22).name='Leavey Hall · east plaster opening surround';
    box(parent,glass,xx+.153,y,zz,.062,h,w).name='Leavey Hall · east blue-grey glazing';
    for (let i=0;i<=4;i++) {
      box(parent,darkBronze,xx+.20,y,zz+w*(i/4-.5),.064,h+.04,.039);
    }
    box(parent,darkBronze,xx+.20,y+.35,zz,.074,.05,w);
    box(parent,darkBronze,xx+.48,y+h/2+.16,zz,.94,.16,w+.70).name='Leavey Hall · east fascia and shade hood';
    if (wing.screen) {
      for (let k=-8;k<=8;k++) {
        box(parent,timber,xx+.44,y+k*.123,zz,.107,.054,w+.10).name='Leavey Hall · horizontal timber screen slat';
      }
      for (const a of [-1,1]) box(parent,timber,xx+.43,y,zz+a*w*.5,.167,h,.085);
    }
  }
  addLeaveyCenterFacade(parent,terrain,base,layout);
  for (const {face_xz_m:[a,b],roof_elevation_m:roof} of layout.opaque_returns) {
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz), yaw=-Math.atan2(dz,dx);
    const nx=-dz/len,nz=dx/len;
    const yCap=roof-terrain.referenceElevation-base;
    const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2;
    const fascia=box(parent,stucco,mx+nx*.08,yCap-.19,mz+nz*.08,len+.12,.17,.30);
    fascia.rotation.y=yaw;
    fascia.name='Leavey Hall · detailed outward roof coping';
    for (let t=.21;t<.95;t+=.31) {
      const xJoint=a[0]+dx*t,zJoint=a[1]+dz*t;
      const y=grade(xJoint,zJoint);
      const seam=box(parent,coping,xJoint+nx*.026,(y+yCap)/2,zJoint+nz*.026,.024,yCap-y-.39,.029);
      seam.rotation.y=yaw;
      seam.name='Leavey Hall · plaster control joint';
    }
  }
}

function addBurnsSouthFrontage(parent, layout, local, terrain, base) {
  const { face_xz_m: [a, b], clerestory_start_m: start, clerestory_end_m: end, door_at_m: door,
    roof_elevation_m: datum } = layout;
  const dx = b[0] - a[0], dz = b[1] - a[1], span = Math.hypot(dx, dz);
  const frontage = new THREE.Group();
  frontage.position.set(a[0], 0, a[1]);
  frontage.rotation.y = -Math.atan2(dz, dx);
  parent.add(frontage);
  const ledge = material(0xd9dfd8, .63);
  const plaster = material(0xe7e7df);
  const white = material(0xd8ddd5, .53);
  const seam = material(0xc3c7bd);
  const litUpperGlass = material(0xbfc3ab, .47);
  litUpperGlass.userData.windowLight = true;
  const mullion = material(0xa4aca0, .58);
  const greenGlass = material(0x657a71, .33);
  greenGlass.userData.windowLight = true;
  const greenTransom = material(0x8aa297, .44);
  const roof = local(datum);
  const grade = terrain.heightAt((a[0] + b[0]) / 2 - dz / span * .4, (a[1] + b[1]) / 2 + dx / span * .4) - base;
  const bottom = grade + .13;
  const full = roof - bottom;
  const shelf = bottom + full * .36;
  const upper = bottom + full * .774;
  function face(name, finish, left, right, low, high, depth, thickness) {
    const mesh = box(frontage, finish, (left + right) / 2, (low + high) / 2, depth, right - left, high - low, thickness);
    mesh.name = name;
    return mesh;
  }
  face('Burns Fine Arts · south panel cladding', plaster, 0, span, bottom - .26, roof - .045, .061, .14);
  for (const [left, right] of [[.05, start - .08], [end + .08, span - .05]]) {
    for (let row = 1; row < 7; row++) {
      const y = bottom + full * row / 7;
      face('Burns Fine Arts · horizontal panel joint', seam, left, right, y - .012, y + .012, .143, .017);
    }
  }
  for (const x of [start * .51, end + (span - end) / 2]) {
    face('Burns Fine Arts · vertical panel joint', seam, x - .009, x + .009, bottom, roof, .145, .019);
  }
  face('Burns Fine Arts · translucent upper glazing', litUpperGlass, start, end, shelf + .08, upper, .155, .055);
  face('Burns Fine Arts · lower green-clear glazing', greenGlass, start, end, bottom, shelf - .07, .154, .058);
  face('Burns Fine Arts · lower glass transom', greenTransom, start, end, shelf - .79, shelf - .08, .174, .046);
  const bays = layout.bay_count;
  const pitch = (end - start) / bays;
  for (let bay = 0; bay <= bays; bay++) {
    const x = start + bay * pitch;
    face('Burns Fine Arts · curtain-wall vertical mullion', white, x - .036, x + .036, bottom, upper, .204, .085);
  }
  for (let col = 1; col < bays * 3; col++) {
    const x = start + col * pitch / 3;
    face('Burns Fine Arts · upper translucent panel grid', mullion, x - .010, x + .010, shelf + .085, upper, .192, .035);
  }
  for (let row = 1; row < 9; row++) {
    const y = THREE.MathUtils.lerp(shelf, upper, row / 9);
    face('Burns Fine Arts · fine horizontal glazing grid', mullion, start, end, y - .009, y + .009, .193, .036);
  }
  for (const ratio of [.32, .75, 1, 1.48, 1.78]) {
    const y = bottom + (shelf - bottom) * ratio;
    if (y < upper) face('Burns Fine Arts · horizontal curtain-wall frame', white, start, end, y - .035, y + .035, .205, .080);
  }
  for (const [low, high] of [[bottom - .05, bottom + .041], [upper - .04, upper + .052]]) {
    face('Burns Fine Arts · glazed opening perimeter', ledge, start - .07, end + .07, low, high, .217, .097);
  }
  const doorTop = Math.min(bottom + 2.36, shelf - .42);
  face('Burns Fine Arts · pale paired door surround', plaster, door - .88, door + .88, bottom - .01, doorTop, .272, .095);
  for (const direction of [-1, 1]) {
    const center = door + direction * .418;
    face('Burns Fine Arts · entrance door lite', greenTransom, center - .34, center + .34, bottom + .76, doorTop - .13, .327, .037);
    box(frontage, frame, door + direction * .102, bottom + 1.00, .352, .038, .25, .046);
  }
  if (typeof document !== 'undefined') {
    const sign = signLettering(['FRITZ B. BURNS', 'FINE ARTS CENTER'], 4.27, 1.02, { color: '#455e71' });
    sign.name = 'Fritz B. Burns · south elevation lettering';
    sign.position.set(start * .54, bottom + full * .69, .155);
    frontage.add(sign);
  }
  const [returnStart, returnEnd] = layout.return_xz_m;
  const width = Math.hypot(returnStart[0] - returnEnd[0], returnStart[1] - returnEnd[1]);
  const side = box(parent, plaster, (returnStart[0] + returnEnd[0]) / 2, (bottom + roof) / 2,
    (returnStart[1] + returnEnd[1]) / 2 + .052, width, full + .12, .16);
  side.name = 'Burns Fine Arts · white corner return';
  side.rotation.y = -Math.atan2(returnEnd[1] - returnStart[1], returnEnd[0] - returnStart[0]);
}

function roofFeatures(parent, layout, local) {
  let top = Math.max(...layout.zones.map(({ roof_elevation_m: roof }) => roof));
  for (const { xz_m: [x, z], size_m: [w, d], top_elevation_m: elevation, rotation_deg: degrees } of layout.equipment) {
    const roof = layout.zones.find(({ parts }) => parts.some(([outer, ...holes]) =>
      contains(x, z, outer) && !holes.some((hole) => contains(x, z, hole))))?.roof_elevation_m;
    if (roof === undefined || elevation <= roof) continue;
    box(parent, roofEquipment, x, local((roof + elevation) / 2), z, w, elevation - roof, d)
      .rotation.y = THREE.MathUtils.degToRad(degrees ?? 0);
    top = Math.max(top, elevation);
  }
  if (layout.roof_review) {
    buildVonDerAheRoof(parent,layout.roof_review,local);
    top = Math.max(top,layout.roof_review.skylight.ridge_elevation_m);
  }
  for (const { xz_m: [x, z], size_m: [w, d], peak_elevation_m: peak } of layout.skylights ?? []) {
    const y = local(peak - 0.40);
    for (const direction of [-1, 1]) {
      const slope = box(parent, glass, x + direction * w * 0.255, y, z, w * 0.52, 0.10, d);
      slope.rotation.z = -direction * 0.31;
    }
    top = Math.max(top, peak);
  }
  return local(top);
}

export function buildAcademicBuilding(feature, layout, terrain, base, foundation, extrudeFootprint) {
  const group = new THREE.Group();
  group.name = `${layout.name} · academic-core exterior`;
  const local = (elevation) => elevation - terrain.referenceElevation - base;
  const solids = [];
  for (const zone of layout.zones) {
    if (zone.shell === 'portico') continue;
    const roof = local(zone.roof_elevation_m);
    const start = zone.shell === 'glazed' ? roof - 0.24 : -foundation;
    for (const [outline, ...holes] of zone.wall_parts ?? zone.parts) {
      solids.push(extrudeFootprint(outline, holes, roof - start).translate(0, start, 0));
    }
    if (zone.recess_roof_parts) {
      const soffit = local(zone.recess_soffit_elevation_m);
      for (const [outline,...holes] of zone.recess_roof_parts) {
        solids.push(extrudeFootprint(outline,holes,roof-soffit).translate(0,soffit,0));
      }
    }
  }
  if (!layout.chapel_frontage) openings(group, layout.kind, feature, layout, local, terrain, base);
  setEntry(group, layout, terrain, local, base, buildingShift(feature));
  if (layout.dunning_elevations) finishBurnsCourtyard(group,layout.dunning_elevations,terrain,base);
  if (layout.hogan_west) finishHoganFrontage(group,layout.hogan_west,terrain,base);
  if (layout.south_glazed_frontage) addBurnsSouthFrontage(group, layout.south_glazed_frontage, local, terrain, base);
  const top = roofFeatures(group, layout, local);
  const roof = local(layout.zones[0].roof_elevation_m);
  const grade = (x,z) => terrain.heightAt(x,z) - base;
  if (layout.exterior_review?.south_court) group.add(buildLeaveySouthCourtFacade(layout.exterior_review.south_court,local));
  if (layout.chapel_frontage) finishLeaveyChapel(group,layout.chapel_frontage,local,grade);
  finishEastAnnexBuilding(group,layout,local,grade,roof);
  if (layout.street_frontage) finishFoleyAnnex(group,feature,layout.street_frontage,local,grade);
  if (layout.theatre) finishNorthHallTheatre(group,layout.theatre,grade);
  const color = { seaver: 0xe0d7c4, von: 0xe3dfd0, arts: 0xd0b58c, communication: 0xd4d0c6, 'foley-annex': 0xcac4b1, hilton: 0xbdb4a3, 'hilton-east': 0xb5ac9b, 'leavey-hall': 0xc4b9a9, 'leavey-chapel': 0xc8b9a4, 'north-hall': 0xd1cec1, 'daum-annex': 0xc7cac4, 'research-annex': 0xd4d2c6 }[layout.kind];
  return { geometry: mergeBuildingSolids(solids), group, top, color };
}

function hardscape(group, terrain, strips, support=false) {
  const vertices = [];
  for (const { line_xz_m: [a, b], width_m: width } of strips) drapedStrip(vertices, a, b, width, terrain, 0.219);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const surface = new THREE.Mesh(geometry, groundMaterial('concrete', 0xc9c1b2));
  surface.receiveShadow = true;
  surface.name = support ? 'Von der Ahe · east stair approach slab' : 'Academic access walks and courtyard concrete';
  if (support) surface.userData.walkFinish = surface.userData.gradeSupport = true;
  group.add(surface);
}

export function buildAcademicGround(terrain, layout) {
  const ground = new THREE.Group();
  ground.name = 'Alumni Mall · academic entrances and Dunning Courtyard';
  // The eastern apron is already drawn. Use that same concrete as the
  // walking surface so the last tread doesn't drop to bare terrain.
  const steps = Object.values(layout.buildings).find(({ kind }) => kind === 'von').entry_steps;
  const touchesFoot = ({line_xz_m}) => line_xz_m.some(([x,z]) =>
    Math.hypot(x-steps.from_xz_m[0], z-steps.from_xz_m[1]) < .15);
  const foot = layout.aprons.filter(touchesFoot);
  if (foot.length) hardscape(ground, terrain, foot, true);
  hardscape(ground, terrain, layout.aprons.filter(a=>!touchesFoot(a)));
  const communication = Object.values(layout.buildings).find(({kind}) => kind === 'communication')?.exterior_entries;
  if (communication) buildCommunicationArtsGround(ground, communication, terrain);
  const leavey = Object.values(layout.buildings).find(({ kind }) => kind === 'leavey-hall')?.exterior_review;
  if (leavey) {
    hardscape(ground, terrain, leavey.court_walks);
    if (leavey.collins_east) ground.add(buildLeaveyCenterApproaches(terrain,leavey));
    if (leavey.south_court) ground.add(buildLeaveySouthCourtGround(leavey.south_court,terrain));
  }
  ground.add(buildMappedStairs({ centerline_xz_m: [steps.from_xz_m, steps.to_xz_m],
    step_count: steps.step_count, handrail: 'yes' }, terrain,
  { label: 'Von der Ahe · east concrete stair', width_m: steps.width_m }));
  const [a, b] = steps.from_xz_m, [u, v] = steps.to_xz_m;
  const railStart = new THREE.Vector3(a, terrain.heightAt(a, b) + 1.18, b);
  const railEnd = new THREE.Vector3(u, terrain.heightAt(u, v) + 1.18, v);
  const distance = railStart.distanceTo(railEnd);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, distance, 8), frame);
  rail.position.copy(railStart).lerp(railEnd, 0.5);
  rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), railEnd.clone().sub(railStart).normalize());
  ground.add(rail);
  for (const [x, z] of [steps.from_xz_m, steps.to_xz_m]) {
    box(ground, frame, x, terrain.heightAt(x, z) + 0.67, z, 0.06, 1.0, 0.060);
  }
  const { trellis, benches, tables, planters, sunken_court } = layout.dunning;
  if (sunken_court) ground.add(buildDunningLevels(terrain,layout.dunning));
  const [left, north, right, south] = trellis.bounds_xz_m;
  const floor = terrain.heightAt((left + right) / 2, (north + south) / 2) + 0.22;
  const top = floor + trellis.height_m;
  const courtFloor = (x,z) => {
    const current = terrain.heightAt(x,z)+.21;
    if (!sunken_court) return current;
    const [a,b,c,d] = sunken_court.bounds_xz_m;
    const low = sunken_court.floor_m-terrain.referenceElevation;
    return x>a && x<c && z>b && z<d ? low : Math.max(current,low+.292);
  };
  for (const z of [north, south]) {
    box(ground, teal, (left + right) / 2, top, z, right - left + 0.17, 0.15, 0.15);
    for (const x of sunken_court ? [left,right] : [left,(left+right)/2,right]) {
      const bottom = terrain.heightAt(x, z);
      box(ground, teal, x, (top + bottom) / 2, z, 0.14, top - bottom, 0.15);
    }
  }
  for (let x = left; x <= right + 0.01; x += (right - left) / 8) {
    box(ground, teal, x, top + 0.052, (north + south) / 2, 0.074, 0.096, south - north);
  }
  for (const [x, z, slope] of [[left+.18,north+.20,1],[right-.18,south-.20,-1]]) {
    const brace = box(ground,teal,x+slope*.985,top+.119,z+slope*.89,2.68,.064,.074);
    brace.rotation.y = -.748;
  }
  for (const [x, z] of trellis.vines_xz_m ?? []) {
    const bottom = terrain.heightAt(x, z) + 0.18;
    box(ground, vineWood, x, (bottom + top) / 2, z, 0.079, top - bottom, 0.07);
    for (let i = 0; i < 17; i++) {
      const twist = i * 1.96;
      const level = bottom + (top - bottom) * (i + 1) / 17;
      const leaf = new THREE.Mesh(vineLeaf, vineGreen[i % vineGreen.length]);
      leaf.name = 'Dunning Courtyard · trellis vine foliage';
      leaf.position.set(x + Math.cos(twist) * 0.22, level, z + Math.sin(twist) * 0.22);
      leaf.scale.set(0.29 + i * 0.013, 0.19, 0.37);
      leaf.castShadow = leaf.receiveShadow = true;
      ground.add(leaf);
      if (i < 8) continue;
      const canopy = leaf.clone();
      canopy.position.set(x + (i - 11) * 0.27, top + 0.10, z + Math.sin(twist) * 0.56);
      ground.add(canopy);
    }
  }
  for (const [x, z, rotation] of benches) {
    const seat = new THREE.Group();
    seat.position.set(x,courtFloor(x,z),z);
    seat.rotation.y = THREE.MathUtils.degToRad(rotation);
    box(seat, teal, 0, 0.45, 0, 1.76, 0.075, 0.42);
    box(seat, teal, 0, 0.74, -0.18, 1.76, 0.33, 0.08);
    for (const foot of [-0.62, 0.62]) box(seat, frame, foot, 0.22, 0, 0.082, 0.44, 0.31);
    ground.add(seat);
  }
  for (const [x, z] of tables) {
    const y = courtFloor(x,z);
    box(ground, teal, x, y + 0.75, z, 1.32, 0.09, 1.27);
    if (sunken_court) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.029,.033,2.17,8),frame);
      pole.position.set(x,y+1.09,z);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.16,.28,8),material(0xa6b8b9,.66));
      canopy.position.set(x,y+2.17,z);
      canopy.castShadow = true;
      ground.add(pole,canopy);
    }
    for (const offset of [-0.79, 0.79]) box(ground, teal, x + offset, y + 0.43, z, 0.36, 0.084, 1.31);
    for (const offset of [-0.45, 0.45]) box(ground, frame, x, y + 0.40, z + offset, 1.36, 0.065, 0.08);
    box(ground, frame, x, y + 0.34, z, 0.10, 0.68, 0.13);
  }
  for (const [x, z, w, d] of sunken_court ? [] : planters) {
    const y = terrain.heightAt(x, z);
    box(ground, concrete, x, y + 0.093, z, w + 0.17, 0.23, d + 0.17);
    box(ground, mulch, x, y + 0.23, z, w, 0.056, d);
  }
  return ground;
}

function academicWalk([first, second], walkHeight, references, id, stageAt) {
  const points = [...first.points, ...second.points.slice(1)];
  const mapped = { points, edges: [...first.edges, ...second.edges] };
  const surface = (way, x, z) => walkHeight(way, x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mapped, surface);
  return {
    points: points.map(([x, z], index) => new THREE.Vector3(x, surface(mapped.edges[Math.max(0, index - 1)].way, x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, id, surface),
    stageAt: (metres) => stageAt(metres, first.metres),
  };
}

export function buildAcademicCoreWalk(paths, walkHeight, references) {
  return academicWalk(paths, walkHeight, references, 'academic-core', (metres, firstLength) => {
    if (metres < 19) return 'Charles Von der Ahe Building · Welcome Center approach';
    if (metres < firstLength + 50) return 'Seaver Science Hall · Alumni Mall lawns and walks';
    return 'Burns Fine Arts · Murphy Recital Hall approach';
  });
}

export function buildArtsLinkWalk(paths, walkHeight, references) {
  return academicWalk(paths, walkHeight, references, 'arts-link', (metres, firstLength) => {
    if (metres < 66) return 'Communication Arts · Fitzpatrick approach';
    if (metres < firstLength + 43) return 'Alumni Mall · Foley Pond and Strub Theatre';
    return 'Foley Annex · outdoor south approach';
  });
}
