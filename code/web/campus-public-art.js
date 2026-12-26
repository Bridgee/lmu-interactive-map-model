import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { signLettering } from './campus-sign-lettering.js';
import { buildBoveTerrace } from './bove-terrace.js?v=terrace-rails';
import { buildSheaVirginMary, buildNineMuses, buildUtVitamHabeant, buildBodhiTree, buildFatimaShrine, buildFiatStatue, buildHankGathers, buildIgnatiusPilgrim, buildSeatOfWisdom, buildMotherAndChild, buildLawtonBust } from './campus-commemorative-art.js?v=b7a';
import { buildBerlinWall } from './berlin-wall.js';
import { buildSlowTimeGarden } from './slow-time-garden.js?v=b7a';

const degrees = THREE.MathUtils.degToRad;

function artFrame(entry, terrain) {
  const root = new THREE.Group();
  const [x, z] = entry.center_xz_m;
  root.name = entry.name;
  root.position.set(x, terrain.heightAt(x, z) + (entry.base_lift_m ?? 0), z);
  root.rotation.y = Math.PI - degrees(entry.heading_degrees);
  return root;
}

function stoneLion(entry, terrain) {
  const root = artFrame(entry, terrain);
  const ivory = new THREE.MeshStandardMaterial({ color: 0xe2ded0, roughness: 0.89 });
  const paleStone = new THREE.MeshStandardMaterial({ color: 0xd4cfc1, roughness: 0.93 });
  const relief = new THREE.MeshStandardMaterial({ color: 0xafa28d, roughness: 0.87 });
  const plaque = new THREE.MeshStandardMaterial({ color: 0x504b3d, roughness: 0.68, metalness: 0.24 });
  const parts = [];
  const shade = [];
  function ellipse(target, center, scale, tilt = 0) {
    target.push(new THREE.SphereGeometry(1, 15, 10).scale(...scale).rotateZ(tilt).translate(...center));
  }
  function mass(name, geometry, finish) {
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = name;
    mesh.userData.placeId = entry.id;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  mass('Painted concrete plinth', new THREE.BoxGeometry(1.33, 0.55, 1.25).translate(0, 0.275, 0), paleStone).userData.walkBlocker = true;
  mass('Upper stone base', new THREE.BoxGeometry(1.11, 0.11, 1.06).translate(0, 0.605, -0.024), ivory);
  mass('Class of 1964 plaque', new THREE.BoxGeometry(0.54, 0.20, 0.021).translate(0, 0.345, 0.636), plaque);
  if (typeof document !== 'undefined') {
    const letters = signLettering(['PRESENTED BY', 'THE CLASS OF 1964'], 0.48, 0.105, { color: '#d0be92', serif: true });
    letters.position.set(0, 0.345, 0.649);
    root.add(letters);
  }

  // The seated lion has an upright chest, two planted front paws and a low rump.
  ellipse(parts, [0, 1.02, -0.145], [0.35, 0.32, 0.40]);
  ellipse(parts, [0, 1.27, 0.075], [0.30, 0.46, 0.25]);
  ellipse(parts, [0, 1.64, 0.105], [0.39, 0.43, 0.29]);
  ellipse(parts, [0, 1.84, 0.285], [0.267, 0.254, 0.19]);
  ellipse(shade, [0, 1.71, 0.431], [0.164, 0.086, 0.076]);
  ellipse(parts, [0, 1.668, 0.424], [0.155, 0.057, 0.079]);
  ellipse(parts, [0, 1.804, 0.47], [0.079, 0.048, 0.059]);
  for (const side of [-1, 1]) {
    ellipse(parts, [side * 0.177, 1.971, 0.258], [0.074, 0.100, 0.050], side * 0.23);
    ellipse(parts, [side * 0.158, 1.04, 0.267], [0.101, 0.382, 0.095], side * 0.05);
    ellipse(parts, [side * 0.157, 0.74, 0.363], [0.132, 0.08, 0.15]);
    ellipse(parts, [side * 0.263, 0.914, -0.287], [0.155, 0.24, 0.25], side * 0.09);
    ellipse(parts, [side * 0.263, 0.73, -0.145], [0.134, 0.09, 0.172]);
    ellipse(parts, [side * 0.082, 1.762, 0.430], [0.103, 0.074, 0.101]);
    ellipse(parts, [side * 0.120, 1.886, 0.419], [0.084, 0.046, 0.055], side * 0.21);
    ellipse(shade, [side * 0.107, 1.863, 0.457], [0.042, 0.018, 0.011]);
    for (let i = 0; i < 5; i++) {
      ellipse(parts, [side * (0.11 + i * 0.056), 1.47 + (i % 2) * 0.08, 0.295 - i * 0.022],
        [0.066, 0.23 - i * 0.015, 0.091], -side * 0.27);
    }
    for (const toe of [-0.071, 0, 0.071]) {
      ellipse(parts, [side * 0.157 + toe, 0.737, 0.447], [0.041, 0.055, 0.055]);
    }
  }
  const tail = new THREE.CatmullRomCurve3([[0.22,.91,-.42],[.33,.78,-.44],[.43,.70,-.19],[.37,.70,.22]]
    .map((xyz) => new THREE.Vector3(...xyz)));
  parts.push(new THREE.TubeGeometry(tail, 14, 0.044, 7, false));
  mass('Iggy · carved mane, paws and seated body', mergeBuildingSolids(parts), ivory);
  mass('Iggy · recessed eyes and mouth', mergeBuildingSolids(shade), relief);
  return root;
}

function memorialFigures(figures, finish) {
  const pieces = [];
  const point = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const [x, z, height, step, yaw, gesture] of figures) {
    const [width, depth] = [0.22, 0.135];
    const bottom = 0.32 + step;
    const positions = [];
    const rings = [[0,.90],[.19,.72],[.43,.81],[.62,.80],[.77,1],[.83,.74],[.89,.34]];
    const sides = 15;
    for (const [row, [level, taper]] of rings.entries()) {
      for (let i = 0; i < sides; i++) {
        const angle = i / sides * Math.PI * 2;
        const folds = (1 + 0.081 * Math.sin(i * 2.08 + row * 0.62) + 0.04 * Math.cos(i * 1.14 - row));
        positions.push(width * taper * folds * Math.cos(angle), height * level,
          depth * taper * folds * Math.sin(angle) + 0.029 * Math.sin(row * .92));
      }
    }
    const indices = [];
    for (let row = 0; row < rings.length - 1; row++) {
      for (let i = 0; i < sides; i++) {
        const a = row * sides + i, b = row * sides + (i + 1) % sides;
        indices.push(a,a+sides,b,b,a+sides,b+sides);
      }
    }
    const robe = new THREE.BufferGeometry();
    robe.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    robe.setIndex(indices);
    robe.computeVertexNormals();
    const neckAndHead = [
      new THREE.CylinderGeometry(.055,.079,height*.105,10).translate(0,height*.855,.022),
      new THREE.SphereGeometry(1,12,9).scale(.098,height*.076,.097).translate(0,height*.931,.052),
      new THREE.SphereGeometry(1,10,7).scale(.039,height*.034,.042).translate(0,height*.929,.134),
    ];
    const shoulder = point(.158,height*.774,.019);
    const reach = gesture === 'reach';
    const arm = new THREE.CatmullRomCurve3([shoulder, point(reach ? .31 : .18,height*.65,.082),
      point(reach ? .51 : .125,height*.51,reach ? .14 : .16)]);
    const forearm = new THREE.TubeGeometry(arm, 8, .047, 7, false);
    const hand = new THREE.SphereGeometry(1,10,7).scale(.041,.054,.047).translate(...arm.points.at(-1).toArray());
    const farArm = new THREE.CatmullRomCurve3([point(-.16,height*.77,.01),point(-.215,height*.66,.03),point(-.19,height*.52,.082)]);
    const foot = new THREE.SphereGeometry(1,11,7).scale(.091,.041,.119).translate(.103,.038,.077);
    for (const geometry of [robe,...neckAndHead,forearm,hand,new THREE.TubeGeometry(farArm,8,.046,7,false),foot]) {
      pieces.push(geometry.rotateY(degrees(yaw)).translate(x,bottom,z));
    }
  }
  const mesh = new THREE.Mesh(mergeBuildingSolids(pieces), finish);
  mesh.name = 'Ad Astra per Aspera · two groups of bronze figures';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function studentMemorial(entry, terrain) {
  const root = artFrame(entry, terrain);
  const bronze = new THREE.MeshStandardMaterial({ color: 0x504e3e, roughness:.68, metalness:.37, side:THREE.DoubleSide });
  const plinth = new THREE.MeshStandardMaterial({ color: 0xc4baa5, roughness:.93 });
  const plaques = new THREE.MeshStandardMaterial({ color: 0x8d694f, roughness:.82, metalness:.28 });
  const [width, depth] = entry.plinth_size_m;
  function rectangularCourse(w, d, height, top, finish, name) {
    const shape = new THREE.Shape().moveTo(-w/2,-d/2).lineTo(w/2,-d/2).lineTo(w/2,d/2).lineTo(-w/2,d/2).closePath();
    const part = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth:height,bevelEnabled:top,bevelSegments:1,
      bevelSize:.085,bevelThickness:.041,steps:1}).rotateX(-Math.PI/2), finish);
    part.name = name;
    part.castShadow = part.receiveShadow = true;
    root.add(part);
    return part;
  }
  rectangularCourse(width, depth, .19, true, plinth, 'Pale beveled memorial plinth');
  rectangularCourse(width-.48,depth-.53,.12,false,bronze,'Raised bronze pavement').position.y=.20;
  const markers = [];
  const trimLength=width-.38;
  const count = Math.ceil(trimLength / .24);
  for (const side of [-1,1]) {
    for (let i=0;i<count;i++) {
      markers.push(new THREE.BoxGeometry(trimLength/count-.014,.025,.16).rotateX(side * .15)
        .translate((i+.5)*trimLength/count-trimLength/2,.196,side*(depth/2-.12)));
    }
  }
  const row = new THREE.Mesh(mergeBuildingSolids(markers),plaques);
  row.name='Individual cast memorial plaques';
  row.receiveShadow=true;
  root.add(row);
  for (const [x,z,,step] of entry.figures) {
    if (step < .02) continue;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(.42,step,.46),bronze);
    tread.position.set(x,.32+step/2,z);
    tread.castShadow=tread.receiveShadow=true;
    root.add(tread);
  }
  root.add(memorialFigures(entry.figures, bronze));
  return root;
}

function courtPavement(entry, terrain) {
  const positions = [];
  function bisect(a, b, c) {
    const d = (t, u) => [(t[0]+u[0])/2, (t[1]+u[1])/2];
    const length = (t,u) => Math.hypot(t[0]-u[0],t[1]-u[1]);
    if (Math.max(length(a,b),length(b,c),length(c,a)) > 1.60) {
      const ab=d(a,b),bc=d(b,c),ca=d(c,a);
      bisect(a,ab,ca);
      bisect(ab,b,bc);
      bisect(ca,bc,c);
      bisect(ab,bc,ca);
      return;
    }
    for (const [x,z] of [a,c,b]) positions.push(x,terrain.heightAt(x,z)+.108,z);
  }
  const [outer, ...holes] = entry.paving_rings_xz_m.map((ring) => ring.map(([x,z]) => new THREE.Vector2(x,z)));
  const vertices=entry.paving_rings_xz_m.flat();
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(outer,holes)) bisect(vertices[a],vertices[b],vertices[c]);
  for (const { centerline_xz_m: line, width_m: width } of entry.approaches ?? []) {
    for (let i=1; i<line.length; i++) drapedStrip(positions,line[i-1],line[i],width,terrain,.10);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const mesh=new THREE.Mesh(geometry,groundMaterial('gravel',0xc5b39b));
  mesh.name='Student Memorial · pale garden paths around the lawn crescent';
  mesh.receiveShadow=true;
  return mesh;
}

export function buildPublicArt(artwork, terrain) {
  const group = new THREE.Group();
  group.name = 'Campus sculpture and memorial details';
  if (artwork.slow_time_garden) group.add(buildSlowTimeGarden(artwork.slow_time_garden, terrain));
  if (artwork.berlin_wall) group.add(buildBerlinWall(artwork.berlin_wall, terrain));
  if (artwork.bodhi_tree) group.add(buildBodhiTree(artwork.bodhi_tree, terrain));
  if (artwork.ignatius_pilgrim) group.add(buildIgnatiusPilgrim(artwork.ignatius_pilgrim, terrain));
  if (artwork.fatima_shrine) group.add(buildFatimaShrine(artwork.fatima_shrine, terrain));
  if (artwork.hank_gathers) group.add(buildHankGathers(artwork.hank_gathers, terrain));
  if (artwork.seat_of_wisdom) group.add(buildSeatOfWisdom(artwork.seat_of_wisdom,terrain));
  if (artwork.mother_and_child) group.add(buildMotherAndChild(artwork.mother_and_child,terrain));
  if (artwork.lawton_bust) group.add(buildLawtonBust(artwork.lawton_bust,terrain));
  if (artwork.nine_muses) group.add(buildBoveTerrace(artwork.nine_muses.terrace, terrain), buildNineMuses(artwork.nine_muses, terrain));
  if (artwork.ut_vitam) group.add(buildUtVitamHabeant(artwork.ut_vitam, terrain));
  if (artwork.shea_virgin_mary) group.add(buildSheaVirginMary(artwork.shea_virgin_mary, terrain));
  if (artwork.fiat) group.add(buildFiatStatue(artwork.fiat,terrain));
  if (artwork.iggy) group.add(stoneLion(artwork.iggy, terrain));
  if (artwork.student_memorial) {
    group.add(courtPavement(artwork.student_memorial, terrain), studentMemorial(artwork.student_memorial, terrain));
  }
  return group;
}
