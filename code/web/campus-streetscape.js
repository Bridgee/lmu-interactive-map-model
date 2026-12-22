import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { trafficLayerId } from './campus-map-layers.js';
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=lot-g-surface';
import { addTrees } from './landscape.js?v=street-survey-2';
import { drapedStrip } from './campus-terrain.js';
import { signLettering } from './campus-sign-lettering.js';

const finish = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.94, side: THREE.DoubleSide });
const white = finish(0xe6e0cf);
const yellow = finish(0xceb065);
const curb = finish(0xcfc7b2);
const redCurb = finish(0xa25245);
const concrete = finish(0xc1bcad);
const asphalt = finish(0x79766b);
const pads = finish(0x726e63);
const soil = finish(0x92836a);
const grass = finish(0xa6af73);
const steel = finish(0x6f7770);
const signWhite = finish(0xf7f2dd);
const cube = new THREE.BoxGeometry(1, 1, 1);

function areaMesh(group, title, vertices, mat) {
  if (!vertices.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  if (mat.map) {
    const uv = [];
    for (let i = 0; i < vertices.length; i += 3) uv.push(vertices[i] / 4, vertices[i + 2] / 4);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = title;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function box(group, name, mat, position, size, yaw = 0) {
  const mesh = new THREE.Mesh(cube, mat);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...size);
  mesh.rotation.y = yaw;
  mesh.receiveShadow = true;
  mesh.castShadow = size[1] > 0.20;
  group.add(mesh);
  return mesh;
}

function grain(base, light) {
  if (typeof document === 'undefined') return base;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(128, 128);
  let seed = 9;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = light + (seed >>> 25) / 127 * 34;
    image.data.set([tone, tone, tone, 255], i);
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = base.clone();
  material.map = texture;
  return material;
}

export function surveyedCenterline(way, [start, end]) {
  const index = way.osm_node_ids.indexOf(start), last = way.osm_node_ids.indexOf(end);
  if (index < 0 || last < 0 || index === last) return null;
  const points = way.centerline_xz_m.slice(Math.min(index, last), Math.max(index, last) + 1);
  if (index > last) points.reverse();
  const offset = [0];
  for (let i = 1; i < points.length; i++) {
    offset.push(offset[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const length = offset.at(-1);
  const at = (metres) => {
    const value = THREE.MathUtils.clamp(metres, 0, length);
    const i = Math.max(1, offset.findIndex((end) => value <= end));
    const t = (value - offset[i - 1]) / (offset[i] - offset[i - 1]);
    return points[i - 1].map((v, axis) => THREE.MathUtils.lerp(v, points[i][axis], t));
  };
  function frame(metres) {
    const [x, z] = at(metres);
    const [x0, z0] = at(metres - .65);
    const [x1, z1] = at(metres + .65);
    const mag = Math.hypot(x1 - x0, z1 - z0);
    const dx = (x1 - x0) / mag, dz = (z1 - z0) / mag;
    return { x, z, dx, dz };
  }
  function project([x, z]) {
    let min = Infinity, metres = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points.slice(i - 1, i + 1);
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const step = offset[i] - offset[i - 1];
      const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (step * step), 0, 1);
      const distance = (a[0] + t * dx - x) ** 2 + (a[1] + t * dz - z) ** 2;
      if (distance < min) {
        min = distance;
        metres = offset[i - 1] + step * t;
      }
    }
    return metres;
  }
  return { frame, project, length };
}

function drapedRibbon(terrain, positions, point, from, to, first, last, liftA, liftB = liftA, spacing = 1.1) {
  const count = Math.max(1, Math.ceil((to - from) / spacing));
  const offset = ([x, y, z]) => [x, y - terrain.heightAt(x, z), z];
  for (let i = 0; i < count; i++) {
    const a = THREE.MathUtils.lerp(from, to, i / count);
    const b = THREE.MathUtils.lerp(from, to, (i + 1) / count);
    const p = point(a, first, liftA), q = point(a, last, liftB);
    const r = point(b, first, liftA), s = point(b, last, liftB);
    for (const face of [[p, r, q], [q, r, s]]) {
      if (first !== last && terrain.drapeTriangle?.(positions, ...face.map(offset))) continue;
      positions.push(...face.flat());
    }
  }
}

function intervals(length, blocked) {
  let previous = 0;
  const output = [];
  for (const [a, b] of blocked.toSorted((left, right) => left[0] - right[0])) {
    if (a > previous && previous < length) output.push([previous, Math.min(a, length)]);
    previous = Math.max(b, previous);
  }
  if (length > previous) output.push([previous, length]);
  return output;
}

function pavement(group, record, line, terrain, materials, crossings) {
  const { frame, length } = line;
  const { width_m: width, label } = record;
  const half = width / 2;
  const padAt = record.bump_xz_m ? line.project(record.bump_xz_m) : -4;
  // The weathered entrance aprons overlap through roads at Rains and Whelan.
  // Keep their finish 6 mm below the through surface and below its striping.
  const deck = record.finish === 'weathered_asphalt' ? .199 : .205;
  const hilton = record.id === 'hilton-north' || record.id === 'hannon-hilton-turn';
  const parking = record.parking_rows ?? (record.parking_ticks ? [record.parking_ticks] : []);
  const shift = record.lateral_shift_m ?? 0;
  const bump = (m, offset) => Math.abs(offset) < half - .24 ? .085 * Math.max(0, 1 - Math.abs(m - padAt) / 1.48) : 0;
  const point = (m, offset, y) => {
    const { x, z, dx, dz } = frame(m);
    const across = offset + shift * THREE.MathUtils.smoothstep(length - m, 0, 4);
    const u = x - dz * across, v = z + dx * across;
    return [u, terrain.heightAt(u, v) + y, v];
  };
  const top = (m, offset, y) => point(m, offset, y + bump(m, offset));
  const ribbon = drapedRibbon.bind(null, terrain);
  const surface = [];
  ribbon(surface, point, 0, length, -half, half, deck);
  // Match generic asphalt on the unsurveyed continuation. A circular fillet
  // closes the outside of the bend between two separately surveyed ways.
  const roadFinish = hilton || record.id === 'burns-lsb' ? groundMaterial('asphalt') : record.road_tone ? grain(finish(Number(record.road_tone)), 222) : materials[record.finish];
  if (record.id === 'hilton-north') {
    const { x, z } = frame(0);
    const rim = Array.from({length:24}, (_,i) => [x + 3.06*Math.cos(i*Math.PI/12),z + 3.06*Math.sin(i*Math.PI/12)]);
    group.add(tintRing(rim, [], terrain, deck, roadFinish, 'Hilton · outside bend'));
  }
  const wearing = areaMesh(group, `${label} · ${record.finish} roadway`, surface, roadFinish);
  if (record.id === 'burns-lsb') setGroundUV(wearing.geometry);
  wearing.userData.walkFinish = true;

  const centerGaps = (record.junctions ?? []).map((j) => {
    const mark = line.project(j);
    return [mark - 4.4, mark + 3.2];
  });
  for (const row of parking) {
    if (row.centre_paint_from_m) centerGaps.push([0, row.centre_paint_from_m]);
  }
  if (record.bump_xz_m) centerGaps.push([padAt - 1.45, padAt + 1.45]);
  const mid = [];
  for (const [a, b] of intervals(length, centerGaps)) {
    for (const offset of record.midline) ribbon(mid, point, a, b, offset - .042, offset + .042, deck + .012);
  }
  areaMesh(group, `${label} · center paint`, mid, yellow);
  const edgePaint = [];
  if (record.edge_line_inset_m) {
    for (const side of [-1, 1]) {
      const c = side * (half - record.edge_line_inset_m);
      const cuts = (record.curb_breaks ?? []).filter(cut => cut.side === side).map(cut => {
        const mark = line.project(cut.xz_m);
        return [mark - cut.length_m/2,mark + cut.length_m/2];
      });
      for (const [a,b] of intervals(length,cuts))
        ribbon(edgePaint, point, a, b, c - .053, c + .053, deck + .014);
    }
  }
  areaMesh(group, `${label} · white edge paint`, edgePaint, white);
  for (const marking of record.stop_markings ?? []) {
    const along = line.project(marking.line_center_xz_m);
    const [left,right] = marking.side < 0 ? [-half+.28,-.10] : [.10,half-.28];
    const bar = [];
    ribbon(bar,point,along-.135,along+.135,left,right,deck+.024);
    areaMesh(group,`${label} · painted stop bar`,bar,white);
    if (typeof document !== 'undefined') {
      const readingDirection = marking.side > 0 ? 1 : -1;
      const middle = (left+right)/2;
      const start = along - readingDirection*3.35;
      const width = right-left-.36, depth = 1.72;
      const text = signLettering('STOP',2.8,.68,{ color:'#e7e1d2' });
      const vertices = [], uv = [];
      const row = (u,v) => {
        const xyz = point(start+readingDirection*(v-.5)*depth,middle+(u-.5)*width*readingDirection,deck+.025);
        vertices.push(...xyz);
        uv.push(u,v);
      };
      for (let i=0;i<6;i++) {
        const a=i/6,b=(i+1)/6;
        row(0,a); row(1,a); row(0,b); row(0,b); row(1,a); row(1,b);
      }
      text.geometry.dispose();
      text.geometry = new THREE.BufferGeometry();
      text.geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      text.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      text.geometry.computeVertexNormals();
      text.material.side = THREE.DoubleSide;
      text.name = `${label} · painted STOP letters`;
      text.receiveShadow = true;
      group.add(text);
    }
  }

  for (const side of [-1, 1]) {
    const starts = half * side;
    const finishes = (half + .16) * side;
    const curbRuns = (record.curb_breaks ?? []).filter((cut) => cut.side === side).map((cut) => {
      const m = line.project(cut.xz_m);
      return [m - cut.length_m / 2, m + cut.length_m / 2];
    });
    for (const row of parking.filter((row) => row.side === side)) {
      curbRuns.push([row.first_m - 1.1, row.last_m + 1]);
    }
    // At mapped crossings ease the sidewalk and curb to the road deck.
    // Filter by signed lateral distance so the opposite sidewalk is untouched.
    const approaches=[];
    if(record.sidewalk_sides.includes(side)) for(const [x,z] of crossings) {
      const m=line.project([x,z]);
      const [u,,v]=point(m,side*(half+.7),0);
      if(Math.hypot(x-u,z-v)<1.75) approaches.push(m);
    }
    const curbPoint=(m,offset,y)=>{
      const p=point(m,offset,y);
      if (y>deck && approaches.length) {
        const radius=Math.min(...approaches.map(center=>Math.abs(center-m)));
        p[1]-=Math.min(.108,y-deck-.012)*(1-THREE.MathUtils.smoothstep(radius,.94,2.5));
      }
      return p;
    };
    const lip = [], sideWall = [], walk = [], joints = [];
    for (const [a, b] of intervals(length, curbRuns)) {
      ribbon(lip, curbPoint, a, b, starts, finishes, deck + .135);
      ribbon(sideWall, curbPoint, a, b, starts, starts, deck - .014, deck + .135);
      if (!record.sidewalk_sides.includes(side)) continue;
      ribbon(walk, curbPoint, a, b, finishes, (half + 1.65) * side, deck + .12);
      for (let m = a + .65; m < b - .2; m += 2.15) {
        ribbon(joints, curbPoint, m, m + .018, finishes, (half + 1.65) * side, deck + .123);
      }
    }
    areaMesh(group, `${label} · curb cap`, lip, curb);
    areaMesh(group, `${label} · curb face`, sideWall, record.red_sides.includes(side) ? redCurb : curb);
    const sidewalk = areaMesh(group, `${label} · sidewalk panels`, walk, concrete);
    if (sidewalk) {
      sidewalk.userData.walkFinish = true;
      if (record.id==='whelan-bluff-east') sidewalk.userData.walkSurface = true;
    }
    areaMesh(group, `${label} · sidewalk joints`, joints, soil);
  }

  if (record.finish === 'concrete') {
    const seams = [];
    for (let m = 2.15; m < length - .1; m += 4.6) {
      ribbon(seams, point, m, m + .023, -half + .01, half - .01, deck + .011);
    }
    areaMesh(group, `${label} · concrete expansion joints`, seams, finish(0x9d988e));
  }
  if (record.bump_xz_m && padAt > 1.5 && padAt < length - 1.5) {
    const raised = [];
    ribbon(raised, top, padAt - 1.46, padAt + 1.46, -half + .24, half - .24, deck + .019, .20);
    areaMesh(group, `${label} · raised traffic cushion`, raised, pads);
    const paint = [];
    for (const [lane, sign] of [[-1, -1], [1, 1]]) {
      const across = lane * width / 4;
      paint.push(...top(padAt + sign * 1.00, across, deck + .026),
        ...top(padAt - sign * .60, across + .59, deck + .026),
        ...top(padAt - sign * .60, across - .59, deck + .026));
    }
    areaMesh(group, `${label} · cushion stripe triangles`, paint, white);
  }
  for (const row of parking) {
    const { side, first_m: first, last_m: last, depth_m: depth, spacing_m: spacing } = row;
    const edge = half * side;
    const outside = edge + side * depth;
    const paved = [], gutter = [], ticks = [], walkway = [], corner = [];
    const a = first - 1.1, b = Math.min(length, last + 1);
    ribbon(paved, point, a, b, edge, outside, deck);
    ribbon(gutter, point, a, b, edge - .18 * side, edge + .24 * side, deck + .013);
    if (row.sidewalk !== false) ribbon(walkway, point, a, b, outside, outside + side * 1.55, deck + .123);
    const openings = row.curb_openings_m ?? [];
    for (const [left, right] of intervals(b, [[0, a], ...openings])) {
      ribbon(corner, point, left, right, outside, outside, deck, deck + .133);
    }
    for (let m = first; m <= b - .18; m += spacing) {
      if (row.marking_gaps_m?.some(([left, right]) => m >= left && m <= right)) continue;
      for (const divider of [m, m + .14]) {
        ribbon(ticks, point, divider, divider + .072, edge, outside, deck + .023);
      }
    }
    areaMesh(group, `${label} · asphalt parking lane`, paved, materials[record.finish]);
    areaMesh(group, `${label} · concrete gutter across stall ends`, gutter, concrete);
    areaMesh(group, `${label} · sidewalk behind parking`, walkway, concrete);
    areaMesh(group, `${label} · curb behind parking`, corner, curb);
    areaMesh(group, `${label} · yellow stall separators`, ticks, yellow);
  }
  return point;
}

function bunchGrass(group, config, road, line, point) {
  const vertices = [];
  const radius = road.width_m / 2;
  for (const side of config.sides ?? [-1, 1]) {
    for (const [index, offset] of config.edge_offsets_m.entries()) {
      for (let m = config.from_m + index * 1.15; m < Math.min(config.to_m, line.length - .4); m += config.grass_spacing_m) {
        const verge = offset + (road.sidewalk_sides?.includes(side) ? 1.75 : 0);
        const clump = point(m + Math.sin(m * 3.1) * .37, side * (radius + verge + Math.cos(m * 2.7) * .26), .04);
        for (let leaf = 0; leaf < 18; leaf++) {
          const yaw = leaf * 2.39996 + m;
          const d = .15 + .23 * Math.abs(Math.sin(leaf * 7.9 + m));
          const h = .31 + .32 * Math.abs(Math.sin(leaf * 1.9 + m * 2));
          const [x, y, z] = clump, u = Math.cos(yaw), v = Math.sin(yaw);
          const a = [x - v * .029, y, z + u * .029], b = [x + v * .029, y, z - u * .029];
          const c = [x + u * d * .54, y + h, z + v * d * .54], d1 = [x + u * d, y + h * .91, z + v * d];
          vertices.push(...a, ...b, ...c, ...c, ...b, ...d1);
        }
      }
    }
  }
  areaMesh(group, config.label ?? 'Leavey Road · blue-green bunchgrass on graded banks', vertices, finish(0x748049));
}

function shrubBeds(group, terrain, records, groundCover, label = 'Life Sciences · light groundcover bed') {
  for (const [x0, z0, x1, z1] of records) {
    const ring = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
    group.add(tintRing(ring, [], terrain, .31, groundCover, label));
  }
}

export function stopMark(signs, record, groundHeight) {
  const [x, z] = record.xz_m;
  const ground = groundHeight(x, z);
  const post = box(signs, 'Observed sign on a steel post', steel, [x, ground + .97, z], [.055, 1.94, .055]);
  const board = new THREE.Group();
  board.name = record.label;
  if (record.id) {
    const identity = { featureId: record.id, mapLayerId: trafficLayerId, osmControlId: record.osm_control_id, sourceIds: record.source_ids };
    Object.assign(post.userData, identity);
    Object.assign(board.userData, identity);
  }
  board.position.set(x, ground + 2.06, z);
  board.rotation.y = THREE.MathUtils.degToRad(record.heading_degrees);
  if (record.text === 'STOP') {
    const shape = new THREE.CircleGeometry(.34, 8, Math.PI / 8);
    const plate = new THREE.Mesh(shape, finish(0x9d3438));
    const border = new THREE.Mesh(new THREE.CircleGeometry(.365, 8, Math.PI / 8), signWhite);
    plate.position.z = .008;
    const back = new THREE.Mesh(border.geometry, steel);
    back.position.z = -.009;
    back.rotation.y = Math.PI;
    board.add(back, border, plate);
  } else if (record.text === 'YIELD') {
    const back = new THREE.Mesh(new THREE.CircleGeometry(.40, 3, -Math.PI / 2), finish(0xb13738));
    const face = new THREE.Mesh(new THREE.CircleGeometry(.29, 3, -Math.PI / 2), signWhite);
    face.position.z = .008;
    board.add(back, face);
  } else {
    box(board, record.label, signWhite, [0, 0, 0], [.47, .56, .042]);
  }
  if (typeof document !== 'undefined') {
    const yieldSign = record.text === 'YIELD';
    const text = signLettering(record.text, yieldSign ? .27 : record.text === 'STOP' ? .55 : .42, yieldSign ? .12 : .25,
      { color: yieldSign ? '#972930' : record.text === 'STOP' ? '#fff7e6' : '#272721' });
    if (yieldSign) text.position.y = .055;
    text.position.z = .028;
    board.add(text);
  }
  signs.add(board);
}

export function buildRainsCurbRamps(parent, terrain, ramps) {
  for (const { curb_xz_m:from, sidewalk_xz_m:to, width_m:width, dark_warning:warning } of ramps) {
    const steps=[];
    drapedStrip(steps,from,to,width,terrain,t=>.219+.106*THREE.MathUtils.smoothstep(t,0,1));
    const slab=areaMesh(parent,'Rains crossing · sloped curb apron',steps,concrete);
    slab.userData.walkSurface = true;
    slab.userData.curbApron = true;
    // Continue the back of the curb ramp down to the adjoining path.
    // The raised lip used to end abruptly over 30 cm above the terrain mesh.
    const run=Math.hypot(to[0]-from[0],to[1]-from[1]);
    const end=to.map((v,i)=>v+(v-from[i])*2.1/run);
    const tail=[];
    drapedStrip(tail,to,end,width,terrain,t=>.325-.173*THREE.MathUtils.smoothstep(t,0,1));
    const tie=areaMesh(parent,'Rains crossing · sidewalk tie-in',tail,concrete);
    tie.userData.walkSurface=tie.userData.curbApron=true;
    if (!warning) continue;
    const t0=.17,t1=.44;
    const interpolate = (t) => from.map((value,axis) => THREE.MathUtils.lerp(value,to[axis],t));
    const studs=[];
    drapedStrip(studs,interpolate(t0),interpolate(t1),width-.16,terrain,
      t=>.224+.106*THREE.MathUtils.smoothstep(THREE.MathUtils.lerp(t0,t1,t),0,1));
    areaMesh(parent,'Rains crossing · dark detectable warning panel',studs,tactile);
    const next=to.map((x,axis)=>x-from[axis]);
    const length=Math.hypot(...next);
    const normal=[next[1]/length,-next[0]/length];
    const across=Math.ceil((width-.2)/.105), along=Math.ceil(length*(t1-t0)/.085);
    const bumps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.023,.027,.012,7),tactile,across*along);
    const pose=new THREE.Object3D();
    for (let i=0;i<along;i++) {
      const t=THREE.MathUtils.lerp(t0,t1,(i+.5)/along);
      const [x,z]=interpolate(t);
      for (let j=0;j<across;j++) {
        const offset=((j+.5)/across-.5)*(width-.18);
        const u=x+normal[0]*offset,v=z+normal[1]*offset;
        pose.position.set(u,terrain.heightAt(u,v)+.235+.106*THREE.MathUtils.smoothstep(t,0,1),v);
        pose.updateMatrix();
        bumps.setMatrixAt(i*across+j,pose.matrix);
      }
    }
    bumps.name = 'Rains crossing · detectable warning studs';
    bumps.receiveShadow = true;
    parent.add(bumps);
  }
}

export function buildStreetscape(roads, signs, vegetation, ways, terrain, layout) {
  const materials = { asphalt: grain(asphalt, 213), concrete: grain(concrete, 228),
    weathered_asphalt: grain(finish(0x8b887e), 218) };
  const crossings = [...ways.values()].filter(w=>w.footway==='crossing')
    .flatMap(w=>[w.centerline_xz_m[0],w.centerline_xz_m.at(-1)]);
  for (const record of layout.roads) {
    const way = ways.get(record.way);
    const line = way && surveyedCenterline(way, record.nodes);
    if (!line) continue;
    const set = new THREE.Group();
    set.name = record.label;
    // At the two mapped walk junctions beside the chapel, carry the curb,
    // joints and panels through the same local taper as the walk surface.
    // This changes only the finish and does not register a road crossing.
    const tieIns = [];
    if (record.id === 'whelan-bluff-west') {
      const walk = ways.get('way/1077827116');
      for (const id of [9882139568, 9882139570]) {
        const joint = walk?.centerline_xz_m[walk.osm_node_ids.indexOf(id)];
        if (joint) tieIns.push(joint);
      }
    }
    if (record.id === 'chapel-whelan') {
      const walk = ways.get('way/816965798');
      const joint = walk?.centerline_xz_m[walk.osm_node_ids.indexOf(7630230531)];
      if (joint) tieIns.push(joint);
    }
    const point = pavement(set, record, line, terrain, materials, crossings.concat(tieIns));
    for (const banks of [layout.leavey_banks, layout.whelan_banks]) {
      if (record.id === banks?.ref_road) bunchGrass(vegetation, banks, record, line, point);
    }
    roads.add(set);
  }
  shrubBeds(vegetation, terrain, layout.life_sciences_south?.plant_boxes_xz_m ?? [], grass);
  surveyedPlanting(vegetation, terrain, layout);
  if (layout.burns_north?.bike_rack_xz_m) {
    const [x,z] = layout.burns_north.bike_rack_xz_m;
    const start = terrain.heightAt(x,z) + .24;
    const hoop = new THREE.CatmullRomCurve3([[0,0,0],[0,.55,0],[.085,.69,0],[.35,.69,0],[.43,.55,0],[.43,0,0]]
      .map((p)=>new THREE.Vector3(...p)));
    const geometry = new THREE.TubeGeometry(hoop, 15, .026, 6);
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(geometry, steel);
      mesh.name = 'Burns · exterior bicycle hoop';
      mesh.position.set(x, start, z + i * .64);
      signs.add(mesh);
    }
  }
  if (layout.engineering_aisle) engineeringAisle(roads, vegetation, terrain, layout.engineering_aisle);
  if (layout.rains_junction) buildRainsCurbRamps(roads,terrain,layout.rains_junction.ramps);
  for (const record of layout.physical_signs ?? []) stopMark(signs, record, terrain.heightAt);
}

const glazing = finish(0x42545e);
glazing.roughness = .53;
const darkGlass = finish(0x2d3c47);
darkGlass.roughness = .55;
const metal = finish(0x666d69);
const whiteCladding = finish(0xd8d8cf);
const greenTrellis = finish(0x52695f);
const panelJoint = finish(0xa49e8e);

function alongBeam(group, name, material, a, b, breadth, depth, cast = true) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const delta = end.clone().sub(start);
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = name;
  mesh.position.copy(start).lerp(end, .5);
  mesh.scale.set(delta.length(), breadth, depth);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), delta.normalize());
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function scienceFront(group, building, terrain, layout) {
  const { glazing_span_x_m: [x0, x1], plane_z_m: wall, stair } = layout;
  const plinth = terrain.heightAt((x0 + x1) / 2, wall + .4) + .24;
  const columns = Math.max(2, Math.round((x1 - x0) / 1.74));
  const span = (x1 - x0) / columns;
  box(group, 'Life Sciences · continuous concrete curtain-wall plinth', concrete,
    [(x0 + x1) / 2, plinth + .29, wall + .11], [x1 - x0, .58, .20]);
  for (const [row, localHeight] of layout.glass_rows_m.entries()) {
    const y = plinth + localHeight;
    const h = layout.glazing_height_m;
    for (let i = 0; i < columns; i++) {
      const x = x0 + (i + .50) * span;
      const material = (row + i * 7) % 12 < 2 ? darkGlass : glazing;
      box(group, 'Life Sciences · south curtain-wall panel', material, [x, y, wall + .06], [span - .065, h, .10]);
      box(group, 'Life Sciences · south vertical mullion', metal, [x - span / 2, y, wall + .16], [.059, h + .56, .11]);
    }
    box(group, 'Life Sciences · horizontal curtain-wall frame', metal,
      [(x0 + x1) / 2, y - h / 2, wall + .14], [x1 - x0, .085, .16]);
    if (row > 0) {
      box(group, 'Life Sciences · projecting shade blade', whiteCladding,
        [(x0 + x1) / 2, y - h / 2 - .03, wall + .54], [x1 - x0, .065, .77]);
    }
  }
  const [a, b] = [stair.start_x_m, stair.end_x_m];
  const low = terrain.heightAt(a, stair.faces_z_m[0]);
  for (let f = 0; f < 2; f++) {
    const left = f ? b : a, right = f ? a : b;
    const z = stair.faces_z_m[f];
    const y0 = low + stair.landing_heights_m[f], y1 = low + stair.landing_heights_m[f + 1];
    const n = Math.round((y1 - y0) / .177);
    const run = Math.abs(right - left) / n;
    alongBeam(group, 'Life Sciences · exterior stair stringer', whiteCladding,
      [left, y0 - .12, z + .54], [right, y1 - .12, z + .54], .28, .17);
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n;
      const x = THREE.MathUtils.lerp(left, right, t), y = THREE.MathUtils.lerp(y0, y1, t);
      box(group, 'Life Sciences · exterior stair tread', concrete, [x, y - .07, z], [run + .026, .16, 1.22]);
      if (i % 4 === 0) box(group, 'Life Sciences · stair guardrail post', metal, [x, y + .48, z + .61], [.043, .98, .043]);
    }
    alongBeam(group, 'Life Sciences · stair handrail', metal,
      [left, y0 + .96, z + .61], [right, y1 + .96, z + .61], .047, .047, false);
    box(group, 'Life Sciences · switchback stair landing', whiteCladding, [right, y1 - .14, (stair.faces_z_m[0] + stair.faces_z_m[1]) / 2],
      [1.80, .27, Math.abs(stair.faces_z_m[0] - stair.faces_z_m[1]) + 1.23]);
  }
  const canopy = Math.min(building.topY - .55, plinth + 11.9);
  for (let i = 0; i <= columns; i++) {
    const x = x0 + (x1 - x0) * i / columns;
    box(group, 'Life Sciences · south canopy cross member', whiteCladding, [x, canopy, wall + .84], [.09, .15, 1.72]);
  }
}

function facadeRun(points, along) {
  let remaining = along;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points.slice(i - 1, i + 1);
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (remaining <= length) {
      return { x: a[0] + remaining * dx / length, z: a[1] + remaining * dz / length,
        angle: -Math.atan2(dz, dx), nx: dz / length, nz: -dx / length };
    }
    remaining -= length;
  }
  return null;
}

function burnsPoolStair(group, terrain, stair) {
  const [x0, z0] = stair.bottom_xz_m;
  const [x1, z1] = stair.top_xz_m;
  const y0 = terrain.heightAt(x0, z0) + .105;
  const { rise_m: rise, width_m: width, treads: count } = stair;
  const angle = -Math.atan2(z1 - z0, x1 - x0);
  const run = Math.hypot(x1 - x0, z1 - z0) / count;
  const step = (t, y, edge = 0) => [
    THREE.MathUtils.lerp(x0, x1, t),
    y0 + y,
    THREE.MathUtils.lerp(z0, z1, t) + edge,
  ];
  for (let i = 0; i < count; i++) {
    const level = rise * (i + 1) / count;
    box(group, 'Burns pool stair · exterior tread', concrete, step((i + .5) / count, level - .10),
      [run + .016, .20, width], angle);
  }
  for (const sign of [-1, 1]) {
    const edge = sign * (width / 2 - .058);
    alongBeam(group, 'Burns pool stair · structural edge', whiteCladding,
      step(0, -.14, edge), step(1, rise - .14, edge), .28, .17);
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      box(group, 'Burns pool stair · metal post', metal, step(t, rise * t + .49, edge), [.045,.98,.045]);
    }
    for (const y of [.48,.98]) alongBeam(group, 'Burns pool stair · sloped guardrail', metal,
      step(0,y,edge), step(1,rise+y,edge), .041,.046);
  }
  const zLow = z1 - width / 2;
  const landingDepth = stair.wall_landing_z_m - zLow;
  box(group, 'Burns pool stair · landing at north return', concrete,
    [x1 - .63, y0 + rise - .12, zLow + landingDepth / 2], [1.42,.24,landingDepth]);
  for (const y of [.48,.98]) {
    alongBeam(group, 'Burns pool stair · landing guardrail', metal,
      [x1 - 1.27, y0 + rise + y, zLow + .07], [x1, y0 + rise + y, zLow + .07], .045, .05);
  }
  box(group, 'Burns pool stair · upper landing post', metal,
    [x1 - 1.27, y0 + rise + .49, zLow + .07], [.045,.98,.045]);
}

function burnsFront(group, building, terrain, layout) {
  const arc = layout.meeting_outline_xz_m;
  const shape = new THREE.Shape(arc.concat([[arc.at(-1)[0], arc.at(-1)[1] + layout.return_depth_m],
    [arc[0][0], arc[0][1] + layout.return_depth_m]]).map(([x, z]) => new THREE.Vector2(x, -z)));
  const ground = building.mesh.position.y;
  const cap = layout.cap_elevation_navd88_m - terrain.referenceElevation;
  const flank = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: cap - ground, bevelEnabled: false })
    .rotateX(-Math.PI / 2).translate(0, ground, 0), concrete);
  flank.name = 'Burns · curved north concrete wall and coping';
  flank.castShadow = flank.receiveShadow = true;
  group.add(flank);
  for (let run = 1.65; ; run += 3.1) {
    const face = facadeRun(arc, run);
    if (!face) break;
    const { x,z,nx,nz,angle } = face;
    const y0 = terrain.heightAt(x, z);
    box(group, 'Burns · north curved façade upper glazing', darkGlass, [x + nx * .10, y0 + layout.narrow_glass_rows_m[0], z + nz * .10],
      [1.77, 1.47, .17], angle);
    if (Math.round(run / 3.1) % 3 !== 1) {
      box(group, 'Burns · north lower dark pane', glazing, [x + nx * .09, y0 + layout.narrow_glass_rows_m[1], z + nz * .09],
        [1.77, 1.17, .16], angle);
    }
    const seam = facadeRun(arc, run + 1.04);
    if (seam) box(group, 'Burns · pre-cast concrete panel joint', panelJoint,
      [seam.x + seam.nx * .023, (ground + cap) / 2, seam.z + seam.nz * .023],
      [.024, cap - ground - .21, .030], seam.angle);
  }
  if (layout.pool_stair) burnsPoolStair(group, terrain, layout.pool_stair);
}

function fanPalms(group, terrain, positions) {
  const brown = finish(0x5e503f);
  const leaf = [finish(0x697547), finish(0x879354), finish(0x566537)];
  const leaves = leaf.map(() => []);
  const trunk = new THREE.CylinderGeometry(.106, .155, 1, 8);
  positions.forEach(([x, z, h, radius = 1.18], i) => {
    const y = terrain.heightAt(x, z) + .06;
    const tilt = Math.sin(i * 2.3) * Math.min(.74, h * .13);
    const model = new THREE.Mesh(trunk, brown);
    model.name = 'Fan-palm trunk';
    model.position.set(x + tilt / 2, y + h / 2, z);
    model.scale.set(radius / 1.16, Math.hypot(h, tilt), radius / 1.16);
    model.rotation.z = -Math.atan2(tilt, h);
    model.castShadow = true;
    group.add(model);
    for (let fan = 0; fan < 18; fan++) {
      const yaw = fan * 2.39996 + i;
      const tier = Math.floor(fan / 6);
      const radiusScale = [1.02, .94, .66][tier] * (1 - (fan % 3) * .095) * radius;
      const centerHeight = [-.11, .17, .54][tier] * radius;
      const center = (angle, spread, stroke) => [
        x + tilt + Math.cos(angle) * radiusScale * spread,
        y + h + centerHeight + stroke * radiusScale,
        z + Math.sin(angle) * radiusScale * spread,
      ];
      const anchor = [x + tilt, y + h, z];
      const hub = center(yaw, .49, .17);
      leaves[tier].push(...anchor, ...center(yaw - .071, .48, .165), ...hub,
        ...anchor, ...hub, ...center(yaw + .071, .48, .165));
      for (let blade = 0; blade < 12; blade++) {
        const roll = (blade - 5.5) / 7.5;
        const angle = yaw + roll * 1.12;
        const lengthScale = 1.03 - Math.abs(roll) * .25;
        const droop = [-.26, -.015, .16][tier] - Math.abs(roll) * .13;
        const spine = center(angle, lengthScale * .92, droop * .56 + .10);
        const tip = center(angle, lengthScale * 1.3, droop);
        leaves[blade % leaf.length].push(...hub, ...center(angle - .058, lengthScale * .91, droop * .6 + .066),
          ...spine, ...hub, ...spine, ...center(angle + .058, lengthScale * .91, droop * .6 + .066),
          ...spine, ...tip, ...center(angle + .049, lengthScale * .94, droop * .67 + .075));
      }
    }
  });
  leaves.forEach((vertices, i) => {
    const fronds = areaMesh(group, i === 0 ? 'Burns · low fan-palm fronds' : 'Fan palm · split fronds', vertices, leaf[i]);
    if (fronds) fronds.castShadow = true;
  });
}

function surveyedPlanting(group, terrain, layout) {
  const burns = layout.burns_north;
  const chapel = layout.chapel_east;
  const palms = (burns?.palms_xz_m ?? []).concat(chapel?.palms_xz_m ?? []);
  fanPalms(group, terrain, palms);
  const broadleaf = (burns?.trees_xz_m ?? []).map(([x, z, height, radius]) => ({
    form: 'broadleaf', xz_m: [x,z], height_m: height, radius_m: radius, ground_m: terrain.heightAt(x,z),
  }));
  if (broadleaf.length) addTrees(group, broadleaf, finish(0x758951));
  if (chapel?.lawn_xz_m) group.add(tintRing(chapel.lawn_xz_m, [], terrain, .035, finish(0x829e57), 'Chapel east · Whelan lawn'));
  if (burns?.border_xz_m) {
    group.add(tintRing(burns.border_xz_m, [], terrain, .28, finish(0x70844d), 'Burns · planted frontage border'));
    const mauve = finish(0xa16e91);
    const pale = finish(0xb68f9e);
    const flowers = [[], []];
    const center = [-147.6, 101.8];
    for (let i = 0; i < 152; i++) {
      const r = Math.sqrt(i / 152);
      const angle = i * 2.39996;
      const x = center[0] + Math.cos(angle) * r * 4.1;
      const z = center[1] + Math.sin(angle) * r * 1.3;
      const y = terrain.heightAt(x,z) + .34 + (i % 5) * .029;
      flowers[i % 2].push(x - .071,y,z - .022, x,y + .08,z + .034, x + .084,y + .018,z - .044);
    }
    for (const [i, material] of [mauve,pale].entries()) areaMesh(group, 'Burns · mauve groundcover blossoms', flowers[i], material);
  }
}

function leaveyFront(group, layout, terrain) {
  for (const { edge_xz_m: [a, b], fraction, height_m: height, width_m: width } of layout.trellises) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    const unit = [dx / length, dz / length], outward = [-unit[1], unit[0]];
    const x = a[0] + dx * fraction, z = a[1] + dz * fraction;
    const y = terrain.heightAt(x + outward[0] * .2, z + outward[1] * .2) + height;
    const point = (u, v) => [x + unit[0] * u + outward[0] * v, y, z + unit[1] * u + outward[1] * v];
    alongBeam(group, 'Leavey 6 · green trellis header', greenTrellis, point(-width / 2, .78), point(width / 2, .78), .12, .14);
    for (let offset = -width / 2 + .13; offset < width / 2; offset += .36) {
      alongBeam(group, 'Leavey 6 · projecting trellis joist', greenTrellis, point(offset, -.07), point(offset, .99), .105, .088);
    }
  }
}

export function buildStreetFrontages(buildings, terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Visible street-facing architectural details';
  function addFrontage(record, build) {
    const building = record && buildings.get(record.id);
    if (!building) return;
    const frontage = new THREE.Group();
    frontage.userData.buildingOwnerId = record.id;
    build(frontage, building);
    group.add(frontage);
  }
  addFrontage(layout.life_sciences_south, (frontage, building) => scienceFront(frontage, building, terrain, layout.life_sciences_south));
  addFrontage(layout.burns_north, (frontage, building) => burnsFront(frontage, building, terrain, layout.burns_north));
  addFrontage(layout.leavey_6_front, (frontage) => leaveyFront(frontage, layout.leavey_6_front, terrain));
  addFrontage(layout.engineering_aisle, (frontage) => designCenter(frontage, terrain, layout.engineering_aisle.entrance));
  return group;
}

const fireRed = finish(0xad594b);
const woodRail = finish(0xd5c9a1);
const pavementSeam = finish(0x625f55);
const tactile = finish(0x656664);
const ribbedMetal = finish(0xbebfb6);
const threshold = finish(0xd5cabb);
const windowFrame = finish(0xe0dfd4);

function engineeringAisle(group, planting, terrain, layout) {
  const point = (x, z, height) => [x, terrain.heightAt(x, z) + height, z];
  const deck = .214;
  const concreteWalk = layout.entrance.apron_xz_m;
  group.add(tintRing(layout.asphalt_xz_m, [], terrain, deck, asphalt, 'Engineering interior aisle · asphalt'));
  const apron = tintRing(concreteWalk, [], terrain, deck + .048, concrete, 'Engineering Design Center · concrete arrival apron');
  apron.userData.walkSurface = true;
  group.add(apron);
  const pavers = [], stripes = [], sealant = [], fire = [];
  for (const row of layout.white_stall_dividers) {
    for (const z of row.z_m) {
      for (const offset of [-.105, .105]) {
        drapedStrip(stripes, [row.start_x_m, z + offset], [row.end_x_m, z + offset], .079, terrain, deck + .022);
      }
    }
  }
  for (const z of layout.west_wheel_stops_z_m) {
    box(group, 'Engineering aisle · concrete wheel stop', curb, point(10.98, z, deck + .078), [.165, .128, 1.56]);
  }
  const [x0, z0, x1, z1] = layout.threshold_xz_m;
  const stripe = (x, along) => [x, THREE.MathUtils.lerp(z0, z1, (x - x0) / (x1 - x0)) + along];
  for (const edge of [-.98, .98]) drapedStrip(stripes, stripe(x0, edge), stripe(x1, edge), .17, terrain, deck + .024);
  for (let x = x0 + .15; x < x1 - .3; x += 1.56) {
    drapedStrip(stripes, stripe(x, -.98), stripe(Math.min(x1, x + 1.55), .98), .088, terrain, deck + .024);
  }
  for (const [x, start, end] of [[17.0, 1.7, 47.2], [20.92, 28.1, 51.6]]) {
    drapedStrip(sealant, [x, start], [x + .81, end], .13, terrain, deck + .011);
  }
  const fireEdge = layout.fire_line_xz_m;
  for (let i = 1; i < fireEdge.length; i++) {
    drapedStrip(fire, fireEdge[i - 1], fireEdge[i], .245, terrain, deck + .019);
  }
  for (const z of [-5.5, -2, 1.5]) drapedStrip(pavers, [25.68, z], [30.52, z], .022, terrain, deck + .053);
  areaMesh(group, 'Engineering aisle · white parking and hatch paint', stripes, white);
  areaMesh(group, 'Engineering aisle · dark asphalt sealant', sealant, pavementSeam);
  areaMesh(group, 'Engineering aisle · red fire lane stripe', fire, fireRed);
  areaMesh(group, 'Engineering Design Center · apron expansion joints', pavers, pavementSeam);
  const [a, b, c, d] = layout.entrance.tactile_xz_m;
  group.add(tintRing([[a,b],[c,b],[c,d],[a,d]], [], terrain, deck + .063, tactile, 'Engineering Design Center · tactile strip'));
  for (let i = 0; i < concreteWalk.length - 1; i++) {
    alongBeam(group, 'Engineering Design Center · apron curb', curb,
      point(...concreteWalk[i], .23), point(...concreteWalk[i + 1], .23), .17, .13);
  }

  const rail = (points, material, name, levels, spacing, thickness) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points.slice(i - 1, i + 1);
      for (const h of levels) alongBeam(group, name, material, point(...a,h), point(...b,h), thickness, thickness);
      const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing);
      const height = levels.at(-1);
      for (let post = i === 1 ? 0 : 1; post <= count; post++) {
        const p = a.map((v,j) => THREE.MathUtils.lerp(v,b[j],post / count));
        box(group, name + ' post', material, point(...p, height / 2), [thickness, height, thickness]);
      }
    }
  };
  rail(layout.buffer_rail_xz_m, woodRail, 'Engineering aisle · light timber guard', [.49, .99], 2.65, .091);
  rail(layout.entrance.curved_rail_xz_m, steel, 'Engineering Design Center · curved approach handrail', [.60, 1.08], 1.8, .049);
  for (const [x, z] of layout.entrance.bollards_xz_m) {
    box(group, 'Engineering Design Center · square bollard', steel, point(x, z, .75), [.128, .98, .128]);
  }
  shrubBeds(planting, terrain, layout.entrance.tree_islands_xz_m.map(([x,z,w,d]) => [x-w,z-d,x+w,z+d]), grass, 'Engineering Design Center · planted island');
  const fireLength = fireEdge.at(-1)[1] - fireEdge[0][1];
  if (typeof document !== 'undefined' && fireLength > 5) {
    const sign = signLettering('NO PARKING FIRE LANE', 3.9, .225, {color:'#f1eee4'});
    sign.name = 'Engineering aisle · fire lane lettering';
    sign.position.set(22.56, terrain.heightAt(22.56,11.30) + deck + .024, 11.30);
    sign.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    group.add(sign);
  }
}

function designCenter(group, terrain, entry) {
  const front = z => 30.655 + (z + 14.464) * .102 / 21.507;
  const z0 = -14.19, z1 = 6.76;
  const reference = terrain.referenceElevation;
  const base = 46.15 - reference;
  const sill = terrain.heightAt(front(entry.door_z_m) - .52, entry.door_z_m) + .27;
  const door = { at: entry.door_z_m, width: 2.86, low: sill, high: sill + 2.54 };
  const window = { at: entry.window_z_m, width: 1.77, low: sill + .94, high: sill + 2.45 };
  const wallPoint = (z,y,offset) => [front(z) - offset, y, z];
  for (let y = base + .38; y < 49.66 - reference; y += .086) {
    const cutouts = [window,door].filter(({low,high}) => y >= low && y <= high)
      .map(({at,width}) => [at - width / 2, at + width / 2]);
    const runs = intervals(z1 - z0, cutouts.map(([a,b]) => [a - z0,b - z0]));
    for (const [a,b] of runs) alongBeam(group, 'Engineering Design Center · horizontal metal rib',
      ribbedMetal, wallPoint(z0+a,y,.047), wallPoint(z0+b,y,.047), .023, .047, false);
  }
  for (const opening of [window,door]) {
    const {at,width,low,high} = opening;
    const h=high-low, middle=(high+low)/2;
    box(group, 'Engineering Design Center · silver frame', windowFrame, wallPoint(at,middle,.067), [.13,h,width]);
    const name = opening === door ? 'Engineering Design Center · glazed entry doors' : 'Engineering Design Center · framed window glass';
    box(group, name, darkGlass, wallPoint(at,middle,.142), [.062,h-.13,width-.13]);
  }
  const sillPlate = box(group, 'Engineering Design Center · door threshold', windowFrame,
    wallPoint(door.at,sill+.013,.24), [.36,.026,door.width]);
  sillPlate.userData.walkSurface = true;
  for (const offset of [-.15,.15]) {
    const z = door.at+offset;
    box(group, 'Engineering Design Center · brushed door pull', steel, wallPoint(z,sill+1.08,.25), [.044,.34,.026]);
    for (const height of [.94,1.22]) {
      box(group, 'Engineering Design Center · pull mount', steel, wallPoint(z,sill+height,.217), [.065,.035,.035]);
    }
  }
  for (const z of [door.at-.83,door.at,door.at+.83]) {
    box(group, 'Engineering Design Center · double-door mullion', windowFrame, wallPoint(z,sill+1.21,.177), [.044,2.43,.058]);
  }
  for (const y of [sill+.83,sill+2.08]) {
    box(group, 'Engineering Design Center · sidelight frame', windowFrame, wallPoint(door.at,y,.182), [.046,.061,2.80]);
  }
  box(group, 'Engineering Design Center · eave gutter', threshold,
    wallPoint((z0+z1)/2,49.99-reference,.19), [.14,.15,z1-z0]);
  if (typeof document !== 'undefined') {
    const name = signLettering(['CHERYL AND ROBERT GROSS','ENGINEERING DESIGN CENTER'], 3.38, .367, {color:'#383937'});
    name.name = 'Engineering Design Center · permanent lettering';
    name.position.set(...wallPoint(entry.sign_z_m,48.58-reference,.108));
    name.rotation.y = -Math.PI/2;
    group.add(name);
  }
}
