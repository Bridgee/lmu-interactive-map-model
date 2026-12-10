import * as THREE from './vendor/three/three.module.min.js';

export function addBerlinWallStop(data, entry) {
  if (!entry || data.route_endpoints.walk.some(({ id }) => id === entry.endpoint)) return;
  const { way_id: wayId, between_nodes: [left, right], fraction, node } = entry.walk_stop;
  const way = data.highways.find(({ id }) => id === wayId);
  const index = way?.osm_node_ids.indexOf(left) ?? -1;
  if (index < 0 || way.osm_node_ids[index + 1] !== right) return;
  const [a, b] = way.centerline_xz_m.slice(index, index + 2);
  const stop = a.map((value, axis) => THREE.MathUtils.lerp(value, b[axis], fraction));
  way.osm_node_ids.splice(index + 1, 0, node);
  way.centerline_xz_m.splice(index + 1, 0, stop);
  data.route_endpoints.walk.push({ id: entry.endpoint, label: 'Berlin Wall · Palm Walk', node });
}

function paintedConcrete() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 576;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a8a28b';
  ctx.fillRect(0, 0, 256, 576);

  // Simplified color patches read from the documented weathered north face.
  const shapes = [
    ['#403b3c', 'M9 104 Q70 61 158 79 L247 98 L249 494 L201 541 Q159 483 128 492 L2 516 Z'],
    ['#a1766a', 'M3 146 Q81 88 155 144 L184 182 Q107 153 66 168 L4 195 Z'],
    ['#bcb29a', 'M4 183 Q92 144 178 191 L241 235 L220 248 Q125 197 13 209 Z'],
    ['#706f68', 'M18 225 Q104 201 206 258 L243 293 Q215 314 238 355 L226 484 Q124 549 28 484 Z'],
    ['#8b9189', 'M10 253 Q88 228 143 268 Q177 259 218 279 L234 379 L214 480 Q154 501 108 565 L8 551 Z'],
    ['#7c7d64', 'M8 230 Q43 207 85 219 L128 240 L102 259 Q38 253 4 273 Z'],
    ['#9a9b87', 'M183 148 Q229 143 245 125 L222 178 L191 190 Q161 166 183 148 Z'],
    ['#a49b65', 'M216 199 Q234 205 250 189 L247 227 L219 233 Z'],
    ['#b9a976', 'M201 407 Q211 372 229 377 L245 439 Q231 456 221 463 Z'],
  ];
  for (const [color, d] of shapes) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(d));
  }
  const strokes = [
    ['#a9a996', 5, 'M1 148 Q80 91 146 119 M4 196 Q101 175 166 220 Q204 253 249 247'],
    ['#505d56', 8, 'M11 288 Q106 233 194 292 Q218 331 238 333 M4 486 Q56 448 114 474 Q175 508 244 451'],
    ['#4f5353', 5, 'M30 427 Q51 386 84 407 M71 531 Q110 506 168 514 L186 551'],
    ['#a09976', 6, 'M110 153 Q107 121 151 128 Q172 142 164 155 Q138 158 110 153 Z'],
  ];
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [color, line, d] of strokes) {
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.stroke(new Path2D(d));
  }
  ctx.font = 'italic 43px cursive';
  ctx.textBaseline = 'middle';
  for (const [i, line] of ['Kristin', 'I ♡ U', 'Chum!'].entries()) {
    const y = 329 + i * 42;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#aaa58a';
    ctx.strokeText(line, 33, y, 198);
    ctx.fillStyle = '#9e7266';
    ctx.fillText(line, 33, y, 198);
  }
  let seed = 31;
  const paint = ctx.getImageData(0, 0, 256, 576);
  for (let i = 0; i < paint.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const wear = (seed >>> 25) / 127;
    for (let c = 0; c < 3; c++) {
      const grey = [173, 166, 144][c];
      paint.data[i + c] = THREE.MathUtils.lerp(paint.data[i + c], grey, wear > .94 ? .49 : .08) + (wear - .5) * 20;
    }
  }
  ctx.putImageData(paint, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function buildBerlinWall(entry, terrain) {
  const root = new THREE.Group();
  root.name = entry.name;
  const [x, z] = entry.center_xz_m;
  root.position.set(x, terrain.heightAt(x, z), z);
  root.rotation.y = Math.PI - THREE.MathUtils.degToRad(entry.heading_degrees);
  const [width, height, depth] = entry.wall_size_m;
  const canopy = entry.canopy;
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb3ae97, roughness: .96 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x456760, metalness: .29, roughness: .57 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x426c65, metalness: .32, roughness: .56, side: THREE.DoubleSide });
  const plaque = new THREE.MeshStandardMaterial({ color: 0x414641, metalness: .4, roughness: .71 });

  function add(name, geometry, material, position, solid = false) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.placeId = entry.id;
    mesh.userData.walkBlocker = solid;
    root.add(mesh);
    return mesh;
  }
  const slab = add('Berlin Wall · original concrete fragment', new THREE.BoxGeometry(width, height, depth),
    concrete, [0, .13 + height / 2, 0], true);
  const mural = paintedConcrete();
  if (mural) add('Berlin Wall · weathered painted face', new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: mural, roughness: .94 }),
    [0, slab.position.y, depth / 2 + .006]);
  add('Berlin Wall · low concrete footing', new THREE.BoxGeometry(width + .23, .23, depth + .35),
    concrete, [0, .025, 0]);
  for (const side of [-1, 1]) {
    const post = side * (canopy.width_m / 2 - .23);
    for (const offset of [-.31, .31]) {
      add('Berlin Wall · green canopy post', new THREE.BoxGeometry(.045, canopy.eaves_m + .08, .045),
        steel, [post, canopy.eaves_m / 2 - .04, offset], true);
    }
    add('Berlin Wall · short cross brace', new THREE.BoxGeometry(.046, .048, .66),
      steel, [post, 1.74, 0]);
  }
  const w = canopy.width_m / 2, d = canopy.depth_m / 2;
  const a = [-w, 0, d], b = [w, 0, d], c = [w, 0, -d], e = [-w, 0, -d];
  const rise = canopy.rise_m;
  const p = [-w + .43, rise, 0], q = [w - .43, rise, 0];
  const cover = new THREE.BufferGeometry();
  cover.setAttribute('position', new THREE.Float32BufferAttribute(
    [a,b,q,a,q,p,b,c,q,c,e,p,c,p,q,e,a,p].flat(), 3));
  cover.computeVertexNormals();
  add('Berlin Wall · shallow hipped green canopy', cover, roof, [0, canopy.eaves_m, 0]);
  for (const side of [-1, 1]) {
    add('Berlin Wall · canopy drip edge', new THREE.BoxGeometry(canopy.width_m, .055, .052),
      steel, [0, canopy.eaves_m - .014, side * d]);
  }
  add('Berlin Wall · interpretation stand', new THREE.BoxGeometry(.46, .57, .05),
    steel, [.87, .68, .43], true);
  const plate = add('Berlin Wall · dark interpretation plaque', new THREE.BoxGeometry(.402, .51, .018),
    plaque, [.87, .68, .462]);
  plate.rotation.x = -.08;
  for (const side of [-1, 1]) {
    add('Berlin Wall · plaque legs', new THREE.BoxGeometry(.037, .50, .043),
      steel, [.87 + side * .19, .24, .44], true);
  }
  return root;
}
