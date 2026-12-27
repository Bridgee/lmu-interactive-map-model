import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { signLettering } from './campus-sign-lettering.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b8a';

const finish = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const bronze = finish(0x59463b, .56, .54);
const patina = finish(0x4d4639, .67, .42);
const weatheredStone = finish(0xa89578, .94);
const planter = finish(0xb5b4a9, .92);
const soil = finish(0x564c36, .98);
const bark = finish(0x72634b, .90);
const vector = (point) => new THREE.Vector3(...point);
const round = (point, radii) => new THREE.SphereGeometry(1, 12, 9).scale(...radii).translate(...point);
const box = (point, size) => new THREE.BoxGeometry(...size).translate(...point);

function install(entry, terrain) {
  const root = new THREE.Group();
  root.name = entry.name;
  const [x, z] = entry.center_xz_m;
  const base = Number.isFinite(entry.surface_elevation_m)
    ? entry.surface_elevation_m - terrain.referenceElevation : terrain.heightAt(x, z);
  root.position.set(x, base + (entry.base_lift_m ?? 0), z);
  root.rotation.y = Math.PI - THREE.MathUtils.degToRad(entry.heading_degrees);
  function add(name, geometry, material, solid = false) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.placeId = entry.id;
    mesh.userData.walkBlocker = solid;
    root.add(mesh);
    return mesh;
  }
  function plaque(text, point, width, height, tilt = 0) {
    const holder = new THREE.Group();
    holder.position.set(...point);
    holder.rotation.x = tilt;
    holder.add(add(text[0] + ' · plaque', box([0, 0, 0], [width, height, .022]), patina));
    if (typeof document !== 'undefined') {
      const legend = signLettering(text, width * .91, height * .70, { color: '#eee0b7', serif: true });
      legend.position.z = .013;
      holder.add(legend);
    }
    root.add(holder);
  }
  return { root, add, plaque };
}

function limb(from, to, radiusFrom, radiusTo, sides = 9) {
  const a = vector(from), b = vector(to);
  const direction = b.clone().sub(a);
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return new THREE.CylinderGeometry(radiusTo, radiusFrom, direction.length(), sides)
    .applyQuaternion(rotation).translate(...a.lerp(b, .5).toArray());
}

function foldedVolume(rows, sides = 22, folds = .09) {
  const positions = [];
  const indices = [];
  for (const [row, [x, y, z, width, depth]] of rows.entries()) {
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * 2 * Math.PI;
      const ripple = 1 + folds * (Math.sin(i * 2.3 - row * .55) + .48 * Math.cos(i * 1.43 + row));
      positions.push(x + width * Math.cos(angle) * ripple, y, z + depth * Math.sin(angle) * ripple);
      if (!row) continue;
      const a = (row - 1) * sides + i;
      const b = (row - 1) * sides + (i + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildMotherAndChild(entry,terrain) {
  const {root,add,plaque}=install(entry,terrain);
  const marble=finish(0x24292b,.41,.06);
  const baseStone=finish(0xa7a79a,.94);
  const cast=finish(0x54635b,.57,.46);
  const darker=finish(0x4b544e,.62,.45);
  add('Mother and Child · low concrete setting',box([0,.036,0],[1.96,.095,.97]),baseStone);
  // Ground falls across this pedestal. Horizontal probes can slip under
  // the slab, so also exclude its occupied volume at spawn and on every step.
  add('Mother and Child · black marble slab',box([0,.345,0],[1.78,.181,.77]),marble,true).userData.walkSolid = true;
  for (const side of [-1,1]) {
    add('Mother and Child · marble slab support',box([side*.63,.155,0],[.20,.25,.53]),marble,true).userData.walkSolid = true;
  }
  plaque(['MOTHER AND CHILD','RENZO FENCI'],[.63,.438,.24],.23,.12,-Math.PI/2);

  const mother=[
    round([.03,.526,-.006],[.307,.124,.203]),
    round([.255,.614,-.005],[.265,.142,.180]),
    limb([.20,.562,0],[.56,.751,0],.141,.084,13),
    round([.629,.774,-.025],[.127,.122,.114]),
    round([.719,.793,.032],[.042,.052,.064]),
    round([.622,.831,-.047],[.145,.086,.112]),
    limb([.673,.754,-.099],[.694,.630,-.116],.063,.043,10),
    round([.689,.633,-.103],[.044,.065,.048]),
  ];
  for (const side of [-1,1]) {
    const z=side*.103;
    const knee=[-.357,.742+side*.025,z], ankle=[-.697,.493,z+side*.04];
    mother.push(limb([-.074,.533,z*.87],knee,.131,.084,13),
      round(knee,[.09,.091,.089]),
      limb(knee,ankle,.087,.046,12),round([-.74,.484,ankle[2]],[.092,.038,.054]));
    const shoulder=[.447,.67,z],elbow=[.405,.933,z*.95],hand=[.412,1.229,z*.94];
    mother.push(limb(shoulder,elbow,.077,.055,12),
      round(elbow,[.059,.065,.057]),
      limb(elbow,hand,.059,.035,12),round([.402,1.232,hand[2]],[.058,.061,.043]));
  }
  add('Mother and Child · reclining bronze figure',mergeBuildingSolids(mother),cast);
  const toddler=[
    round([.34,1.278,0],[.157,.089,.105]),
    limb([.276,1.277,0],[.51,1.218,-.005],.09,.071,12),
    round([.602,1.236,.002],[.081,.084,.078]),
    round([.659,1.214,.041],[.027,.036,.041]),
    round([.583,1.281,-.017],[.078,.050,.063]),
  ];
  for (const side of [-1,1]) {
    const z=side*.067;
    toddler.push(limb([.269,1.272,z],[.181,1.115+side*.012,z*1.23],.049,.036,11),
      limb([.181,1.115+side*.012,z*1.23],[.071,1.065+side*.015,z],.036,.024,11),
      round([.060,1.053+side*.015,z],[.04,.027,.029]),
      limb([.502,1.237,z],[.493,1.132,z*1.3],.034,.027,10),
      limb([.493,1.132,z*1.3],[.542,1.055,z*1.35],.027,.019,10),
      round([.553,1.052,z*1.34],[.030,.026,.024]));
  }
  add('Mother and Child · raised infant in bronze',mergeBuildingSolids(toddler),darker);
  return root;
}

export function buildLawtonBust(entry,terrain) {
  const {root,add,plaque}=install(entry,terrain);
  const stone=finish(0x807b6f,.92);
  const cast=finish(0x47524e,.50,.54);
  const edge=finish(0x3d4845,.52,.51);
  const plinth=entry.plinth_height_m;
  add('Lawton bust · concrete pad',box([0,.017,0],[.69,.065,.66]),stone,true);
  add('Lawton bust · aggregate stone pedestal',box([0,plinth/2,0],[.49,plinth,.45]),stone,true);
  const cap=new THREE.BoxGeometry(.51,.082,.47);
  const corners=cap.getAttribute('position');
  for (let i=0;i<corners.count;i++) {
    if (corners.getY(i)>0) corners.setXYZ(i,corners.getX(i)*.88,corners.getY(i),corners.getZ(i)*.87);
  }
  cap.computeVertexNormals();
  add('Lawton bust · beveled stone cap',cap.translate(0,plinth-.014,0),stone);
  plaque(['ROBERT B. LAWTON, S.J.','14TH PRESIDENT','1999–2010'],[0,plinth-.23,.232],.345,.235);
  const shoulder=foldedVolume([[0,.070,0,.119,.081],[0,.159,0,.189,.113],[0,.266,-.012,.225,.104],
    [0,.326,-.021,.245,.085],[0,.381,-.016,.134,.087],[0,.411,-.010,.079,.073]],28,.033);
  const head=foldedVolume([[0,.389,-.004,.068,.061],[0,.462,.013,.084,.068],[0,.525,.013,.106,.078],
    [0,.591,.004,.108,.085],[-.004,.660,-.004,.097,.079],[-.009,.705,-.012,.062,.058],
    [-.009,.728,-.011,.016,.028]],28,.019);
  const parts=[shoulder,head,round([0,.477,.057],[.072,.059,.046]),
    round([0,.566,.081],[.026,.044,.030]),round([0,.547,.102],[.031,.015,.021]),
    round([0,.516,.083],[.043,.009,.013])];
  for (const side of [-1,1]) {
    parts.push(round([side*.106,.552,-.004],[.024,.044,.025]),
      round([side*.049,.583,.077],[.039,.012,.025]),
      round([side*.046,.545,.070],[.039,.023,.023]));
  }
  add('Lawton bust · bronze collar and base',box([0,plinth+.047,0],[.26,.078,.22]),edge);
  add('Lawton bust · modeled portrait and shoulders',mergeBuildingSolids(parts).translate(0,plinth+.030,0),cast);
  add('Lawton bust · swept hair and jacket lapels',mergeBuildingSolids([
    round([-.016,.69,-.026],[.105,.048,.084]),
    limb([-.117,.354,.054],[-.057,.149,.096],.021,.016,8),
    limb([.117,.354,.064],[.057,.149,.096],.021,.016,8),
    box([0,.376,.068],[.074,.049,.027]),
    box([0,.377,.084],[.038,.026,.009]),
  ]).translate(0,plinth+.03,0),edge);
  return root;
}

export function buildFiatStatue(entry, terrain) {
  const { root, add, plaque } = install(entry, terrain);
  const galleryBronze = finish(0x60442e,.43,.56);
  const stone = finish(0x827b64,.96);
  const { center_xz_m: [x,z], bed_radius_m: radius } = entry;
  const garden = new THREE.Group();
  const ring = Array.from({ length: 33 }, (_, i) => {
    const theta = i * Math.PI / 16;
    return [x+radius[0]*Math.sin(theta),z+radius[1]*Math.cos(theta)];
  });
  const bed = tintRing(ring, [], terrain, .035, groundMaterial('soil',0x756251), 'Fiat · low planted oval');
  setGroundUV(bed.geometry);
  garden.add(bed,root);

  const leaf = new THREE.IcosahedronGeometry(1,1);
  const greens = [finish(0x646b42,.94),finish(0x737b55,.91),finish(0x4e5735,.92)];
  const flowers = [finish(0x954c59,.91),finish(0xb9a77d,.94),finish(0xaaa0a0,.91)];
  const pose = new THREE.Object3D();
  for (const [i, green] of greens.entries()) {
    const foliage = new THREE.InstancedMesh(leaf,green,42);
    const blooms = new THREE.InstancedMesh(leaf,flowers[i],21);
    for (let j = 0; j < foliage.count; j++) {
      const t = j * greens.length + i, theta = t*2.39996;
      const spread = .31+.64*Math.sqrt(t/126);
      const xx = x+radius[0]*spread*Math.sin(theta), zz = z+radius[1]*spread*Math.cos(theta);
      const h = terrain.heightAt(xx,zz);
      pose.position.set(xx,h+.072,zz);
      pose.scale.set(.125,.093,.16);
      pose.rotation.y = theta;
      pose.updateMatrix();
      foliage.setMatrixAt(j,pose.matrix);
      if (j % 2 !== 0) continue;
      pose.position.set(xx+.032,h+.152,zz+.021);
      pose.scale.set(.039,.035,.038);
      pose.updateMatrix();
      blooms.setMatrixAt(j/2,pose.matrix);
    }
    foliage.receiveShadow = true;
    garden.add(foliage,blooms);
  }
  add('Fiat · low rough stone setting',new THREE.DodecahedronGeometry(1,0).scale(.39,.16,.34).translate(0,.18,0),stone,true);
  plaque(['FIAT'],[0,.238,.296],.22,.065,-.18);
  const cloak = foldedVolume([
    [-.01,.28,.036,.104,.106],[-.015,.41,.014,.146,.126],[-.012,.57,-.018,.167,.141],
    [.034,.77,-.091,.205,.163],[.069,.99,-.079,.28,.204],
    [.057,1.20,-.014,.265,.197],[.03,1.43,.012,.238,.173],
    [.020,1.67,.012,.184,.147],[.019,1.86,.02,.083,.085],
  ],32,.135);
  const sleeve = (side) => foldedVolume([
    [side*.25,.88,-.07,.028,.053],[side*.38,1.01,-.036,.104,.084],
    [side*.40,1.19,-.018,.127,.121],[side*.36,1.37,.005,.107,.13],
    [side*.268,1.60,.014,.103,.105],[side*.126,1.74,.022,.068,.075],
  ],19,.15);
  const hood = foldedVolume([
    [.01,1.57,-.026,.131,.114],[.023,1.75,-.034,.147,.133],
    [.036,1.92,-.044,.116,.101],[.043,2.025,-.042,.085,.069],[.042,2.048,-.037,.045,.045],
  ],24,.12);
  const figure = [cloak,sleeve(-1),sleeve(1),hood,
    round([.043,1.928,.049],[.088,.107,.067]),round([.050,1.914,.112],[.025,.032,.026]),
    round([.026,1.875,.092],[.051,.032,.033]),round([-.07,.324,.092],[.085,.046,.135]),
    round([.073,.323,.123],[.075,.05,.136]),
    limb([-.282,1.46,.070],[-.153,1.77,.226],.064,.036),
    limb([.298,1.49,.079],[.148,1.73,.243],.069,.038),
    round([-.143,1.774,.254],[.063,.038,.039]),round([.136,1.735,.27],[.058,.035,.047]),
    round([.003,1.83,.277],[.135,.077,.062]),
    round([.158,1.865,.275],[.062,.065,.056]),
    limb([-.074,1.815,.279],[-.167,1.854,.288],.040,.026),
    limb([.054,1.867,.281],[.123,1.937,.276],.026,.017),
  ];
  add('Fiat · standing Mary lifting the infant Christ',mergeBuildingSolids(figure),galleryBronze,true);
  return garden;
}

export function buildIgnatiusPilgrim(entry, terrain) {
  const { root, add, plaque } = install(entry, terrain);
  add('Ignatius · tapered sandstone pedestal', new THREE.CylinderGeometry(.42, .56, .69, 4)
    .rotateY(Math.PI / 4).translate(0, .28, 0), weatheredStone, true);
  add('Ignatius · dark casting plate', box([0,.628,0],[.49,.045,.44]), bronze);
  plaque(['IGNATIUS LOYOLA', 'THE PILGRIM'], [0,.43,.285], .27, .12, -.12);
  const robe = foldedVolume([
    [0,.66,-.13,.13,.16], [0,.76,-.21,.21,.27], [-.025,.93,-.12,.22,.26],
    [-.014,1.11,-.03,.203,.19], [.018,1.27,.015,.16,.142],
    [.04,1.43,.096,.21,.136], [.052,1.51,.123,.151,.105], [.055,1.54,.146,.072,.077],
  ]);
  const fold = foldedVolume([
    [-.13,.72,-.40,.038,.033], [-.08,.81,-.388,.11,.069], [-.085,1.01,-.274,.12,.11],
    [-.08,1.23,-.15,.13,.084], [-.07,1.43,.063,.11,.055],
  ], 14);
  const body = [
    robe, fold, round([-.078,.687,.069],[.071,.038,.13]), round([.102,.686,-.049],[.062,.035,.112]),
    limb([.05,1.48,.11],[.052,1.60,.208],.075,.057),
    round([.054,1.635,.214],[.087,.109,.086]),
    round([.057,1.617,.297],[.035,.039,.035]),
    round([.054,1.577,.278],[.056,.05,.037]),
    limb([.213,1.425,.121],[.205,1.29,.22],.066,.052),
    limb([.205,1.29,.22],[.082,1.33,.299],.052,.033),
    round([.067,1.33,.306],[.046,.032,.025]),
    limb([-.121,1.414,.046],[-.149,1.25,.066],.066,.052),
    limb([-.149,1.25,.066],[-.097,1.175,.168],.052,.037),
    round([-.093,1.166,.18],[.039,.044,.029]),
  ];
  add('Ignatius Loyola · forward stride and windblown bronze cloak', mergeBuildingSolids(body), bronze);
  root.scale.setScalar(1.2);      // the pedestal is .85 m and the whole 2.1 m high
  // Low hedge around the pedestal, flowers on the side of the walk. Outline from lidar and street view
  root.updateMatrixWorld(true);
  const hedge = [], blooms = [];
  const axis = THREE.MathUtils.degToRad(56);
  for (let n = 0; n < 150; n++) {
    const spread = Math.sqrt((n + .5) / 150), turn = n * 2.39996;
    const along = 4.1 * spread * Math.cos(turn), across = 1.75 * spread * Math.sin(turn);
    const x = -324.75 + along * Math.cos(axis) - across * Math.sin(axis);
    const z = -207.25 + along * Math.sin(axis) + across * Math.cos(axis);
    const near = Math.hypot(x - root.position.x, z - root.position.z);
    if (near < .75) continue;
    const front = near < 1.5 && x > root.position.x - .3;
    const at = root.worldToLocal(new THREE.Vector3(x, terrain.heightAt(x, z) + (front ? .10 : .19), z));
    (front ? blooms : hedge).push(new THREE.IcosahedronGeometry(1, 1)
      .scale(front ? .2 : .36, front ? .11 : .24, front ? .2 : .34).rotateY(turn).translate(...at.toArray()));
  }
  add('Ignatius · low clipped hedge', mergeBuildingSolids(hedge), finish(0x66774a, .95));
  add('Ignatius · red bedding flowers', mergeBuildingSolids(blooms), finish(0x9c4a45, .93));
  return root;
}

export function buildSeatOfWisdom(entry, terrain) {
  const { root, add, plaque } = install(entry,terrain);
  const stone = finish(0xd2cdbd,.94);
  const brick = finish(0xa0715c,.96);
  const mortar = finish(0xb7a697,.94);
  add('Seat of Wisdom · square masonry base',box([0,.421,0],[.65,.842,.57]),mortar,true);
  const courses = [];
  for (let row=0;row<13;row++) {
    const y = .033+row*.063;
    const split = row%2 ? .105 : -.106;
    for (const side of [-1,1]) {
      courses.push(box([(split-.32)/2,y,side*.285],[split+.315,.052,.016]),
        box([(split+.32)/2,y,side*.285],[.315-split,.052,.016]));
      courses.push(box([side*.325,y,0],[.016,.052,.553]));
    }
  }
  add('Seat of Wisdom · brick courses and joints',mergeBuildingSolids(courses),brick);
  add('Seat of Wisdom · pale capped plinth',box([0,.858,0],[.691,.052,.621]),stone);
  plaque(['SEAT OF WISDOM','ANTON GRAUEL · 1964'],[0,.742,.298],.323,.083);
  const robe = foldedVolume([
    [0,.88,.071,.275,.203], [0,.95,.095,.269,.203], [0,1.12,.105,.25,.212],
    [0,1.30,.054,.215,.189], [0,1.46,-.018,.191,.138],
    [0,1.67,-.063,.168,.102], [0,1.77,-.056,.085,.077],
  ],24,.10);
  const adult = [
    robe,
    box([0,1.16,-.165],[.394,.53,.178]),
    limb([0,1.71,-.063],[0,1.83,-.053],.066,.058),
    round([0,1.90,-.063],[.111,.121,.10]),
    round([0,1.894,-.014],[.083,.087,.069]),
    round([0,1.887,.049],[.025,.038,.030]),
  ];
  for (const side of [-1,1]) {
    adult.push(limb([side*.14,1.64,-.033],[side*.185,1.49,.08],.057,.048),
      limb([side*.185,1.49,.08],[side*.109,1.42,.232],.051,.038),
      round([side*.096,1.429,.248],[.047,.031,.045]),
      round([side*.088,.911,.225],[.071,.035,.128]));
  }
  const child = [
    foldedVolume([[.018,1.28,.20,.134,.102],[.019,1.36,.213,.12,.109],[.008,1.49,.19,.102,.084],
      [.006,1.64,.164,.100,.064],[.006,1.68,.151,.052,.047]],17,.065),
    limb([.006,1.60,.158],[.009,1.70,.174],.045,.043),
    round([.012,1.75,.184],[.076,.081,.070]),
    round([.011,1.735,.245],[.021,.025,.024]),
    limb([-.067,1.36,.211],[-.097,1.18,.276],.046,.034),
    limb([.10,1.35,.196],[.138,1.19,.257],.045,.034),
    round([-.102,1.17,.306],[.041,.031,.061]),
    round([.139,1.177,.291],[.042,.031,.061]),
    limb([-.074,1.61,.183],[-.129,1.52,.283],.036,.031),
    limb([.088,1.62,.18],[.114,1.54,.27],.036,.030),
    round([-.125,1.51,.292],[.029,.041,.035]),
    round([.113,1.53,.285],[.03,.037,.034]),
  ];
  add('Seat of Wisdom · carved Mary and Christ Child',mergeBuildingSolids([...adult,...child]),stone);
  root.scale.setScalar(1.32);     // the pedestal is 1.2 m and the whole 2.7 m high
  return root;
}

function bodhiLeaf() {
  const shape = new THREE.Shape()
    .moveTo(0, -.042).bezierCurveTo(-.112,-.115,-.136,.004,-.073,.074)
    .bezierCurveTo(-.033,.119,-.023,.147,0,.225)
    .bezierCurveTo(.023,.147,.033,.119,.073,.074)
    .bezierCurveTo(.136,.004,.112,-.115,0,-.042);
  const geometry = new THREE.ShapeGeometry(shape, 5);
  const vertices = geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i);
    vertices.setZ(i, .020 * (1 - Math.min(1, Math.abs(x) * 9)) - Math.max(y, 0) ** 2 * 1.8);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function buildBodhiTree(entry, terrain) {
  const { root, add, plaque } = install(entry, terrain);
  const rings = [[0,.48], [.045,.51], [.83,.53], [.86,.51], [.86,.465], [.815,.465], [0,.44]];
  add('Bodhi tree · cylindrical concrete pot', new THREE.LatheGeometry(rings.map(([y,r]) => new THREE.Vector2(r, y)), 32), planter, true);
  add('Bodhi tree · recessed soil surface', new THREE.CircleGeometry(.482, 32).rotateX(-Math.PI/2).translate(0,.823,0), soil);
  const crown = new THREE.Matrix4().makeScale(1.35, 1.12, 1.35).setPosition(0, .21, 0);      // about 2.1 m wide
  const stem = [0, 1.08, -.015];
  const branches = [];
  const foliage = [];
  let state = 56237;
  function noise() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  branches.push(limb([-.023,.54,.035],stem,.046,.029), limb(stem,[.062,1.84,-.093],.026,.013));
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.399963;
    const radius = .28 + noise() * .41;
    const end = [Math.cos(angle) * radius, 1.02 + noise() * 1.30, Math.sin(angle) * radius];
    const fork = [end[0] * .63, 1.05 + (end[1] - 1.05) * .58, end[2] * .69];
    branches.push(limb([.009,.86 + i * .05,-.021],fork,.013,.007), limb(fork,end,.008,.0025));
    for (let n = 0; n < 34; n++) {
      const t = .12 + noise() * .88;
      const spread = .13 + noise() * .10;
      const phi = angle + noise() * 4.9;
      const point = [
        THREE.MathUtils.lerp(fork[0], end[0], t) + Math.cos(phi) * spread,
        THREE.MathUtils.lerp(fork[1], end[1], t) + (noise()-.46) * .37,
        THREE.MathUtils.lerp(fork[2], end[2], t) + Math.sin(phi) * spread,
      ];
      foliage.push({ point, phi, size: .55 + noise() * .38, lean: -.28 - noise() * 1.2, color: noise() });
    }
  }
  add('Bodhi tree · trunk and forked branches', mergeBuildingSolids(branches).applyMatrix4(crown), bark);
  const foliageFinish = new THREE.MeshStandardMaterial({ color:0xffffff, roughness:.48, side:THREE.DoubleSide });
  const leaves = new THREE.InstancedMesh(bodhiLeaf(), foliageFinish, foliage.length);
  leaves.name = 'Bodhi tree · heart-shaped leaves with long drip tips';
  leaves.userData.placeId = entry.id;
  leaves.castShadow = true;
  const transform = new THREE.Object3D();
  const palette = [0x334c28, 0x426430, 0x507532, 0x728b3b, 0x9ba75a].map((color) => new THREE.Color(color));
  for (const [i,{point,phi,size,lean,color}] of foliage.entries()) {
    transform.position.set(...point).applyMatrix4(crown);
    transform.rotation.set(lean, phi, Math.sin(phi) * .41, 'YXZ');
    transform.scale.setScalar(size);
    transform.updateMatrix();
    leaves.setMatrixAt(i,transform.matrix);
    leaves.setColorAt(i,palette[Math.floor(color ** .72 * palette.length)]);
  }
  root.add(leaves);
  add('Bodhi plaque · short support', box([-.47,.207,.57],[.038,.43,.037]), patina);
  plaque(['BODHI TREE', 'Ficus religiosa'], [-.47,.417,.59], .38, .22, -.52);
  return root;
}

export function buildFatimaShrine(entry, terrain) {
  const { root, add } = install(entry, terrain);
  const limestone = finish(0xdfd9be, .91);
  const wood = finish(0x63503e, .91);
  const rockFinishes = [0x75604e, 0x977a60, 0x605146].map((shade) => finish(shade, .97));
  const ground = new THREE.MeshStandardMaterial({ color: 0xb3a688, roughness: .95, side: THREE.DoubleSide });
  const apron = new THREE.PlaneGeometry(7.55, 2.45, 15, 5).rotateX(-Math.PI / 2).translate(0, 0, 2.7);
  const vertices = apron.getAttribute('position');
  root.updateMatrixWorld(true);
  function landY(x, z) {
    const sample = root.localToWorld(new THREE.Vector3(x, 0, z));
    return terrain.heightAt(sample.x, sample.z) - root.position.y;
  }
  for (let i = 0; i < vertices.count; i++) vertices.setY(i, landY(vertices.getX(i), vertices.getZ(i)) + .10);
  apron.computeVertexNormals();
  add('Fatima Shrine · overlook pavement', apron, ground).userData.walkSurface = true;

  const rails = [];
  for (let i = 0; i <= 4; i++) {
    const x = -3.72 + i * 1.86;
    const y = landY(x, 4) + .11;
    rails.push(box([x,y+.53,4],[.116,1.06,.14]));
    if (i === 4) continue;
    const next = landY(x + 1.86, 4) + .11;
    for (const height of [.37, .98]) {
      rails.push(limb([x,y+height,4], [x+1.86,next+height,4], .061, .061, 4));
    }
  }
  add('Fatima Shrine · timber overlook rail', mergeBuildingSolids(rails), wood, true);

  const rocks = [[], [], []];
  const grass = [[], [], []];
  for (let i = 0; i < 47; i++) {
    const center = [(i % 12 - 5.5) * .59 + Math.sin(i * 4.1) * .16, (Math.floor(i/12) - 2) * .55];
    const [x, z] = center;
    const rise = Math.max(.15, .88 - Math.abs(x) * .17 - Math.abs(z) * .26);
    const y = landY(x, z);
    rocks[i % rocks.length].push(new THREE.IcosahedronGeometry(1, 0)
      .scale(.51 + .11*Math.cos(i*3), rise*.72, .42).rotateY(i*1.07).translate(x,y+.16,z));
    grass[i % grass.length].push(round([x,y+rise*.67,z-.10],[.28,.16,.29]));
    if (i % 2) grass[2].push(round([x+.13,y+rise*.80,z+.03],[.073,.06,.079]));
  }
  rocks.forEach((parts, i) => add('Fatima Shrine · irregular stone mound', mergeBuildingSolids(parts), rockFinishes[i]));
  [0x566540, 0x6f7845, 0xad496c].forEach((shade,i) => {
    add('Fatima Shrine · groundcover and flowering plants', mergeBuildingSolids(grass[i]), finish(shade,.91));
  });

  const mary = [
    foldedVolume([
      [0,.65,-.25,.195,.153],[0,.86,-.25,.176,.135],
      [0,1.21,-.25,.133,.118],[0,1.62,-.266,.122,.113],
      [0,1.78,-.276,.083,.093],[0,1.97,-.289,.051,.063],
    ], 20, .14),
    round([0,1.92,-.224],[.085,.113,.09]),
    round([0,1.922,-.16],[.052,.077,.041]),
    limb([-.104,1.69,-.204],[-.079,1.53,-.11],.045,.031),
    limb([.105,1.69,-.205],[.069,1.54,-.108],.043,.031),
    limb([-.079,1.53,-.11],[0,1.655,-.077],.031,.025),
    limb([.069,1.54,-.108],[0,1.655,-.077],.031,.025),
  ];
  add('Our Lady of Fatima · ivory statue, veil and clasped hands', mergeBuildingSolids(mary), limestone);
  const shepherds = [];
  for (const [x,z,turned] of [[-1.25,.40,.52],[1.37,.60,-.38],[2.17,-.06,-.72]]) {
    const y = landY(x,z)+.44;
    const child = [
      round([0,.17,.025],[.165,.18,.165]), round([0,.092,.106],[.158,.091,.15]),
      round([0,.43,-.067],[.098,.14,.072]), round([0,.604,-.07],[.069,.087,.077]),
      limb([-.055,.491,-.015],[-.035,.431,-.16],.036,.022),
      limb([.061,.496,-.018],[.035,.431,-.16],.037,.021),
    ];
    shepherds.push(...child.map((part) => part.rotateY(turned).translate(x,y,z)));
  }
  add('Fatima Shrine · three kneeling shepherd children', mergeBuildingSolids(shepherds), limestone);
  return root;
}

export function buildHankGathers(entry, terrain) {
  const { root, add, plaque } = install(entry, terrain);
  const base = finish(0x47443f,.74);
  const uniform = finish(0x765446,.52,.46);
  add('Hank Gathers · dark stone plinth', box([0,.15,0],[1.9,.32,1.6]), base, true);
  plaque(['HANK GATHERS', '44'], [0,.16,.812], .92, .22);
  const support = [];
  // The rock the figure leaps from: wide at the foot, as high as the ankles
  for (let i = 0; i < 26; i++) {
    const t = i / 25, turn = i * 2.39996, wide = .44 - .27 * t;
    support.push(new THREE.IcosahedronGeometry(1, 1).scale(.27 - .10 * t, .20, .25 - .09 * t).rotateY(turn)
      .translate(-.10 + .10 * t + wide * Math.cos(turn), .34 + 1.02 * t, -.04 + wide * .8 * Math.sin(turn)));
  }
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    support.push(new THREE.IcosahedronGeometry(1, 1).scale(.35 - .19*t,.26 - .09*t,.31 - .16*t)
      .rotateZ(i * .61).rotateY(i * .93).translate(-.26 + t*.40,.80 + t*.72,-.07 + Math.sin(i*2.17)*.09));
  }
  for(const [x,y,z] of [[-.49,1.53,-.13],[-.46,1.64,-.12],[-.40,1.73,-.12],[-.34,1.74,-.10],[-.29,1.64,-.06]]) {
    support.push(limb([-.24,1.07,-.1],[x,y,z],.092,.026));
  }
  add('Hank Gathers · cast bronze support', mergeBuildingSolids(support), patina);
  const shorts = foldedVolume([
    [.10,2.23,.017,.12,.14],[.08,2.28,.036,.245,.157],
    [.06,2.44,.059,.232,.154],[.02,2.55,.08,.187,.137],
  ], 20, .095);
  const jersey = foldedVolume([
    [.02,2.54,.08,.193,.147], [-.02,2.66,.067,.222,.145],
    [-.079,2.84,.033,.224,.135], [-.106,2.96,.012,.252,.139],
    [-.123,3.05,-.022,.193,.12],[-.136,3.085,-.026,.103,.085],
  ], 22, .104);
  add('Hank Gathers · draped jersey and shorts', mergeBuildingSolids([shorts, jersey]), uniform);
  const pieces = [
    limb([-.135,3.02,-.03],[-.18,3.14,-.046],.086,.058),
    round([-.187,3.191,-.033],[.087,.107,.090]),
    round([-.182,3.191,.049],[.031,.030,.037]),
    limb([-.314,2.965,.035],[-.465,2.778,.10],.073,.057),
    limb([-.465,2.778,.10],[-.648,2.772,.158],.059,.05),
    limb([-.648,2.772,.158],[-.743,2.93,.219],.049,.039),
    round([-.766,2.939,.225],[.058,.047,.056]),
    limb([.077,2.984,.027],[.295,3.149,.083],.082,.053),
    limb([.295,3.149,.083],[.240,3.296,.141],.056,.048),
    limb([.24,3.296,.141],[.084,3.414,.171],.048,.030),
    round([.063,3.433,.174],[.055,.038,.031]),
  ];
  for (const offset of [-.11,.12]) {
    const hip = [.096+offset, 2.30, .067];
    const knee = [.079+offset, 1.99, .103];
    const ankle = [.023+offset, 1.57, -.015];
    pieces.push(limb(hip,knee,.097,.069), round(knee,[.075,.093,.087]), limb(knee,ankle,.071,.044),
      round([ankle[0],1.514,.015],[.075,.105,.095]));
  }
  add('Hank Gathers · leaping figure', mergeBuildingSolids(pieces), bronze);
  const ball = [-.797, 3.019, .233];
  add('Hank Gathers · basketball', round(ball,[.131,.131,.131]), uniform);
  add('Hank Gathers · cast basketball seams', mergeBuildingSolids([
    new THREE.TorusGeometry(.132,.0037,6,26).rotateY(.38).translate(...ball),
    new THREE.TorusGeometry(.132,.0037,6,26).rotateX(.83).rotateY(-.3).translate(...ball),
  ]), bronze);
  if (typeof document !== 'undefined') {
    const jerseyNumber = signLettering(['44'], .164, .13,{ color: '#a18a6e' });
    jerseyNumber.position.set(-.072,2.829,.188);
    jerseyNumber.rotation.z = .19;
    root.add(jerseyNumber);
  }
  root.scale.setScalar(1.2);      // the raised hand is 4.3 m over the court
  return root;
}

export function buildNineMuses(entry, terrain) {
  const { root, add } = install(entry, terrain);
  const cast = finish(0x596e69, .59, .42);
  const hair = finish(0x4e5d56, .64, .41);
  const colors = [0x8d7454, 0xae8550, 0x6d6058, 0xc39b57, 0x98734e, 0x746350];
  const ribs = colors.map(() => []);
  // Individually staggered vertical stone courses are visible below the bronze.
  for (let i = 0; i < 28; i++) {
    const angle = i * Math.PI / 14;
    const ripple = .027 * Math.sin(i * 4.38);
    const rock = new THREE.DodecahedronGeometry(1).scale(.16, .365, .16)
      .rotateY(-angle).translate(1.27 * Math.cos(angle), .33 + ripple, .44 * Math.sin(angle));
    ribs[i % ribs.length].push(rock);
  }
  add('The Nine Muses · oval stone core', new THREE.CylinderGeometry(1, 1, .60, 24)
    .scale(1.34, 1, .49).translate(0, .30, 0), finish(0x76604a, .96), true);
  add('The Nine Muses · stone cap', new THREE.CylinderGeometry(1, 1, .058, 24)
    .scale(1.33, 1, .488).translate(0,.635,0), finish(0x726449,.94));
  for (const [i, pieces] of ribs.entries()) {
    add('The Nine Muses · stone column faces', mergeBuildingSolids(pieces), finish(colors[i], .94));
  }

  const poses = [
    [-1.09, .07, 1.29, -.26, -.10, .98], [-.85, -.09, 1.31, 2.48, .02, .66],
    [-.59, .11, 1.31, .52, -.06, .77], [-.31, -.10, 1.30, 3.02, .08, .75],
    [.01, .09, 1.37, 1.21, -.07, .82], [.30, -.09, 1.33, -2.74, .06, .85],
    [.59, .10, 1.36, -.45, -.02, .68], [.87, -.06, 1.33, 1.39, .07, .95],
    [1.12, .02, 1.29, -2.46, -.08, .73],
  ];
  const bodies = [], crowns = [];
  for (const [i, [x, z, height, angle, lean, handY]] of poses.entries()) {
    const robe = foldedVolume([
      [0, .025, 0, .16, .10], [lean*.24, .21, .015, .15, .10],
      [lean*.45, .49, .026, .138, .092], [lean*.64, .66, .024, .118, .093],
      [lean*.80, .85, .015, .151, .10], [lean, 1.01, -.014, .16, .094],
      [lean, 1.07, -.024, .064, .055],
    ], 26, .16);
    const shoulder = [lean+.123, .999, .012];
    const elbow = [lean+.172, .84, .074];
    const hand = [i % 3 === 1 ? lean-.11 : lean+.015, handY, .135];
    const other = [lean-.14, .87 + (i % 3)*.04, .074];
    const figure = [robe, limb(shoulder, elbow, .054, .046), limb(elbow, hand, .044, .029),
      round(hand, [.033, .044, .027]), limb([lean-.128, 1.004, .003], other, .054, .035),
      limb(other, [lean-.102, .66 + (i % 3)*.035, .123], .034, .024),
      limb([lean, 1.01, -.022], [lean, 1.141, .017], .058, .041),
      round([lean, 1.178, .011], [.068, .087, .066]),
      round([lean-.002, 1.174, .073], [.022, .022, .021]),
      round([-.056, .043, .071], [.048, .034, .079]),
    ];
    if (i === 2 || i === 6) {
      figure.push(box([lean+.013,.79,.148],[.16,.107,.032]).rotateZ(-.12));
    }
    const t = height / 1.26;
    const pose = (part) => part.scale(1, t, 1).rotateY(angle).translate(x, .645, z);
    bodies.push(...figure.map(pose));
    crowns.push(pose(round([lean, 1.221, -.005], [.072, .059, .069])),
      pose(round([lean + .026, 1.193 + (i % 3)*.021, -.067], [.047, .047, .046])));
  }
  add('The Nine Muses · nine draped bronze figures', mergeBuildingSolids(bodies), cast);
  add('The Nine Muses · hair and knots', mergeBuildingSolids(crowns), hair);
  return root;
}

export function buildUtVitamHabeant(entry, terrain) {
  const { root, add } = install(entry, terrain);
  const dark = finish(0x4e7b6c, .81, .26);
  const cast = finish(0x84a896, .65, .33);
  const shadow = finish(0x345a4f, .73, .38);
  add('Ut Vitam Habeant · bronze relief panel', box([0, 1.37, .028], [1.42, 1.60, .065]), dark);
  const figures = [];
  for (const [x, y, lean, scale, depth] of [[-.41,.68,.05,1,.11],[-.06,.71,.07,.86,.10],[.34,.66,-.055,1,.14],[-.14,.61,.055,.52,.18]]) {
    const form = foldedVolume([
      [x,y,depth,.15,.048],[x,y+.39*scale,depth,.153*scale,.083],
      [x+lean,y+.72*scale,depth,.173*scale,.083],[x+lean,y+.91*scale,depth,.10*scale,.060],
    ], 20, .16);
    const face = [x+lean,y+1.032*scale,depth+.036];
    const elbow = [x-.14*scale,y+.58*scale,depth+.049];
    const palm = [x+.075*scale,y+.47*scale,depth+.116];
    figures.push(form, round(face,[.089*scale,.12*scale,.059]),
      round([face[0]+.012,face[1]-.016,face[2]+.058],[.027*scale,.025*scale,.026]),
      limb([x+lean-.125*scale,y+.79*scale,depth],elbow,.066*scale,.053*scale),
      limb(elbow,palm,.053*scale,.032*scale), round(palm,[.043*scale,.029,.032]));
    if (x > .30) {
      figures.push(round([face[0],face[1]+.055,depth+.012],[.123,.154,.072]),
        limb([x+lean+.063,y+1.013,depth+.020],[x+.16,y+.60,depth+.032],.064,.084));
    }
  }
  add('Ut Vitam Habeant · bronze figures', mergeBuildingSolids(figures), cast);
  const carving = [];
  for (const x of [-.22, -.055, .105, .265]) {
    const arch = new THREE.TorusGeometry(.056, .012, 6, 11, Math.PI).translate(x, 1.91, .067);
    carving.push(arch, box([x-.056,1.845,.067],[.020,.126,.028]), box([x+.056,1.845,.067],[.020,.126,.028]));
  }
  const trunk = new THREE.CatmullRomCurve3([[-.56,.62,.083],[-.60,1.19,.084],[-.58,1.68,.12],[-.64,2.09,.08]].map(vector));
  carving.push(new THREE.TubeGeometry(trunk, 16, .036, 6, false));
  for (let i = 0; i < 11; i++) {
    const y = 1.81 + Math.sin(i*2.22)*.16, x = -.57 + Math.cos(i*2.22)*.12;
    carving.push(round([x,y,.089],[.047,.032,.022]).rotateY(.15));
  }
  add('Ut Vitam Habeant · arch and tree carving', mergeBuildingSolids(carving), shadow);
  return root;
}

export function buildSheaVirginMary(entry, terrain) {
  const { root, add, plaque } = install(entry, terrain);
  const cast = finish(0x879684, .73, .29);
  const shade = finish(0x465947, .81, .40);
  const granite = finish(0xb3a690, .94);
  add('Virgin Mary · granite plinth', box([0,.172,0],[.67,.344,.57]), granite, true);
  add('Virgin Mary · top slab', box([0,.35,0],[.57,.041,.49]), granite);
  plaque(['VIRGIN MARY','VICTOR SALMONES'],[0,.149,.291],.34,.146, -.12);
  const robe=foldedVolume([
    [0,.373,0,.208,.148], [.008,.51,-.016,.168,.14], [.013,.78,-.039,.133,.12],
    [.023,1.08,-.067,.110,.096], [.026,1.35,-.051,.145,.116], [.026,1.60,-.027,.15,.107],
    [.016,1.73,.004,.115,.109], [0,1.832,.019,.072,.079], [0,1.872,.018,.019,.023],
  ], 22, .13);
  add('Virgin Mary · tall hooded mantle', robe, cast);
  add('Virgin Mary · downturned face and fold', mergeBuildingSolids([
    round([.004,1.716,.100],[.070,.075,.041]), round([.007,1.694,.138],[.028,.023,.027]),
    limb([.125,1.325,.028],[.083,1.098,.094],.044,.050),
    limb([-.094,1.32,.044],[.034,1.02,.150],.051,.030),
    round([.04,1.015,.175],[.044,.058,.035]),
  ]), shade);
  add('Virgin Mary · child in front of the robe', mergeBuildingSolids([
    round([-.017,.987,.166],[.069,.087,.055]), round([-.012,.833,.158],[.063,.114,.058]),
    limb([-.047,.751,.171],[-.052,.487,.152],.038,.026),
    limb([.023,.754,.173],[.038,.501,.177],.036,.021),
    limb([-.06,.865,.157],[-.085,.706,.170],.026,.019),
    limb([.041,.882,.173],[.066,.738,.181],.024,.019),
    round([-.050,.452,.169],[.042,.028,.064]), round([.034,.480,.192],[.039,.027,.058]),
  ]), cast);
  return root;
}
