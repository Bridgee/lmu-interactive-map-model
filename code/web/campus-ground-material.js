import * as THREE from './vendor/three/three.module.min.js';

// Repeat lengths are in metres. The relief is deliberately shallow so the
// material remains stable when approaching it from a low camera angle.
const finishes = {
  asphalt:     { color: 0x85817a, metres: 5.12, grain: 28, mottling: 11, relief: .0018 },
  concrete:    { color: 0xc6bca9, metres: 3.60, grain: 10, mottling: 8,  relief: .0008 },
  stone:       { color: 0xc6bca9, metres: 2.56, grain: 14, mottling: 10, relief: .0013 },
  pavers:      { color: 0xb39079, metres: 1.60, grain: 12, mottling: 8,  relief: .0035 },
  herringbone: { color: 0xa5a29a, metres: 1.60, grain: 13, mottling: 8,  relief: .0030 },
  gravel:      { color: 0xada08b, metres: 2.56, grain: 38, mottling: 13, relief: .0032 },
  soil:        { color: 0xa29072, metres: 3.84, grain: 26, mottling: 18, relief: .0022 },
  sand:        { color: 0xe7d6b5, metres: 2.56, grain: 16, mottling: 13, relief: .0007 },
  grass:       { color: 0x758b52, metres: 3.84, grain: 21, mottling: 19, relief: .0013 },
  terrain:     { color: 0xffffff, metres: 5.12, grain: 14, mottling: 13, relief: .0008 },
};

const taggedFinishes = new Map([
  ['asphalt', 'asphalt'], ['concrete', 'concrete'],
  ['paving_stones', 'pavers'], ['sett', 'pavers'], ['cobblestone', 'pavers'], ['brick', 'pavers'],
  ['gravel', 'gravel'], ['fine_gravel', 'gravel'], ['compacted', 'gravel'], ['pebblestone', 'gravel'],
  ['dirt', 'soil'], ['earth', 'soil'], ['ground', 'soil'], ['unpaved', 'soil'],
  ['grass', 'grass'], ['sand', 'sand'],
]);

export function mappedGroundKind(surface) {
  if (surface?.startsWith('concrete:')) return 'concrete';
  return taggedFinishes.get(surface);
}

export function groundKind(way, walking) {
  const mapped = mappedGroundKind(way.surface);
  if (mapped) return mapped;
  if (!walking || way.footway === 'crossing') return 'asphalt';
  if (way.surface === 'paved') return 'concrete';
  return way.highway === 'path' ? 'gravel' : 'concrete';
}

const textures = new Map();
const size = 256;
const smooth = (t) => t * t * (3 - 2 * t);

function grain(x, y, salt) {
  let value = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ salt;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function noise(u, v, cells, salt) {
  const x = Math.floor(u * cells);
  const y = Math.floor(v * cells);
  const a = smooth(u * cells - x);
  const b = smooth(v * cells - y);
  const i = (x + 1) % cells;
  const j = (y + 1) % cells;
  const mix = THREE.MathUtils.lerp;
  return mix(mix(grain(x, y, salt), grain(i, y, salt), a),
    mix(grain(x, j, salt), grain(i, j, salt), a), b);
}

function joints(kind, x, y) {
  if (kind === 'concrete') return { line: x % 128 === 0 || y % 128 === 0, block: 0 };
  if (kind === 'pavers') {
    const row = Math.floor(y / 16);
    const along = x + (row % 2) * 16;
    return { line: y % 16 < 2 || along % 32 < 2, block: grain(Math.floor(along / 32) % 8, row, 64) - .5 };
  }
  if (kind === 'herringbone') {
    const column = Math.floor(x / 16);
    const row = Math.floor(y / 16);
    const course = (column - row + 16) % 4;
    const horizontal = course < 2;
    const line = horizontal
      ? y % 16 < 2 || (course === 0 && x % 16 < 2)
      : x % 16 < 2 || (course === 3 && y % 16 < 2);
    const anchorX = course === 1 ? (column + 15) % 16 : column;
    const anchorY = course === 2 ? (row + 15) % 16 : row;
    return { line, block: grain(anchorX, anchorY, 88) - .5 };
  }
  return { line: false, block: 0 };
}

function canvasTexture(canvas, metres, colorSpace) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / metres);
  texture.anisotropy = 8;
  return texture;
}

function makeTextures(kind, { metres, grain: contrast, mottling }) {
  const create = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    return { canvas, context, pixels: context.createImageData(size, size) };
  };
  const albedo = create();
  const bump = create();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const coarse = noise(u, v, 5, 10) - .5;
      const patch = noise(u, v, 23, 20) - .5;
      const speckle = grain(x, y, 108) - .5;
      const { line, block } = joints(kind, x, y);
      const light = (line ? 188 : 232) + mottling * (coarse + .6 * patch)
        + contrast * speckle + 16 * block;
      const height = (line ? 87 : 142) + contrast * (.85 * speckle + .35 * patch);
      const offset = (y * size + x) * 4;
      albedo.pixels.data.set([light, light, light, 255], offset);
      bump.pixels.data.set([height, height, height, 255], offset);
    }
  }
  albedo.context.putImageData(albedo.pixels, 0, 0);
  bump.context.putImageData(bump.pixels, 0, 0);
  return {
    map: canvasTexture(albedo.canvas, metres, THREE.SRGBColorSpace),
    bumpMap: canvasTexture(bump.canvas, metres, THREE.NoColorSpace),
  };
}

export function groundMaterial(kind, color = finishes[kind].color) {
  const profile = finishes[kind];
  const finish = new THREE.MeshStandardMaterial({
    color, side: THREE.DoubleSide, roughness: .96, vertexColors: kind === 'terrain',
  });
  const colorHex = finish.color.getHexString();
  const texture = `procedural/ground/${kind}`;
  finish.userData.gisFinish = {
    id: `ground/${kind}/${colorHex}`, kind, color_srgb: `#${colorHex}`,
    textures: { albedo: `${texture}/albedo`, bump: `${texture}/bump` },
    repeat_metres: profile.metres, texture_pixels: size, uv_basis: 'local_xz_metres',
  };
  if (typeof document === 'undefined') return finish;
  if (!textures.has(kind)) textures.set(kind, makeTextures(kind, profile));
  Object.assign(finish, textures.get(kind), { bumpScale: profile.relief });
  return finish;
}

export function setGroundUV(geometry) {
  const position=geometry.attributes.position;
  const uv=new Float32Array(position.count*2);
  for (let i=0;i<position.count;i++) {
    uv[2*i]=position.getX(i);
    uv[2*i+1]=position.getZ(i);
  }
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}
