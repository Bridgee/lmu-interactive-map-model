import { indexParkingPaint, stallBands } from './campus-parking-stalls.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { buildAthleticCourt } from './campus-athletic-court.js?v=b8a';
import { buildBurnsPool } from './campus-pool.js?v=b8a';
import { buildStadiumPlaza } from './campus-stadium-plaza.js?v=b8a';
import { tintRing } from './campus-fields.js?v=b8a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildTennisCenter } from './campus-tennis.js?v=b8a';
import { signLettering } from './campus-sign-lettering.js';
import { buildGerstenServiceFrontage } from './gersten-service-frontage.js?v=b8a';

const material = (color, roughness = 0.88) => new THREE.MeshStandardMaterial({
  color, roughness, side: THREE.DoubleSide,
});
const concrete = material(0xd9d5c9);
const fascia = material(0xe3ddd1);
const glazing = material(0x6a808b, 0.47);
glazing.userData.windowLight = true;
const paleRoof = material(0xd8cdb6);
const redRoof = material(0x85494b);
const solar = material(0x364858, 0.49);
const box = new THREE.BoxGeometry(1, 1, 1);

function addBox(parent, name, surface, span, y, height) {
  const [x0, z0, x1, z1] = span;
  const mesh = new THREE.Mesh(box, surface);
  mesh.name = name;
  mesh.scale.set(x1 - x0, height, z1 - z0);
  mesh.position.set((x0 + x1) / 2, y + height / 2, (z0 + z1) / 2);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function roofY(z, start, end, crest, rise) {
  const cross = (2 * (z - start) / (end - start)) - 1;
  return crest - rise * cross ** 2;
}

// crestAt: where across the roof its highest line runs, .5 in the middle. falls: how far each side drops. wallsTo: the wall under the high side of an overhanging roof
function vault(group, { bounds: [x0, z0, x1, z1], peak, rise, axis, finish, name, wallsFrom, crestAt = .5, falls = [rise, rise], wallsTo }) {
  const acrossX = axis === 'z';
  const [low, high] = acrossX ? [x0, x1] : [z0, z1];
  const [first, last] = acrossX ? [z0, z1] : [x0, x1];
  const positions = [];
  const trim = [];
  const tri = (target, a, b, c, d) => target.push(...a, ...b, ...c, ...c, ...b, ...d);
  const point = (along, across, y) => acrossX ? [across, y, along] : [along, y, across];
  const thick = 0.18, wallEnd = wallsTo ?? high;
  const roofAt = (v) => {
    const t = (v - low) / (high - low);
    return peak - (t < crestAt ? falls[0] * ((crestAt - t) / crestAt) ** 2 : falls[1] * ((t - crestAt) / (1 - crestAt)) ** 2);
  };
  for (let index = 0; index < 12; index++) {
    const a = THREE.MathUtils.lerp(low, high, index / 12);
    const b = THREE.MathUtils.lerp(low, high, (index + 1) / 12);
    const ca = roofAt(a);
    const cb = roofAt(b);
    tri(positions, point(first, a, ca), point(last, a, ca), point(first, b, cb), point(last, b, cb));
    for (const end of [first, last]) {
      const lowerA = wallsFrom === undefined || b > wallEnd + .01 ? ca - thick : wallsFrom;
      const lowerB = wallsFrom === undefined || b > wallEnd + .01 ? cb - thick : wallsFrom;
      tri(trim, point(end, a, ca), point(end, b, cb), point(end, a, lowerA), point(end, b, lowerB));
    }
  }
  for (const edge of wallEnd === high ? [low, high] : [low, wallEnd, high]) {
    const eave = roofAt(edge), bottom = edge > wallEnd ? eave - thick : wallsFrom ?? eave - thick;
    tri(trim, point(first, edge, eave), point(last, edge, eave),
      point(first, edge, bottom), point(last, edge, bottom));
  }
  const roof = paintMesh(positions, finish, name);
  const roofTrim = paintMesh(trim, fascia, `${name} · fascia`);
  roof.castShadow = roofTrim.castShadow = true;
  group.add(roof, roofTrim);
}

function gerstenWestEntry(group, spec) {
  const [x, z] = spec.portal_xz_m;
  const { clear_width_m: width, projection_m: projection, height_m: height, floor_model_offset_m: floor } = spec;
  const blue = material(0x49708e, .52);
  const reveal = material(0x344e62, .61);
  const metal = material(0x839298, .46);
  const clear = material(0x53717d, .46);
  clear.userData.windowLight = true;
  const [near, far] = [z - width / 2, z + width / 2];
  const position = x - projection;
  const front = [0, 1.32, 2.64, width];
  addBox(group, 'Gersten West · blue portal header', blue,
    [position, near - .30, x + .20, far + .30], floor + height, .42);
  for (const edge of [near, far]) addBox(group, 'Gersten West · blue portal jamb',blue,
    [position, edge - .21, x + .24, edge + .21], floor, height + .13);
  addBox(group, 'Gersten West · glazed recess', clear, [x - .21, near, x - .14, far], floor + .13, height - .30);
  addBox(group, 'Gersten West · dark transom', reveal, [x - .28, near, x - .19, far], floor + height - .89, .11);
  for (const offset of front) {
    const az = near + offset;
    addBox(group, 'Gersten West · door mullion', reveal, [x - .285, az - .031, x - .19, az + .031], floor + .13, height - .26);
  }

  const deckX = position - .89;
  addBox(group, 'Gersten West · raised threshold platform', concrete,
    [deckX - 1.20, near - .60, x + .20, far + .56], floor - .23, .23);
  const rampStart = far + .56;
  const rampEnd = spec.approach_end_z_m;
  const ground = .11;
  const dy = floor - ground;
  const span = rampEnd - rampStart;
  const rampMid = (rampEnd + rampStart) / 2;
  const ramp = (name, surface, offsetX, offsetY, thickness, width, overshoot = 0) => {
    const part = new THREE.Mesh(box, surface);
    part.name = name;
    part.scale.set(width, thickness, Math.hypot(span, dy) + overshoot);
    part.position.set(deckX + offsetX, (floor + ground) / 2 + offsetY, rampMid);
    part.rotation.x = Math.atan2(dy, span);
    part.castShadow = part.receiveShadow = true;
    group.add(part);
  };
  ramp('Gersten West · graded concrete ramp', concrete, 0, -.105, .21, 2.35);
  for (const side of [-1, 1]) {
    const dx = side * 1.18;
    for (const [y, thickness] of [[.24,.055],[.56,.035],[1.02,.057]]) {
      ramp('Gersten West · sloped metal handrail', metal, dx, y, thickness, .056, .04);
    }
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const az = THREE.MathUtils.lerp(rampStart, rampEnd, t);
      const ax = deckX + dx;
      addBox(group, 'Gersten West · rail post', metal, [ax - .032, az - .032, ax + .032, az + .032],
        THREE.MathUtils.lerp(floor, ground, t), 1.03);
    }
  }
  addBox(group, 'Gersten West · ramp landing', concrete,
    [deckX - 1.18, rampEnd, deckX + 1.18, rampEnd + 1.38], .02, .095);
  addBox(group, 'Gersten West · sign wall', concrete,
    [deckX - 1.21, near - 3.98, deckX - .92, near + .45], -.08, .93);
  if (typeof document !== 'undefined') {
    const lettering = signLettering(['LMU ATHLETICS', 'ACADEMIC SUCCESS CENTER'], 4.25, .53,
      {color:'#274c70'});
    lettering.name = 'Gersten West · Academic Success Center lettering';
    lettering.position.set(deckX - 1.227, .55, near - 1.765);
    lettering.rotation.y = -Math.PI / 2;
    group.add(lettering);
  }
}

function gerstenSouthClerestory(group, shell, eave) {
  const left = -146.75, right = -74.49;
  const front = (x) => THREE.MathUtils.lerp(228.54,229.96,(x-left)/(right-left))+.025;
  const glass = material(0x69797a,.47);
  const backing = material(0xcfcfc4);
  const metals = material(0x9fada9,.68);
  const roofEdge = material(0x875e5e,.64);
  const solid = [], windows = [], sash = [];
  const quads = (points, a,b,c,d) => points.push(...a,...b,...c,...c,...b,...d);
  const at = (x,y,offset=0) => [x,y,front(x)+offset];
  const bays = 10, spacing=(right-left)/bays;
  for (let bay=0;bay<bays;bay++) {
    const a=left+bay*spacing, b=a+spacing, m=(a+b)/2;
    const glassBase=eave-2.56;
    const highCut=eave-1.38;
    const head=eave-.25;
    quads(solid,at(a,shell-.20),at(m,shell-.20),at(a,highCut),at(m,glassBase));
    quads(solid,at(m,shell-.20),at(b,shell-.20),at(m,glassBase),at(b,highCut));
    quads(windows,at(a,highCut,.012),at(m,glassBase,.012),at(a,head,.012),at(m,head,.012));
    quads(windows,at(m,glassBase,.012),at(b,highCut,.012),at(m,head,.012),at(b,head,.012));
    quads(sash,at(a,highCut,.046),at(a+.11,highCut,.046),at(a,head,.046),at(a+.11,head,.046));
    quads(sash,at(m-.041,glassBase,.045),at(m+.041,glassBase,.045),at(m-.041,head,.045),at(m+.041,head,.045));
    addBox(group,'Gersten south · projecting concrete bay edge',concrete,
      [a-.13,front(a)-.18,a+.13,front(a)+.13],shell-.28,eave-shell+.28);
  }
  quads(solid,at(left,eave-.29),at(right,eave-.29),at(left,eave+.06),at(right,eave+.06));
  quads(solid,[left,eave+.06,227.40],[right,eave+.06,227.40],at(left,eave+.06),at(right,eave+.06));
  quads(solid,[left,shell-.24,227.40],at(left,shell-.24),[left,eave+.06,227.40],at(left,eave+.06));
  quads(solid,at(right,shell-.24),[right,shell-.24,227.40],at(right,eave+.06),[right,eave+.06,227.40]);
  const edge=[];
  quads(edge,at(left,eave+.04,.019),at(right,eave+.04,.019),at(left,eave+.145,.019),at(right,eave+.145,.019));
  group.add(paintMesh(solid,backing,'Gersten south · folded concrete clerestory panels'),
    paintMesh(windows,glass,'Gersten south · sawtooth clerestory glazing'),
    paintMesh(sash,metals,'Gersten south · clerestory mullions'),
    paintMesh(edge,roofEdge,'Gersten south · restrained red roof coping'));
}

function gerstenParts(group, spec, height) {
  const [x0, z0, x1, z1] = spec.arena_bounds_xz_m;
  const crest = spec.crest_m ?? height;
  const rise = spec.rise_m ?? 0.68;
  const shell = spec.shell_height_m;
  addBox(group, 'Taller arena bowl', concrete, [x0, z0, x1, z1], shell - 0.1, crest - rise - shell + 0.1);
  vault(group, { bounds: [x0, z0, x1, z1], peak: crest, rise, axis: 'x', finish: fascia, name: 'Gersten main curved roof' });

  const banks = new THREE.InstancedMesh(box, solar, 4 * 2 * 7 * 7);
  banks.name = 'Gersten · eight solar banks from aerial imagery';
  banks.castShadow = banks.receiveShadow = true;
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  const bankGap = 1.42;
  const rowAisle = 2.1;
  const fieldWidth = (x1 - x0 - 10 - 3 * bankGap) / 4;
  const fieldDepth = (z1 - z0 - 7 - rowAisle) / 2;
  let index = 0;
  for (let bankX = 0; bankX < 4; bankX++) {
    for (let bankZ = 0; bankZ < 2; bankZ++) {
      for (let column = 0; column < 7; column++) {
        for (let row = 0; row < 7; row++, index++) {
          const x = x0 + 5 + bankX * (fieldWidth + bankGap) + (column + 0.5) * fieldWidth / 7;
          const z = z0 + 3.5 + bankZ * (fieldDepth + rowAisle) + (row + 0.5) * fieldDepth / 7;
          pose.position.set(x, roofY(z, z0, z1, crest, rise) + 0.17, z);
          pose.rotation.x = Math.atan(8 * rise * (z - (z0 + z1) / 2) / (z1 - z0) ** 2);
          pose.scale.set(fieldWidth / 7 + 0.01, 0.10, fieldDepth / 7 + 0.01);
          pose.updateMatrix();
          banks.setMatrixAt(index, pose.matrix);
          banks.setColorAt(index, tint.setHex(bankX === 3 && bankZ === 1 ? 0x9baebc : 0x738394).multiplyScalar((column + row) % 2 ? 1.12 : 1));   // told apart by shade: thin gaps break up on a coarse screen
        }
      }
    }
  }
  group.add(banks);

  for (const [facing, stop, left, right, count] of [
    ['west', x0 - 0.21, z0, z1, 5],
    ['east', x1 + 0.21, z0, z1, 5],
    ['south', z1 + 0.12, x0, x1, 9],
  ]) {
    const northSouth = facing === 'south';
    if (northSouth && spec.service_frontage) continue;
    const bay = (right - left) / count;
    const point = (along, y) => northSouth ? [along, y, stop] : [stop, y, along];
    for (let i = 0; i <= count; i++) {
      const a = left + i * bay;
      const span = northSouth ? [a - 0.23, stop - 0.4, a + 0.23, stop + 0.06]
        : [stop - 0.14, a - 0.24, stop + 0.30, a + 0.24];
      addBox(group, 'Gersten concrete pilaster', concrete, span, shell - 0.30, crest - shell + 0.12);
    }
    const positions = [];
    for (let i = 0; i < count; i++) {
      const a = left + bay * i + 0.47;
      const b = a + bay - 0.94;
      const high = crest - 1.41;
      const drop = i % 3 === 0 ? 2.8 : i % 3 === 1 ? 1.65 : 0.95;
      positions.push(...point(a, high), ...point(b, high), ...point(a, high - 0.82),
        ...point(a, high - 0.82), ...point(b, high), ...point(b, high - drop));
    }
    group.add(paintMesh(positions, glazing, `Gersten ${facing} clerestory glazing`));
  }
  for (const x of [x0 - 0.33, x1 + 0.33]) {
    for (const z of [z0 + 0.35, z1 - 0.35]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.81, 0.9, crest - 0.15, 18), concrete);
      pier.name = 'Gersten rounded concrete pier';
      pier.position.set(x, (crest - 0.15) / 2, z);
      pier.castShadow = pier.receiveShadow = true;
      group.add(pier);
    }
  }

  if (spec.west_entry) gerstenWestEntry(group, spec.west_entry);
  if (spec.service_frontage) {
    gerstenSouthClerestory(group,shell,crest-rise);
    return;
  }

  for (let i = 0; i < 8; i++) {
    const x = x0 + 4 + i * (x1 - x0 - 8) / 7;
    addBox(group, 'South base sunshade', fascia, [x - 2.0, z1, x + 2.0, z1 + 2.2], 4.2, 0.28);
    addBox(group, 'South glazing bay', glazing, [x - 1.44, z1 + 0.05, x + 1.44, z1 + 0.19], 1.0, 3.20);
  }
}

function burnsWestGlazing(group, spec) {
  const glass = material(0x5f818b, .42);
  glass.userData.windowLight = true;
  const shade = material(0x4e696f, .46);
  const frame = material(0xaaaead, .62);
  const graphic = material(0x913447, .98);
  const facade = (a, b, callback) => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    const face = new THREE.Group();
    face.position.set(a[0] - dz / length * .12, 0, a[1] + dx / length * .12);
    face.rotation.y = -Math.atan2(dz, dx);
    group.add(face);
    callback(face,length);
  };
  const [midX, midZ] = [-157.704,127.315];
  const [endX, endZ] = [-161.844,134.203];
  const spans = [[spec.glass_a_xz_m,[midX,midZ]],[[midX,midZ],[endX,endZ]],[[endX,endZ],spec.glass_b_xz_m]];
  for (const [a,b] of spans) facade(a,b,(face,length)=>{
    const bays = Math.max(3,Math.round(length/.96));
    addBox(face, 'Burns west · inset blue-grey glazing field', shade, [.28,-.018,length-.28,.10], .48, spec.height_m-.96);
    for (let col=0;col<bays;col++) {
      const m = (length-.64)/bays;
      const x = .32 + col * m;
      addBox(face, 'Burns west · divided glazing bay', glass, [x+.04,.084,x+m-.055,.112], .58, spec.height_m-1.18);
    }
    for (const y of [2.71,4.72,6.54]) addBox(face, 'Burns west · light transom', frame,
      [.31,.103,length-.31,.134],y,.067);
    for (const y of [.49,spec.height_m-.58]) addBox(face, 'Burns west · curtainwall edge', frame,
      [.27,.075,length-.27,.162],y,.113);
  });
  facade(spec.panel_a_xz_m,spec.panel_b_xz_m,(face,length)=>{
    addBox(face, 'Burns west · crimson campus panel', graphic, [.46,.06,length-.46,.135], .78, 7.35);
    if (typeof document === 'undefined') return;
    const letters = signLettering(['LMU','GO','LIONS!'], length - 1.10, 5.05, {color:'#f6ecdc'});
    letters.name = 'Burns west · Go Lions lettering from 2025 imagery';
    letters.position.set(length/2,4.59,.145);
    face.add(letters);
  });
}

function burnsAquaticWall(group, spec) {
  const panel = material(0xd7d6d1);
  const dark = material(0x2d343b, .68);
  const rim = material(0xb2bab8, .54);
  const silver = material(0xc9cecc, .61);
  const champBlue = material(0x345f8f);
  const champRed = material(0x9c465b);
  const blueGlass = material(0x466777, .48);
  blueGlass.userData.windowLight = true;
  const faceX = (z) => spec.face_x_m - .0071 * (z - spec.reference_z_m);
  const face = (name, finish, z, width, y, height, outset = .0, thickness = .09) => {
    const x = faceX(z) + outset;
    return addBox(group, name, finish, [x, z - width / 2, x + thickness, z + width / 2], y, height);
  };
  for (const [z, leaves] of spec.doors) {
    const width = leaves === 2 ? 1.82 : 1.0;
    face('Burns aquatic wall · dark door recess', dark, z, width + .21, .021, 2.53, .018, .18);
    face('Burns aquatic wall · blue-gray external door', blueGlass, z, width, .17, 2.24, .233, .057);
    face('Burns aquatic wall · aluminum door head', silver, z, width + .13, 2.39, .083, .276, .052);
    for (const f of [-.49, .49]) {
      face('Burns aquatic wall · door jamb', rim, z + f * width, .054, .14, 2.305, .281, .057);
    }
    if (leaves === 2) face('Burns aquatic wall · center mullion', rim, z, .051, .14, 2.27, .286, .052);
    for (const pull of (leaves === 2 ? [-.19, .19] : [-.28])) {
      face('Burns aquatic wall · external door pull', silver, z + pull, .048, 1.02, .24, .336, .050);
    }
    face('Burns aquatic wall · shallow threshold', panel, z, width + .32, -.031, .13, .032, .56);
  }
  const { center_z_m: z, width_m: width, bottom_m: bottom, height_m: height } = spec.scoreboard;
  const pierTop = bottom + height + .86;
  face('Burns pool wall · raised scoreboard pier', panel, z, width + 1.22, 5.70, pierTop - 5.70, -.53, .67);
  face('Burns Aquatics Center · scoreboard housing', dark, z, width + .20, bottom - .10, height + .20, .13, .32);
  face('Burns Aquatics Center · inactive display panel', material(0x121b22, .55),
    z, width, bottom, height, .461, .064);
  face('Burns Aquatics Center · lower timer housing', silver, z, 1.57, bottom - .57, .41, .32, .13);
  face('Burns Aquatics Center · inset timer window', dark, z, 1.44, bottom - .52, .31, .451, .020);
  const idleRed = material(0x6b313b);
  for (let i = 0; i < 4; i++) {
    face('Burns Aquatics Center · idle red timer segment', idleRed,
      z + (i - 1.5) * .26, .13, bottom - .369, .028, .472, .007);
  }
  const lamps = [];
  for (const [center, y] of spec.wall_lamps) {
    const housing = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8), rim);
    housing.name = 'Burns aquatic wall · small semicircular exterior light';
    housing.scale.set(.62, .70, 1);
    housing.position.set(faceX(center) + .08, y, center);
    group.add(housing);
    lamps.push([center, y]);
  }
  const lens = new THREE.MeshStandardMaterial({ color: 0xe9e8e1, emissive: 0xf6e7bf, emissiveIntensity: 0 });
  lens.userData.nightGlow = 'evening';
  for (const [center,y] of lamps) face('Burns aquatic wall · evening light lens',
    lens, center, .17, y - .045, .085, .151, .018);
  for (const [i, [center, red]] of spec.championship_banners.entries()) {
    face('Burns aquatic wall · championship pennant', red ? champRed : champBlue, center, .66, 3.08, 1.10, .12, .047);
    if (typeof document === 'undefined') continue;
    const lettering = signLettering(['LMU', 'AQUATICS'], .48, .41, { color: '#f3eee5' });
    lettering.name = 'Burns aquatic wall · championship pennant lettering';
    lettering.position.set(faceX(center) + .183, 3.68 + (i % 2) * .012, center);
    lettering.rotation.y = Math.PI / 2;
    group.add(lettering);
  }
  if (typeof document !== 'undefined') {
    const lettering = signLettering('BURNS AQUATICS CENTER', 3.82, .29, { color: '#e5e3dc' });
    lettering.name = 'Burns pool wall · BURNS AQUATICS CENTER';
    lettering.position.set(faceX(z) + .235, bottom - .76, z);
    lettering.rotation.y = Math.PI / 2;
    group.add(lettering);
    const monogram = signLettering('LMU', 1.45, .50, { color: '#752b46', serif: true });
    monogram.name = 'Burns pool wall · LMU monogram above the scoreboard';
    monogram.position.set(faceX(z) + .51, bottom + height + .44, z);
    monogram.rotation.y = Math.PI / 2;
    group.add(monogram);
  }
}

function burnsParts(group, spec) {
  const shell = spec.shell_height_m;
  for (const band of spec.roof_bands) {
    vault(group, { bounds: band.bounds_xz_m, peak: band.crest_m, rise: band.rise_m, axis: 'z',
      finish: band.finish === 'red' ? redRoof : paleRoof, wallsFrom: shell - 0.05, name: band.label,
      crestAt: band.crest_at, falls: band.falls_m, wallsTo: band.wall_x_m });
  }
  // Flat roofs between and beside the vaults, each to its height in the lidar
  for (const { label, ring_xz_m: ring, top_m: top } of spec.flat_roofs ?? []) {
    const block = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))),
      { depth: top - shell + .1, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, shell - .1, 0), [paleRoof, concrete]);
    block.name = label;
    block.castShadow = block.receiveShadow = true;
    group.add(block);
  }
  if (spec.west_entry) burnsWestGlazing(group, spec.west_entry);
  const poolFacing = spec.roof_bands.at(-1);
  const [, front, eaves, back] = poolFacing.bounds_xz_m, east = poolFacing.wall_x_m ?? eaves;
  const translucence = material(0xc7cfd0, 0.51);
  for (let panel = 0; panel < 5; panel++) {
    const dz = (back - front - 3.0) / 5;
    const z = front + 1.5 + dz * panel;
    addBox(group, 'Burns pool-side translucent wall bay', translucence,
      [east + 0.036, z + 0.26, east + 0.15, z + dz - 0.26], 7.35, 4.7);
  }
  const side = spec.pool_return;
  if (side) {
    const x = side.wall_x_m;
    const [low, high] = side.z_limits_m;
    const joint = material(0xc7c6bb);
    const glass = material(0x5f7b88, .43);
    glass.userData.windowLight = true;
    for (let i = 0; i < 10; i++) {
      const z = THREE.MathUtils.lerp(low + .58, high - .26, i / 9);
      addBox(group, 'Burns pool return · precast joint', joint, [x + .285, z - .022, x + .333, z + .022], .34, side.panel_height_m);
    }
    for (const [z, y] of [[107.9,3.92],[112.2,3.90],[117.1,4.22],[127.9,4.48],[132.8,4.20],[142.0,3.84]]) {
      addBox(group, 'Burns pool return · staggered punched window', glass, [x + .285, z - .625, x + .355, z + .625], y, 1.21);
      addBox(group, 'Burns pool return · projecting sill', fascia, [x + .280, z - .678, x + .455, z + .678], y - .05, .075);
    }
  }
  if (spec.aquatic_wall) burnsAquaticWall(group, spec.aquatic_wall);
  const canopy = spec.south_canopy;
  if (!canopy) return;
  for (const panel of canopy.panels_xz_m) {
    const [bounds, finish] = panel;
    vault(group, { bounds, peak: canopy.crest_m, rise: canopy.rise_m, axis: 'x',
      finish: finish === 'red' ? redRoof : paleRoof, name: 'Burns covered plaza roof' });
  }
  const [x0, z0, x1, z1] = canopy.support_bounds_xz_m;
  for (let i = 0; i < 6; i++) {
    const x = THREE.MathUtils.lerp(x0, x1, i / 5);
    for (const z of [z0, z1]) {
      addBox(group, 'Open plaza canopy column', fascia, [x - 0.34, z - 0.34, x + 0.34, z + 0.34],
        -0.10, canopy.crest_m - canopy.rise_m + 0.07);
    }
  }
}

function lionsParts(group, spec) {
  const west = spec.weight_room_bounds_xz_m;
  const east = spec.classroom_bounds_xz_m;
  addBox(group, 'Lions Athletic Center · taller east wing', concrete, east, spec.shell_height_m - 0.1, spec.east_wing_height_m - spec.shell_height_m + 0.1);
  addBox(group, 'Lions Athletic Center · east roof coping', fascia, east, spec.east_wing_height_m, 0.19);
  addBox(group, 'Lions Athletic Center · roof equipment screen', fascia, spec.screen_bounds_xz_m,
    spec.east_wing_height_m, spec.screen_height_m - spec.east_wing_height_m);
  for (const z of [west[1] - 0.07, west[3] + 0.03]) {
    for (const x of spec.weight_room_windows_x_m) {
      addBox(group, 'Weight room window bay', glazing, [x - 1.47, z - 0.07, x + 1.47, z + 0.07],
        0.98, 2.02);
      for (const mullion of [-0.91, 0, 0.91]) {
        addBox(group, 'Weight room vertical mullion', fascia, [x + mullion - 0.039, z - 0.09,
          x + mullion + 0.039, z + 0.09], 0.96, 2.06);
      }
    }
  }
  // The wing reaches the outline of the building on its south side
  const southFace = (x) => THREE.MathUtils.lerp(267.154, 268.031, (x + 150.044) / 27.947);
  if (spec.east_annex) addBox(group, 'Lions Athletic Center · east annex', concrete, spec.east_annex.bounds_xz_m, spec.shell_height_m - .1, spec.east_annex.top_m - spec.shell_height_m + .1);
  for (const x of spec.classroom_windows_x_m) {
    addBox(group, 'Sullivan-facing classroom glazing', glazing, [x - 0.73, southFace(x) - 0.07,
      x + 0.73, southFace(x) + 0.10], 4.35, 1.55);
  }
  const sash = material(0x585955, .54);
  const trim = material(0x744c41, .83);
  for (const x of spec.north_doors_x_m) {
    const wall = THREE.MathUtils.lerp(250.682, 251.293, (x + 150.109) / 31.534);
    const threshold = .19;
    const head = 2.81;
    const trimLeft = x - 3.15, trimRight = x + 3.15;
    addBox(group, 'Lions Athletic Center · recessed door glazing', glazing,
      [x - 1.28, wall - .14, x + 1.28, wall + .08], threshold, head - threshold);
    for (const offset of [-1.28, -.66, 0, .66, 1.28]) {
      addBox(group, 'Lions Athletic Center · door stile', sash,
        [x + offset - .034, wall - .205, x + offset + .034, wall - .13], threshold, head-threshold);
    }
    addBox(group, 'Lions Athletic Center · door transom', sash,
      [x - 1.30, wall - .202, x + 1.30, wall - .132], 2.28, .075);
    for (const offset of [-.23, .23]) {
      addBox(group, 'Lions Athletic Center · pull handle', fascia,
        [x+offset-.016,wall-.245,x+offset+.016,wall-.192], .96, .37);
    }
    addBox(group, 'Lions Athletic Center · projecting lintel', concrete,
      [trimLeft,wall-.78,trimRight,wall+.15],head,.36);
    addBox(group, 'Lions Athletic Center · dark roof edge trim', trim,
      [trimLeft,wall-.26,trimRight,wall+.12],spec.shell_height_m-.14,.115);
    const landing = addBox(group, 'Lions Athletic Center · north door threshold', fascia,
      [x - 1.44, wall - 1.04, x + 1.44, wall + .045], threshold-.10,.103);
    landing.userData.walkSurface = true;
    if (typeof document !== 'undefined') {
      const sign = signLettering(['LIONS ATHLETIC CENTER'],5.45,.32,{ color: '#3f3e3a' });
      sign.position.set(x,3.56,wall-.29);
      sign.rotation.y = Math.PI;
      group.add(sign);
    }
  }
}

export function buildAthleticBuilding(kind, site, height) {
  const group = new THREE.Group();
  if (kind === 'gersten') {
    group.name = 'Gersten Pavilion · concrete bays and solar roof';
    gerstenParts(group, site, height);
  } else if (kind === 'burns') {
    group.name = 'Burns Recreation · gym roofs and canopy';
    burnsParts(group, site);
  } else if (kind === 'lions') {
    group.name = 'Lions Athletic Center · Annex elevations';
    lionsParts(group, site);

  }
  return group;
}

function paintMesh(positions, surface, label) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.name = label;
  mesh.receiveShadow = true;
  return mesh;
}

function gerstenLot(group, terrain, feature, layout) {
  const pavement = tintRing(feature.footprint_xz_m, [], terrain, .181,
    groundMaterial('asphalt', 0x777873), 'Gersten Lot · asphalt parking surface');
  setGroundUV(pavement.geometry);
  group.add(pavement);
  const [z0,z1] = layout.bounds_z_m;
  const [outsideWest, insideWest, insideEast, outsideEast] = layout.stall_edges_x_m;
  const stripes = [];
  const stalls = [];
  for (const [row, [mouth, back]] of [[insideWest, outsideWest], [insideEast, outsideEast]].entries()) {
    const dividers = Array.from({ length: layout.stalls + 1 }, (_, i) => {
      const z = THREE.MathUtils.lerp(z0, z1, i / layout.stalls);
      return [[mouth, z], [back, z]];
    });
    for (const [from, to] of dividers) drapedStrip(stripes, from, to, .084, terrain, .216);
    stalls.push(...stallBands(dividers, `row-${row + 1}`));
  }
  const paint = paintMesh(stripes, material(0xe2dccd),'Gersten Lot · marked parking rows');
  indexParkingPaint(paint, feature.id, layout.source_ids, stalls, 'lot-b');
  group.add(paint);
}

function athleticMedians(group, terrain, layout) {
  const grass = groundMaterial('grass',0x7c9359);
  const curb = material(0xbfbdb0);
  const edges = [];
  for (const ring of layout) {
    const inner = tintRing(ring,[],terrain,.179,grass,'Loyola Boulevard · athletic frontage grass median');
    setGroundUV(inner.geometry);
    group.add(inner);
    for (let i = 1; i < ring.length; i++) {
      drapedStrip(edges, ring[i-1], ring[i], .21, terrain, .19);
    }
  }
  group.add(paintMesh(edges,curb,'Loyola Boulevard · concrete median coping'));
}

export function buildAthleticGround(data, terrain, site) {
  const group = new THREE.Group();
  group.name = 'Athletic courts and pool markings';
  const surfaces = new Map(data.land_surfaces.map((surface) => [surface.id, surface]));
  if (site.stadium_approach) group.add(buildStadiumPlaza(terrain, site.stadium_approach));
  if (site.covered_court) group.add(buildAthleticCourt(terrain, site.covered_court));
  const service = site.buildings?.gersten?.service_frontage;
  if (service) group.add(buildGerstenServiceFrontage(terrain, service));
  const lot = surfaces.get(site.gersten_lot?.feature_id);
  if (lot) gerstenLot(group, terrain, lot, site.gersten_lot);
  if (site.loyola_medians) athleticMedians(group, terrain, site.loyola_medians);
  const pool = surfaces.get(site.pool?.id);
  if (pool && site.pool.coping_ring_xz_m) group.add(buildBurnsPool(pool, terrain, site.pool));
  const courts = site.court_ids.map(id => surfaces.get(id)).filter(Boolean);
  const tennisApproach = data.highways.find(({id})=>id===site.tennis?.forecourt_link?.id);
  if (courts.length) group.add(buildTennisCenter(terrain,courts,site.tennis,tennisApproach));
  return group;
}
