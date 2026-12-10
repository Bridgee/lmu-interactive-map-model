import * as THREE from './vendor/three/three.module.min.js';
import { signLettering } from './campus-sign-lettering.js';

function perforationMap() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = ((x + (y >= 32 ? 8 : 0)) % 16) - 7.5;
      const dy = (y % 32) - 15.5;
      const green = THREE.MathUtils.smoothstep(Math.hypot(dx, dy / 2), 4.92, 5.40) * 255;
      data.set([green, green, green, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 6;
  texture.needsUpdate = true;
  return texture;
}

function reflectionMap() {
  if (typeof document === 'undefined') return null;
  const faces = Array.from({ length: 6 }, (_, i) => {
    const face = document.createElement('canvas');
    face.width = face.height = 32;
    const ctx = face.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 32);
    if (i === 2) {
      grad.addColorStop(0, '#9ac7ee');
      grad.addColorStop(1, '#bbd7ee');
    } else if (i === 3) {
      grad.addColorStop(0, '#bfb8a9');
      grad.addColorStop(1, '#a4aca4');
    } else {
      grad.addColorStop(0, '#a8cce9');
      grad.addColorStop(.53, '#e8ebed');
      grad.addColorStop(.67, '#b8b8b0');
      grad.addColorStop(1, '#9d9e93');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    return face;
  });
  const texture = new THREE.CubeTexture(faces);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function buildFitzpatrickScreen(x, north, south, roof, layout) {
  const group = new THREE.Group();
  group.name = 'Fitzpatrick · pleated perforated aluminum';
  const { pitch_m: pitch, fold_depth_m: depth, break_z_m: opening, lower_fraction: lower,
    upper_fraction: upper, extension_m: extension } = layout;
  const reflection = reflectionMap();
  const perforation = perforationMap();
  const perforated = new THREE.MeshStandardMaterial({
    color: 0xcbd6de, metalness: .54, roughness: .35,
    envMap: reflection, envMapIntensity: .91,
    side: THREE.DoubleSide, alphaMap: perforation, alphaTest: .30,
    opacity: .93, transparent: true, depthWrite: false, forceSinglePass: true,
  });
  const fold = new THREE.MeshStandardMaterial({
    color: 0xe9eef0, metalness: .57, roughness: .28,
    envMap: reflection, envMapIntensity: .92, side: THREE.DoubleSide,
  });
  const frame = new THREE.MeshStandardMaterial({
    color: 0xb7c5ca, metalness: .45, roughness: .36, envMap: reflection, envMapIntensity: .76,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x666e71, metalness: .28, roughness: .50, envMap: reflection, envMapIntensity: .49,
  });
  const positions = [[], []];
  const uvs = [[], []];
  const indices = [[], []];
  const top = roof + extension;
  function panel(z0, z1, y0) {
    // The narrow hems at the fold are solid; both sloping faces are punched sheet.
    const profile = [[0, 0], [.449, depth], [.551, depth], [1, 0]];
    for (let i = 1; i < profile.length; i++) {
      const [a, aRise] = profile[i - 1], [b, bRise] = profile[i];
      const za = THREE.MathUtils.lerp(z0, z1, a), zb = THREE.MathUtils.lerp(z0, z1, b);
      const finish = i === 2 ? 1 : 0;
      const start = positions[finish].length / 3;
      positions[finish].push(x + aRise,y0,za, x + bRise,y0,zb, x + aRise,top,za, x + bRise,top,zb);
      indices[finish].push(start,start + 2,start + 1,start + 1,start + 2,start + 3);
      const width = Math.hypot(zb - za, bRise - aRise);
      uvs[finish].push(0,y0/.104, width/.104,y0/.104, 0,top/.104, width/.104,top/.104);
    }
  }
  function hem(name, finish, y, z0, z1, depthX, height) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(depthX, height, z1 - z0), finish);
    mesh.name = name;
    mesh.position.set(x - .037, y, (z0 + z1) / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const [from, to, bottom] of [[north + .08, opening, roof * lower], [opening, south - .07, roof * upper]]) {
    const count = Math.ceil((to - from) / pitch);
    for (let n = 0; n < count; n++) {
      panel(THREE.MathUtils.lerp(from, to, n / count), THREE.MathUtils.lerp(from, to, (n + 1) / count), bottom);
    }
    hem('Fitzpatrick · screen lower receiver', dark, bottom + .028, from, to, .16, .083);
    hem('Fitzpatrick · narrow upper horizontal carrier', frame, roof * .842, from, to, .14, .056);
  }
  [perforated, fold].forEach((finish, i) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions[i], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs[i], 2));
    geometry.setIndex(indices[i]);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = i === 0 ? 'Fitzpatrick · perforated fold faces' : 'Fitzpatrick · bright solid vertical hems';
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  if (typeof document !== 'undefined') {
    const title = 'LMU School of Film and Television';
    const returnFace = signLettering(title, 17.0, .76, { color: '#7e969f' });
    returnFace.name = 'Fitzpatrick · shadow side of east lettering';
    returnFace.position.set(x+depth+.04,roof-.595,north+10.2);
    returnFace.rotation.y = Math.PI/2;
    returnFace.renderOrder = 1;
    const sign = signLettering(title, 17.0, .76, { color: '#f5f8f9' });
    sign.name = 'Fitzpatrick · east elevation school lettering';
    sign.position.set(x+depth+.115,roof-.557,north+10.19);
    sign.rotation.y = Math.PI/2;
    sign.renderOrder = 2;
    group.add(returnFace,sign);
  }
  return group;
}
