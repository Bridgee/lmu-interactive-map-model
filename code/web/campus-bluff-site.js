import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { buildXavierRearFacade } from './xavier-rear.js?v=b8a';
import { addArrupeRoofDetails } from './jesuit-community.js?v=b8a';
import { addTrees } from './landscape.js?v=b8a';
import { tintRing } from './campus-fields.js?v=b8a';

const radians = THREE.MathUtils.degToRad;
// Paving is drawn this far above the terrain. Steps that start on it use the same lift.
const PAVING_LIFT = .208;

export function addFiatGardenStop(data, entry) {
  const stop = entry?.walk_stop;
  if (!stop || data.route_endpoints.walk.some(({id}) => id === entry.endpoint)) return;
  const way = data.highways.find(({id}) => id === stop.way_id);
  const insert = way?.osm_node_ids.indexOf(stop.segment_end);
  if (!(insert > 0)) return;
  way.osm_node_ids.splice(insert,0,stop.node);
  way.centerline_xz_m.splice(insert,0,stop.xz_m);
  data.route_endpoints.walk.push({ id:entry.endpoint,node:stop.node,label:stop.label });
}

function arcSurface({ center: [x, z], inner, outer, start, end, heightAt, depth = 0 }) {
  const positions = [];
  const count = Math.ceil((end - start) / 7.5);
  const at = (radius, i) => {
    const heading = radians(start + (end - start) * i / count);
    const xx = x + radius * Math.sin(heading);
    const zz = z - radius * Math.cos(heading);
    return [xx, heightAt(xx, zz), zz];
  };
  const under = ([a, y, b]) => [a, y - depth, b];
  const quad = (a, b, c, d) => positions.push(...a, ...b, ...c, ...c, ...b, ...d);
  for (let i = 0; i < count; i++) {
    const a = at(inner, i);
    const b = at(outer, i);
    const c = at(inner, i + 1);
    const d = at(outer, i + 1);
    if (inner) quad(a, c, b, d);
    else positions.push(...a, ...d, ...b);
    if (!depth) continue;
    quad(b, d, under(b), under(d));
    quad(c, a, under(c), under(a));
    if (i === 0) quad(a, b, under(a), under(b));
    if (i === count - 1) quad(d, c, under(d), under(c));
  }
  return positions;
}

export function buildBluffSite(terrain, { tongva, lookout, sculpture_garden: garden }) {
  const group = new THREE.Group();
  group.name = 'Bluff walks, Tongva Memorial plaza and overlook planting';
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.97, side: THREE.DoubleSide });
  const stone = groundMaterial('stone', 0xc8b79c);
  const seat = material(0xb4a183);
  const cap = groundMaterial('stone', 0xcbb99d);
  const inset = groundMaterial('stone', 0x847d70);
  const line = material(0x9b8d7a);
  const plaque = material(0x4b5049);
  const scrub = [material(0x626545), material(0x7e8151), material(0x888262)];
  const boulder = [material(0x7d7567), material(0xa39378), material(0x918167)];
  const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
  const foliageGeometry = new THREE.IcosahedronGeometry(1, 1);
  const leafGeometry = new THREE.ConeGeometry(0.13, 0.65, 4);
  function surface(name, points, finish) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    if (finish.map) setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  function component(geometry, finish, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  const { center_xz_m: center, plaza_radius_m: outer, inset_radius_m: inner } = tongva;
  const raised = (offset) => (x, z) => terrain.heightAt(x, z) + offset;
  const ring = { center, start: 0, end: 360 };
  if (tongva.apron_radius_m) {
    const gravel = groundMaterial('gravel', 0xbaa988);
    surface('Tongva Memorial · decomposed granite apron',
      arcSurface({ ...ring, inner: outer, outer: tongva.apron_radius_m, heightAt: raised(0.083) }), gravel);
  }
  surface('Tongva Memorial · circular sandstone paving',
    arcSurface({ ...ring, inner, outer, heightAt: raised(0.19), depth: 0.18 }), stone);
  surface('Tongva Memorial · dark pavement inset',
    arcSurface({ ...ring, inner: 0, outer: inner, heightAt: raised(0.196) }), inset);
  surface('Tongva Memorial · stone inset border',
    arcSurface({ ...ring, inner: inner - 0.10, outer: inner, heightAt: raised(0.216) }), line);
  const rays = [];
  const pavementPoint = (angle, radius) => [center[0] + Math.sin(angle) * radius, center[1] - Math.cos(angle) * radius];
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    drapedStrip(rays, pavementPoint(angle, inner * 0.22), pavementPoint(angle, inner - 0.10), 0.038, terrain, 0.219);
  }
  surface('Tongva Memorial · radiating stone joints in the center inset', rays, line);

  const approach = [];
  for (let i = 1; i < tongva.approach_xz_m.length; i++) {
    drapedStrip(approach, tongva.approach_xz_m[i - 1], tongva.approach_xz_m[i], tongva.approach_width_m, terrain, 0.19);
  }
  surface('Tongva Memorial · approach spur', approach, stone);
  for (const [start, end] of tongva.bench_arcs_degrees) {
    const run = { center, start, end };
    surface('Tongva Memorial · curved seat wall',
      arcSurface({ ...run, inner: 3.29, outer: 3.92, heightAt: raised(0.61), depth: 0.46 }), seat);
    surface('Tongva Memorial · projecting stone seat cap',
      arcSurface({ ...run, inner: 3.23, outer: 3.98, heightAt: raised(0.68), depth: 0.078 }), cap);
    surface('Tongva Memorial · horizontal masonry joint',
      arcSurface({ ...run, inner: 3.286, outer: 3.924, heightAt: raised(0.397), depth: 0.017 }), line);
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const [x, z] of tongva.plaque_xz_m) {
    const y = terrain.heightAt(x, z);
    component(rockGeometry, boulder[0], x, y + 0.17, z, 0.53, 0.34, 0.46);
    component(box, plaque, x, y + 0.39, z - 0.02, 0.47, 0.05, 0.32).rotation.x = -0.2;
  }

  tongva.planting_xz_m.forEach(([x, z], i) => {
    const y = terrain.heightAt(x, z);
    const mound = 0.62 + (i % 4) * 0.09;
    component(foliageGeometry, scrub[i % scrub.length], x, y + mound * 0.4, z, mound * 1.15, mound * 0.72, mound);
    if (i % 2 === 0) component(rockGeometry, boulder[i % boulder.length], x + 0.42, y + 0.19, z - 0.32, 0.38, 0.24, 0.29);
  });
  lookout.outer_rock_line_xz_m.forEach(([x, z], i) => {
    const y = terrain.heightAt(x, z);
    component(rockGeometry, boulder[i % boulder.length], x, y + 0.21, z, 0.57, 0.30, 0.45).rotation.y = i;
  });
  for (const [x, z] of lookout.agave_like_groups_xz_m) {
    const y = terrain.heightAt(x, z);
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7;
      const leaf = component(leafGeometry, scrub[i % scrub.length], x + 0.21 * Math.sin(angle), y + 0.28,
        z - 0.21 * Math.cos(angle), 1, 0.85 + (i % 3) * 0.11, 0.52);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.set(-0.73, -angle, 0);
    }
  }
  if (garden) group.add(buildSculptureGarden(terrain,garden));
  return group;
}

function buildSculptureGarden(terrain, garden) {
  const group = new THREE.Group();
  group.name = 'Sculpture Garden · bluff-side seats and paths';
  const tones = {
    block: groundMaterial('stone',0xa69072), cap: groundMaterial('concrete',0xc8bcab),
    gravel: groundMaterial('gravel',0xb2a083),
    support: new THREE.MeshStandardMaterial({ color:0x827b68,roughness:.96 }),
    slat: new THREE.MeshStandardMaterial({ color:0x98876d,roughness:.94 }),
    lamp: new THREE.MeshStandardMaterial({ color:0xe0d5ba,roughness:.52,emissive:0xffead0 }),
  };
  tones.lamp.userData.nightGlow = true;
  tones.lamp.emissiveIntensity = 0;
  function surface(name, vertices, finish) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry,finish);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const path = [];
  for (const [i, after] of garden.gravel_path_xz_m.slice(1).entries()) {
    drapedStrip(path,garden.gravel_path_xz_m[i],after,garden.gravel_width_m,terrain,.065);
  }
  surface('Sculpture Garden · decomposed granite path',path,tones.gravel);
  const seat = garden.curved_seat;
  const arc = { center:seat.center_xz_m, start:seat.arc_degrees[0],end:seat.arc_degrees[1] };
  const grade = terrain.heightAt(...seat.grade_sample_xz_m);
  surface('Sculpture Garden · stacked masonry seat',arcSurface({ ...arc,
    inner:seat.radius_m-.28,outer:seat.radius_m+.28,heightAt:()=>grade+.47,depth:.52 }),tones.block);
  surface('Sculpture Garden · pale seat coping',arcSurface({ ...arc,
    inner:seat.radius_m-.34,outer:seat.radius_m+.34,heightAt:()=>grade+.533,depth:.066 }),tones.cap);
  for (const height of [.13,.24,.35]) {
    surface('Sculpture Garden · seat-wall course',arcSurface({ ...arc,
      inner:seat.radius_m-.283,outer:seat.radius_m+.283,heightAt:()=>grade+height,depth:.012 }),tones.cap);
  }
  const bench = new THREE.Group();
  const [x,z] = garden.bench.xz_m;
  bench.name = 'Sculpture Garden · weathered wooden slat bench';
  bench.position.set(x,terrain.heightAt(x,z),z);
  bench.rotation.y = Math.PI-radians(garden.bench.heading_degrees);
  group.add(bench);
  const unitBox = new THREE.BoxGeometry(1,1,1);
  function part(parent,partName,geometry,material,position,scale) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = partName;
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  for (const side of [-1,1]) {
    part(bench,'Bench leg',unitBox,tones.support,[side*.67,.232,.031],[.108,.464,.44]);
    part(bench,'Bench back support',unitBox,tones.support,[side*.67,.62,-.219],[.092,.55,.095]).rotation.x = -.12;
  }
  for (let i=0;i<5;i++) part(bench,'Seat slat',unitBox,tones.slat,[0,.457,-.18+i*.091],[1.91,.065,.070]);
  for (let i=0;i<4;i++) part(bench,'Back slat',unitBox,tones.slat,[0,.56+i*.091,-.205-i*.007],[1.91,.073,.060]);
  const lamp = new THREE.CylinderGeometry(.062,.073,1,10);
  const crown = new THREE.ConeGeometry(.088,.075,10);
  for (const [lx,lz] of garden.bollard_lights_xz_m) {
    const y = terrain.heightAt(lx,lz);
    part(group,'Garden low path light',lamp,tones.support,[lx,y+.347,lz],[1,.695,1]);
    part(group,'Garden light lens',lamp,tones.lamp,[lx,y+.752,lz],[1,.135,1]);
    part(group,'Garden light pointed cap',crown,tones.support,[lx,y+.85,lz],[1,1,1]);
  }
  if (garden.book_exchange) {
    const { xz_m:[u,v],heading_degrees:heading } = garden.book_exchange;
    const cabinet = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color:0x986943,roughness:.93 });
    const shade = new THREE.MeshStandardMaterial({ color:0x594333,roughness:.96 });
    const lens = new THREE.MeshStandardMaterial({ color:0xc2b89d,roughness:.27,metalness:.08 });
    cabinet.name = 'Sculpture Garden · wooden book exchange';
    cabinet.position.set(u,terrain.heightAt(u,v),v);
    cabinet.rotation.y = Math.PI-radians(heading);
    group.add(cabinet);
    part(cabinet,'Book exchange post',unitBox,wood,[0,.59,0],[.13,1.18,.14]).userData.walkBlocker = true;
    part(cabinet,'Book exchange cabinet',unitBox,wood,[0,1.35,0],[.64,.57,.33]);
    const cover = part(cabinet,'Sloping cabinet cover',unitBox,wood,[0,1.665,.018],[.72,.066,.43]);
    cover.rotation.x = .13;
    part(cabinet,'Cabinet inset',unitBox,shade,[0,1.33,.172],[.49,.38,.030]);
    part(cabinet,'Cabinet top nameplate',unitBox,lens,[0,1.563,.195],[.47,.064,.018]);
    for (const [i,color] of [0xb8a77d,0x77908b,0x9c7155,0xd1b67e,0xbba4a0].entries()) {
      const paper = new THREE.MeshStandardMaterial({color,roughness:.98});
      part(cabinet,'Book spine',unitBox,paper,[-.191+i*.081,1.262+(i%3)*.016,.204],[.047,.15+(i%3)*.032,.015]);
    }
    part(cabinet,'Wooden cabinet latch',unitBox,wood,[.221,1.34,.225],[.07,.028,.04]);
  }
  return group;
}

const bluffLetterOutlines = {
  L: [[0.02, 1], [0.49, 1], [0.49, 0.88], [0.36, 0.88], [0.36, 0.19],
    [0.82, 0.19], [0.82, 0.36], [1, 0.36], [1, 0], [0, 0], [0, 0.12], [0.15, 0.12], [0.15, 0.88], [0.02, 0.88]],
  M: [[0, 0], [0, 1], [0.28, 1], [0.5, 0.48], [0.73, 1], [1, 1], [1, 0], [0.81, 0],
    [0.81, 0.70], [0.55, 0.20], [0.45, 0.20], [0.19, 0.70], [0.19, 0]],
  U: [[0, 1], [0.42, 1], [0.42, 0.88], [0.31, 0.88], [0.31, 0.28], [0.36, 0.20], [0.51, 0.17],
    [0.68, 0.19], [0.73, 0.28], [0.73, 0.88], [0.60, 0.88], [0.60, 1], [1, 1], [1, 0.88],
    [0.91, 0.88], [0.91, 0.23], [0.84, 0.09], [0.71, 0.02], [0.52, 0], [0.32, 0.02], [0.19, 0.10],
    [0.12, 0.24], [0.12, 0.88], [0, 0.88]],
};

export function buildBluffLetters(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'LMU';
  const whiteConcrete = new THREE.MeshStandardMaterial({
    color: 0xf2eee0, roughness: 0.94, side: THREE.DoubleSide,
  });
  const edges = new THREE.MeshStandardMaterial({
    color: 0xc6bcaa, roughness: 0.98, side: THREE.DoubleSide,
  });
  const heading = radians(layout.baseline_heading_degrees);
  const across = [Math.sin(heading), -Math.cos(heading)];
  const upslope = [across[1], -across[0]];
  const thickness = layout.concrete_thickness_m;

  function geometry(positions) {
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mesh.computeVertexNormals();
    return mesh;
  }

  for (const { glyph, center_xz_m: [centerX, centerZ], width_m: width, horizontal_run_m: run } of layout.letters) {
    const ring = bluffLetterOutlines[glyph].map(([x, y]) => {
      const acrossMetres = (x - 0.5) * width;
      const upslopeMetres = (y - 0.5) * run;
      return new THREE.Vector2(centerX + across[0] * acrossMetres + upslope[0] * upslopeMetres,
        centerZ + across[1] * acrossMetres + upslope[1] * upslopeMetres);
    });
    const top = [];
    const side = [];
    const point = ({ x, y: z }, lift = thickness) => [x, terrain.heightAt(x, z) + lift, z];
    function drape(a, b, c) {
      if (Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) <= 0.95) {
        top.push(...point(a), ...point(c), ...point(b));
        return;
      }
      const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
      drape(a, ab, ca);
      drape(ab, b, bc);
      drape(ca, bc, c);
      drape(ab, bc, ca);
    }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring, [])) drape(ring[a], ring[b], ring[c]);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const count = Math.ceil(a.distanceTo(b) / 0.65);
      let last = a;
      for (let j = 1; j <= count; j++) {
        const next = a.clone().lerp(b, j / count);
        side.push(...point(last), ...point(next), ...point(last, -0.06),
          ...point(next), ...point(next, -0.06), ...point(last, -0.06));
        last = next;
      }
    }
    const slab = new THREE.Mesh(geometry(top), whiteConcrete);
    slab.name = `${glyph} · painted concrete on B23 slope`;
    slab.receiveShadow = true;
    slab.userData.placeId = 'lmu/place/bluff-letters';
    const edge = new THREE.Mesh(geometry(side), edges);
    edge.receiveShadow = true;
    group.add(slab, edge);
  }
  return group;
}

function xavierEntrance(spec, terrain, base, plaster, stone, glass) {
  const portal = new THREE.Group();
  portal.name = 'Xavier Hall · Ignatian Circle arched entrance';
  const [x,z] = spec.center_xz_m;
  const {steps} = spec;
  portal.position.set(x,steps.floor_elevation_m-terrain.referenceElevation-base+PAVING_LIFT,z);
  portal.rotation.y = radians(spec.yaw_degrees);
  portal.userData.featureId = 'way/420831421';
  const arch = (ring, radius, spring, bottom) => ring.moveTo(-radius,bottom)
    .lineTo(radius,bottom).lineTo(radius,spring).absarc(0,spring,radius,0,Math.PI,false)
    .lineTo(-radius,bottom).closePath();
  const radius = .94;
  const spring = 2.28;
  const outer = arch(new THREE.Shape(),1.18,spring,0);
  outer.holes.push(arch(new THREE.Path(),radius,spring,.055));
  function add(name, geometry, material, position) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    portal.add(mesh);
    return mesh;
  }
  const boxPart = (name,finish,point,size) => add(name,new THREE.BoxGeometry(...size),finish,point);
  const wood = new THREE.MeshStandardMaterial({color:0x554237,roughness:.82});
  const deep = new THREE.MeshStandardMaterial({color:0x36312c,roughness:.81});
  const paving = groundMaterial('pavers',0xa06b5f);
  boxPart('Xavier entrance · projecting stucco portal wall',plaster,[0,4.22,-.21],[3.86,8.44,.42]);
  add('Xavier entrance · arched pale stone jamb',
    new THREE.ExtrudeGeometry(outer,{depth:.36,bevelEnabled:false,curveSegments:20}),stone,[0,0,-.15]);
  add('Xavier entrance · arched door recess',
    new THREE.ShapeGeometry(arch(new THREE.Shape(),radius,spring,.055),20),deep,[0,0,.045]);
  add('Xavier entrance · dark arched transom',
    new THREE.ShapeGeometry(arch(new THREE.Shape(),radius-.079,spring,2.12),18),glass,[0,0,.070]);
  boxPart('Xavier door · arched transom bar',stone,[0,2.10,.083],[1.90,.071,.063]);
  for (const side of [-1,1]) {
    boxPart('Xavier · recessed dark timber entrance door',wood,[side*.464,1.064,.085],[.899,2.05,.084]);
    boxPart('Xavier · upper door glass',glass,[side*.467,1.55,.138],[.58,.85,.038]);
    boxPart('Xavier · lower timber door panel',deep,[side*.468,.59,.137],[.61,.67,.029]);
    boxPart('Xavier door · pull',stone,[side*.16,1.02,.182],[.032,.26,.061]);
    boxPart('Xavier entrance · engaged pilaster',plaster,[side*1.48,2.06,.075],[.27,4.12,.42]);
    boxPart('Xavier entrance · pilaster base',stone,[side*1.48,.21,.163],[.48,.39,.52]);
    boxPart('Xavier entrance · pilaster capital',stone,[side*1.48,4.08,.152],[.50,.18,.54]);
    const pier = new THREE.Group();
    pier.name = 'Xavier entrance · paired arched window';
    pier.position.set(side*.50,4.60,0);
    for (const [name, shape, finish, z] of [
      ['Xavier · stone arched window frame',arch(new THREE.Shape(),.43,1.12,0),stone,.077],
      ['Xavier · paired arched window glazing',arch(new THREE.Shape(),.337,1.10,.10),glass,.127],
    ]) {
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape,16),finish);
      mesh.name = name;
      mesh.position.z = z;
      pier.add(mesh);
    }
    for (const y of [.36,.72,1.10]) {
      const muntin = new THREE.Mesh(new THREE.BoxGeometry(.67,.039,.035),plaster);
      muntin.position.set(0,y,.148);
      pier.add(muntin);
    }
    const split = new THREE.Mesh(new THREE.BoxGeometry(.038,1.29,.04),plaster);
    split.position.set(0,.76,.149);
    pier.add(split);
    portal.add(pier);
  }
  boxPart('Xavier · shallow stone balcony sill',plaster,[0,4.18,.24],[2.53,.18,.62]);
  for (const y of [4.31,4.63]) boxPart('Xavier · pierced balcony screen cap',stone,[0,y,.38],[2.16,.09,.28]);
  for (let i=0;i<10;i++) boxPart('Xavier · pierced balcony screen spindle',stone,
    [(i-4.5)*.211,4.47,.385],[.088,.28,.27]);
  boxPart('Xavier · upper central window surround',stone,[0,7.33,.074],[1.27,1.58,.18]);
  boxPart('Xavier · upper central window glazing',glass,[0,7.34,.181],[1.08,1.35,.047]);
  boxPart('Xavier · upper central frame transom',plaster,[0,7.21,.212],[1.07,.045,.038]);
  for (const y of [8.18,8.33]) boxPart('Xavier · central cornice molding',plaster,[0,y,.21],[3.94,.11,.50]);
  for (let j=0;j<15;j++) {
    const u = (j-7)*.252;
    const crest = add('Xavier · cornice relief loop',new THREE.TorusGeometry(.076,.017,5,12),
      stone,[u,8.25,.469]);
    crest.scale.y = .73;
  }
  boxPart('Xavier · bronze entrance plaque',wood,[-1.13,1.27,.266],[.21,.30,.035]);
  // Four measured steps, each block reaching back to the wall and down into the ground
  for (const [front,top] of steps.fronts_and_tops_m) {
    const rise = top-steps.floor_elevation_m, bottom = -1.1;
    boxPart('Xavier · low red brick entrance step',paving,[0,(rise+bottom)/2,front/2],
      [steps.width_m,rise-bottom,front]).userData.walkSurface = true;
  }
  return portal;
}

export function buildXavierHall(feature, layout, terrain, base, foundation, extrudeFootprint) {
  const group = new THREE.Group();
  group.name = 'Xavier Hall and Arrupe House · windows, trim and roof steps';
  const local = (elevation) => elevation - terrain.referenceElevation - base;
  const floor = -foundation;
  const [outline, ...courts] = [feature.footprint_xz_m, ...(feature.inner_rings_xz_m ?? [])];
  const lowRoof = local(layout.low_roof_elevation_m);
  const sections = [extrudeFootprint(outline, courts, lowRoof - floor).translate(0, floor, 0)];
  const roofParts = [...layout.roof_parts, ...(layout.arrupe?.roof_parts ?? [])];
  for (const { rings_xz_m: [outer, ...holes], roof_elevation_m: elevation } of roofParts) {
    sections.push(extrudeFootprint(outer, holes, local(elevation) - lowRoof).translate(0, lowRoof, 0));
  }
  if (layout.arrupe) addArrupeRoofDetails(group, layout.arrupe.roof_parts, layout.arrupe.vents, local);
  const opening = new THREE.MeshStandardMaterial({ color: 0x4a555a, roughness: 0.62 });
  opening.userData.windowLight = 'evening';
  const residenceWindow = opening.clone();
  residenceWindow.userData.windowLight = 'residential';
  const trim = new THREE.MeshStandardMaterial({ color: 0xd6c8ad });
  const plaster = new THREE.MeshStandardMaterial({ color: 0xe7e1ce });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const place = (finish, x, y, z, w, h, d, angle) => {
    const mesh = new THREE.Mesh(box, finish);
    if (finish === opening || finish === residenceWindow) mesh.name = 'Xavier and Arrupe exterior window glazing';
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.y = angle;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const direction = Math.sign(outline.slice(1).reduce((sum, [x, z], i) => sum + outline[i][0] * z - x * outline[i][1], 0));
  const tierAt = (x, z) => roofParts.reduce((highest, part) => {
    if (part.roof_elevation_m <= highest) return highest;
    const [ring, ...holes] = part.rings_xz_m;
    return containsRing(x, z, ring) && !holes.some((hole) => containsRing(x, z, hole))
      ? part.roof_elevation_m : highest;
  }, layout.low_roof_elevation_m);
  for (let i = 1; i < outline.length; i++) {
    const [x, z] = outline[i - 1];
    const [u, v] = outline[i];
    const dx = u - x, dz = v - z;
    const length = Math.hypot(dx, dz);
    const rear=layout.rear_entry?.wall_xz_m;
    if (length < 3.8 || (rear && rear[0][0]===x && rear[0][1]===z && rear[1][0]===u && rear[1][1]===v)) continue;
    const nx = direction * dz / length, nz = -direction * dx / length;
    const yaw = -Math.atan2(dz, dx);
    const count = Math.max(1, Math.round(length / 3.3));
    for (let bay = 0; bay < count; bay++) {
      const t = (bay + 0.52) / count;
      const xx = x + dx * t, zz = z + dz * t;
      const roof = tierAt(xx - nx * 0.12, zz - nz * 0.12);
      const ground = terrain.heightAt(xx + nx * 0.45, zz + nz * 0.45) + terrain.referenceElevation;
      const reference = Math.max(layout.main_wall_base_elevation_m, ground + 0.28);
      const panel = (material, height, w, h, d, offset) => place(
        material, xx + nx * offset, local(height), zz + nz * offset, w, h, d, yaw);
      const observedXavierFront = layout.arrupe && xx > -329 && nx > .42 && nz > .42;
      const overlookingBluff = Math.abs(x+344.17)<.1 && Math.abs(z+257.96)<.1;
      const atPortal = layout.entry && Math.hypot(xx-layout.entry.center_xz_m[0],zz-layout.entry.center_xz_m[1]) < 2.58;
      const inArrupe = layout.arrupe?.roof_parts.some(({rings_xz_m:[ring,...holes]}) =>
        containsRing(xx-nx*.65,zz-nz*.65,ring) && !holes.some(hole => containsRing(xx-nx*.65,zz-nz*.65,hole)));
      if (!atPortal) for (let level = 0; level < 4; level++) {
        const y = reference + 1.53 + level * 2.86;
        if (y + 0.94 > roof - 0.32) break;
        panel(trim, y, 1.24, 1.88, 0.12, 0.045);
        if ((observedXavierFront || overlookingBluff) && level <= 2) {
          panel(trim, y - .98, 1.41, .088, .20, .096);
          if (observedXavierFront && level === 1) {
            panel(trim, y + .99, 1.44, .10, .16, .081);
            const pediment = new THREE.Mesh(new THREE.ConeGeometry(.71,.29,4),plaster);
            pediment.rotation.y = yaw+Math.PI/4;
            pediment.scale.z = .22;
            pediment.position.set(xx+nx*.091,local(y+1.118),zz+nz*.091);
            group.add(pediment);
          }
        }
        panel(inArrupe ? residenceWindow : opening, y, 1.08, 1.68, 0.05, 0.112);
        panel(plaster, y, 0.044, 1.68, 0.04, 0.15);
        for (const gap of [-.28,.28]) panel(plaster, y+gap, 1.08, .037, .04, .154);
      }
      if (count >= 4 && (nz < -.45 || observedXavierFront)) {
        panel(trim, reference+.115, length/count*1.015, .22, .135, .046);
        const px = xx - dx / count * 0.42, pz = zz - dz / count * 0.42;
        const crossesPortal = layout.entry && Math.hypot(px-layout.entry.center_xz_m[0],pz-layout.entry.center_xz_m[1]) < 2.1;
        if (!crossesPortal) place(plaster, px + nx * 0.08, local((reference + roof) / 2),
          pz + nz * 0.08, 0.29, roof - reference + 0.23, 0.28, yaw);
        panel(trim, roof - 0.26, length / count * 0.93, 0.14, 0.26, 0.061);
      }
    }
  }
  if (layout.rear_entry) group.add(buildXavierRearFacade(layout.rear_entry,local,tierAt));
  if (layout.entry) group.add(xavierEntrance(layout.entry,terrain,base,plaster,trim,opening));
  return { geometry: mergeBuildingSolids(sections), group,
    top: local(Math.max(...roofParts.map(({ roof_elevation_m }) => roof_elevation_m))), color: 0xeee6d0 };
}

function containsRing(x, z, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i];
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside;
  }
  return inside;
}

export function addXavierEntryPath(data, spec) {
  const walk = spec?.approach;
  if (!walk || data.route_endpoints.walk.some(({id}) => id === walk.endpoint.id)) return;
  const sidewalk = data.highways.find(({ id }) => id === walk.sidewalk_way);
  const index = sidewalk?.osm_node_ids.indexOf(walk.insert_before);
  if (!(index > 0)) return;
  const [node] = walk.nodes;
  sidewalk.osm_node_ids.splice(index,0,node);
  sidewalk.centerline_xz_m.splice(index,0,walk.points_xz_m[0]);
  data.highways.push({
    id: walk.id, name:'Xavier Hall exterior entrance', highway:'footway', surface:'paving_stones',
    pedestrian_candidate:true, vehicle_candidate:false, authored_pavement:true,width:String(walk.width_m),
    osm_node_ids:walk.nodes, centerline_xz_m:walk.points_xz_m,
  });
  data.route_endpoints.walk.push(walk.endpoint);
}

// Clipped beds: rows of low shrubs that fill each measured block, size_m across and along
export function clippedHedges(blocks, terrain, name, angle = 0) {
  const shrubs = [];
  for (const {xz_m:[x,z],size_m:[wide,long],height_m:height} of blocks) {
    const across = Math.max(2,Math.round(wide/.7)), along = Math.round(long/.6);
    for (let i=0;i<across;i++) for (let j=0;j<along;j++) {
      const a = ((i+.5)/across-.5)*wide, b = ((j+.5)/along-.5)*long;
      shrubs.push([x+a*Math.cos(angle)+b*Math.sin(angle),z-a*Math.sin(angle)+b*Math.cos(angle),wide/across,height*(.95+((i*3+j)%4)*.025)]);
    }
  }
  const beds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({color:0x5b7340,roughness:.95}),shrubs.length);
  beds.name = name;
  beds.castShadow = beds.receiveShadow = true;
  const pose = new THREE.Object3D();
  shrubs.forEach(([x,z,size,height],i) => {
    pose.position.set(x,terrain.heightAt(x,z)+height*.45,z);
    pose.scale.set(size*.62,height*.55,.40);
    pose.rotation.y = angle;
    pose.updateMatrix();
    beds.setMatrixAt(i,pose.matrix);
  });
  return beds;
}

export function buildXavierEntryGarden(terrain, spec) {
  const group = new THREE.Group();
  group.name = 'Xavier Hall · red brick walk and entry garden';
  const grass = groundMaterial('grass',0x7c925e);
  for (const ring of spec.lawn_xz_m ?? []) group.add(tintRing(ring,[],terrain,.098,grass,'Xavier · frontage lawn'));
  const brick = groundMaterial('pavers', 0x9d625f);
  const paving = tintRing(spec.apron_xz_m,[],terrain,PAVING_LIFT,brick,'Xavier · red brick entrance pavement');
  paving.userData.walkSurface = true;
  group.add(paving);
  for (const patch of spec.planting) {
    group.add(tintRing(patch,[],terrain,.113,groundMaterial('soil',0x62503f),'Xavier · mulched entrance border'));
  }
  const leaves = new THREE.MeshStandardMaterial({color:0x5d773f,roughness:.93});
  const trees = spec.palms.map(([x,z,height,radius]) => ({ xz_m:[x,z], ground_m:terrain.heightAt(x,z)+.06,
    form:'palm', height_m:height, radius_m:radius, bark_color:0x918371, trunk_scale:.84 }));
  addTrees(group,trees,leaves);
  const ginger = new THREE.MeshStandardMaterial({color:0x5e783d,roughness:.9,side:THREE.DoubleSide});
  const ovate = new THREE.SphereGeometry(1,7,5);
  for (const [i,[x,z,height]] of spec.large_leaf_plants.entries()) {
    for (let j=0;j<9;j++) {
      const az = j*2.399963+i;
      const reach = (j%3+1)*.16;
      const leaf = new THREE.Mesh(ovate,ginger);
      leaf.position.set(x+Math.sin(az)*reach,terrain.heightAt(x,z)+height*(.42+(j%5)*.12),z+Math.cos(az)*reach);
      leaf.rotation.set(.41 + (j%4)*.23,az,-.21);
      leaf.scale.set(.19,.47 + (j%3)*.1,.045);
      leaf.castShadow = true;
      group.add(leaf);
    }
  }
  const clipped = new THREE.MeshStandardMaterial({color:0x5b7340,roughness:.95});
  const crown = new THREE.IcosahedronGeometry(1,1);
  const angle = radians(spec.yaw_degrees);
  group.add(clippedHedges(spec.hedge_blocks ?? [],terrain,'Xavier · clipped shrub beds beside the walk',angle));
  const stone = new THREE.MeshStandardMaterial({color:0xb0a28d,roughness:.91});
  for (const {xz_m:[x,z],size_m:size,height_m:height} of spec.tubs ?? []) {
    const ground = terrain.heightAt(x,z)+.2, pot = height*.58;
    const tub = new THREE.Mesh(new THREE.BoxGeometry(size,pot,size),stone);
    tub.name = 'Xavier · square planted tub';
    tub.position.set(x,ground+pot/2,z);
    tub.rotation.y = angle;
    tub.castShadow = tub.receiveShadow = true;
    const plant = new THREE.Mesh(crown,clipped);
    plant.name = 'Xavier · plant in square tub';
    plant.position.set(x,ground+pot+.08,z);
    plant.scale.set(size*.46,height*.32,size*.46);
    group.add(tub,plant);
  }
  const timber = new THREE.MeshStandardMaterial({color:0x856f59,roughness:.90});
  const unit = new THREE.BoxGeometry();
  for (const [x,z,yaw] of spec.benches) {
    const seat = new THREE.Group();
    seat.name = 'Xavier · garden bench';
    seat.position.set(x,terrain.heightAt(x,z)+.04,z);
    seat.rotation.y = radians(yaw);
    group.add(seat);
    function plank(name,material,pos,size) {
      const mesh = new THREE.Mesh(unit,material);
      mesh.name = name;
      mesh.position.set(...pos);
      mesh.scale.set(...size);
      mesh.castShadow = mesh.receiveShadow = true;
      seat.add(mesh);
    }
    for (const t of [-.68,.68]) {
      plank('Xavier · bench leg',stone,[t,.21,0],[.10,.42,.39]);
      plank('Xavier · bench back support',timber,[t,.66,-.21],[.063,.57,.068]);
    }
    for (const z of [-.16,-.053,.053,.16]) plank('Xavier · timber seat slat',timber,[0,.443,z],[1.67,.042,.093]);
    for (const y of [.62,.76,.9]) plank('Xavier · timber back slat',timber,[0,y,-.21],[1.67,.105,.046]);
  }
  return group;
}
