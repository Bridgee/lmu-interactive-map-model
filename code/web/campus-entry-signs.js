import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js';
import { signLettering } from './campus-sign-lettering.js';
import { tintRing } from './campus-fields.js';
import { addTrees } from './landscape.js?v=street-survey-2';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

const cube = new THREE.BoxGeometry(1, 1, 1);
const finish = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const lightConcrete = finish(0xcac4b7);
const stone = finish(0xbcb29b);
const cap = finish(0xdbd1b9);
const rib = finish(0xf0ece0, .85);
const wallCore = finish(0xccd1cf, .91);
const grasses = new THREE.MeshStandardMaterial({color:0x869157,roughness:.98,side:THREE.DoubleSide});
const glass = finish(0x424f5b, 0.48);
const grass = finish(0x777950);
const white = finish(0xe7e0d1);
const curbRed = finish(0xa25b50);
const ochre = finish(0xd1a843);

function box(parent, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function surface(parent, material, vertices, name) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = name;
  parent.add(mesh);
}

function archFrame(terrain, [x,z], radius) {
  return (angle, outset=0) => {
    const xx=x+(radius+outset)*Math.sin(angle);
    const zz=z-(radius+outset)*Math.cos(angle);
    return [xx,terrain.heightAt(xx,zz),zz];
  };
}

function curvedLettering(signs, layout, at, width, height, text, crest) {
  const main = signLettering(text,width,height,{color:'#2379ad',crest,luminous:true});
  main.material.side = THREE.DoubleSide;
  main.material.alphaTest = .12;
  main.material.userData.nightGlow = true;
  main.name = crest ? 'Lincoln north · LMU and shield' : 'Lincoln fountain · Loyola Marymount University lettering';
  const middle = THREE.MathUtils.degToRad(layout.logo_heading_degrees);
  const span = width / (layout.radius_m + layout.width_m/2 + .29);
  const signY = at(middle)[1] + layout.height_m * .55;
  const geometry = new THREE.PlaneGeometry(1,1,Math.max(16,Math.ceil(width/.32)),1);
  const points = geometry.attributes.position;
  function placed(depth) {
    const skin=geometry.clone();
    for (let i=0;i<points.count;i++) {
      const t=points.getX(i);
      const [x,,z]=at(middle - span*t,depth);
      skin.attributes.position.setXYZ(i,x,signY+points.getY(i)*height,z);
    }
    skin.computeVertexNormals();
    return skin;
  }
  const extrusion = layout.width_m/2 + .225;
  main.geometry.dispose();
  main.geometry = placed(extrusion+.095);
  main.material.depthWrite = true;
  const reverse = new THREE.Mesh(placed(extrusion), main.material.clone());
  reverse.material.color.setHex(0x42647c);
  reverse.material.emissiveIntensity = 0;
  reverse.material.userData.nightGlow = false;
  reverse.name = `${main.name} · back layer`;
  geometry.dispose();
  signs.add(reverse,main);
}

function ribbedMonument(terrain, layout, signs) {
  const group = new THREE.Group();
  const south=Boolean(layout.lettering);
  group.name = south ? 'Lincoln south · fountain wall' : 'Lincoln north · west monument wall';
  const { height_m: height, width_m: width, radius_m: radius } = layout;
  const [start, end] = layout.arc_degrees.map(THREE.MathUtils.degToRad);
  const arcLength = (end - start) * radius;
  const panels = Math.ceil(arcLength / .78);
  const at=archFrame(terrain,layout.center_xz_m,radius);
  for (let i = 0; i < panels; i++) {
    const angle = start + (i + 0.5) / panels * (end - start);
    const [x,ground,z] = at(angle);
    const mesh = box(group,wallCore,x,ground+height*.49,z,arcLength/panels+.033,height+.045,width);
    mesh.rotation.y = -angle;
    const capstone = box(group,lightConcrete,x,ground+height-.045,z,arcLength/panels+.049,.108,width+.06);
    capstone.rotation.y = -angle;
  }
  const spacing = south ? .315 : .266;
  const count = Math.ceil(arcLength / spacing);
  const ribs = new THREE.InstancedMesh(cube,rib,count);
  ribs.name=south ? 'Lincoln south · white vertical ribs' : 'Lincoln north · white vertical ribs';
  const pose=new THREE.Object3D();
  for (let i=0;i<count;i++) {
    const angle=start+(i+.5)/count*(end-start);
    const [x,ground,z]=at(angle,width*.5+.09);
    pose.position.set(x,ground+height*.54,z);
    pose.rotation.y=-angle;
    pose.scale.set(south?.124:.086,height-.13,.249);
    pose.updateMatrix();
    ribs.setMatrixAt(i,pose.matrix);
  }
  ribs.castShadow = ribs.receiveShadow = true;
  group.add(ribs);
  if (layout.logo_heading_degrees !== undefined) {
    const text=layout.lettering ?? 'LMU';
    curvedLettering(signs,layout,at,layout.label_width_m ?? 3.9,layout.label_height_m ?? 1.03,text,!south);
  } else {
    group.name = 'Lincoln north · east return monument wall';
  }
  const apron=[];
  for (let i=1;i<=panels;i++) {
    const a=start+(i-1)/panels*(end-start),b=start+i/panels*(end-start);
    const [x,,z]=at(a,width*.5+.33),[u,,v]=at(b,width*.5+.33);
    drapedStrip(apron,[x,z],[u,v],.66,terrain,.133);
  }
  surface(group,lightConcrete,apron,'Lincoln monument · pale apron rim');
  return group;
}

function lincolnPlanting(terrain,layout) {
  const group = new THREE.Group();
  group.name='Lincoln monuments · palms and drought-tolerant planting';
  const soil=groundMaterial('soil',0x9c8d6e);
  const bed=tintRing(layout.mulch_north,[],terrain,.089,soil,'Lincoln north · pale mulch under palm grove');
  setGroundUV(bed.geometry);
  group.add(bed);
  addTrees(group,layout.palms.map(([x,z,height,radius])=>({
    xz_m:[x,z],height_m:height,radius_m:radius,form:'palm',ground_m:terrain.heightAt(x,z),
  })),finish(0x758753));
  const leaves=[];
  for (const line of layout.grass_lines) {
    for (let i=1;i<line.length;i++) {
      const [[a,b],[c,d]]=[line[i-1],line[i]];
      const count=Math.round(Math.hypot(c-a,d-b)/.75);
      for (let j=0;j<count;j++) {
        const t=(j+.5)/count, offset=Math.sin(j*3.91+i)*.36;
        const x=THREE.MathUtils.lerp(a,c,t)+offset;
        const z=THREE.MathUtils.lerp(b,d,t)+Math.cos(j*3.4+i)*.29;
        const ground=terrain.heightAt(x,z)+.13;
        for (let blade=0;blade<17;blade++) {
          const angle=blade*2.399963+i;
          const cx=Math.cos(angle),cz=Math.sin(angle), width=.025;
          const spread=.23+.17*Math.abs(Math.cos(blade*3.4+j));
          const height=.22+.37*Math.abs(Math.sin(blade*3.7+j*i));
          const joint=[x+cx*spread*.48,ground+height,z+cz*spread*.48];
          const tip=[x+cx*spread,ground+height*.75,z+cz*spread];
          leaves.push(x+cz*width,ground,z-cx*width,x-cz*width,ground,z+cx*width,...joint,
            ...joint,x-cz*width,ground,z+cx*width,...tip);
        }
      }
    }
  }
  surface(group,grasses,leaves,'Lincoln monument · staggered bunchgrass blades');
  return group;
}

function crossings(terrain, lines, roadMarkings) {
  const stripes = [];
  for (const [[x, z], [u, v]] of lines) {
    const distance = Math.hypot(u - x, v - z);
    const dx = (u - x) / distance, dz = (v - z) / distance;
    for (let i = 0.34; i < distance - 0.48; i += 0.86) {
      drapedStrip(stripes, [x + dx * i, z + dz * i], [x + dx * (i + 0.42), z + dz * (i + 0.42)],
        2.65, terrain, 0.246);
    }
  }
  surface(roadMarkings, white, stripes, 'Loyola Boulevard at W 80th · observed zebra crossings');
}

function walledGate(terrain, layout, signs, roadMarkings) {
  const group = new THREE.Group();
  group.name = 'Loyola Boulevard at W 80th · entry walls, booth, and curb ramps';
  for (const { line_xz_m: line, height_m: height } of layout.walls) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = line[i - 1], [c, d] = line[i];
      const x = (a + c) / 2, z = (b + d) / 2;
      const y = terrain.heightAt(x, z);
      const span = Math.hypot(c - a, d - b);
      const heading = -Math.atan2(d - b, c - a);
      box(group, stone, x, y + height * 0.43, z, span + 0.1, height * 1.14, 0.43).rotation.y = heading;
      box(group, cap, x, y + height + 0.052, z, span + 0.15, 0.104, 0.51).rotation.y = heading;
    }
  }
  const { xz_m: [x, z], heading_degrees: heading } = layout.wall_sign;
  const sign = signLettering(['LOYOLA MARYMOUNT', 'UNIVERSITY'], 5.2, 0.64, { color: '#595248', serif: true });
  sign.name = 'Loyola Boulevard entry · provisional school name';
  sign.position.set(x, terrain.heightAt(x, z) + 0.77, z);
  sign.rotation.y = Math.PI - THREE.MathUtils.degToRad(heading);
  signs.add(sign);

  const [bx, bz] = layout.booth_xz_m;
  const booth = new THREE.Group();
  const ground = terrain.heightAt(bx, bz);
  booth.position.set(bx, ground + 0.13, bz);
  booth.name = 'Loyola Boulevard · median booth';
  box(booth, lightConcrete, 0, 0.59, 0, 2.16, 1.18, 3.05);
  box(booth, glass, 0, 1.80, 0, 2.04, 1.28, 2.92);
  for (const dx of [-1.02, 1.02]) {
    for (const dz of [-1.44, 0, 1.44]) box(booth, white, dx, 1.79, dz, 0.11, 1.34, 0.12);
  }
  box(booth, lightConcrete, 0, 2.55, 0, 2.45, 0.28, 3.42);
  group.add(booth);
  const median = [];
  drapedStrip(median, layout.median_xz_m[0], layout.median_xz_m[1], 2.34, terrain, 0.143);
  surface(group, grass, median, 'Loyola Boulevard · planted median');
  const redEdge = [];
  const tactile = [];
  for (const { ramp_xz_m: point, red_curb_xz_m: [a, b] } of layout.curb_ramps) {
    drapedStrip(tactile, [point[0] - 0.6, point[1]], [point[0] + 0.6, point[1]], 0.50, terrain, 0.23);
    drapedStrip(redEdge, a, b, 0.12, terrain, 0.195);
  }
  surface(group, ochre, tactile, 'Loyola Boulevard · warning pads at two curb ramps');
  surface(roadMarkings, curbRed, redEdge, 'Loyola Boulevard · red painted curb');
  crossings(terrain, layout.crossings_xz_m, roadMarkings);
  return group;
}

export function buildEntrySigns(terrain, layout, signs, roadMarkings, vegetation) {
  const group = new THREE.Group();
  group.add(ribbedMonument(terrain, layout.lincoln_north, signs));
  if (layout.lincoln_north.extra_wall) group.add(ribbedMonument(terrain, layout.lincoln_north.extra_wall, signs));
  if (layout.lincoln_south) group.add(ribbedMonument(terrain,layout.lincoln_south,signs));
  if (layout.lincoln_planting) (vegetation ?? group).add(lincolnPlanting(terrain,layout.lincoln_planting));
  group.add(walledGate(terrain, layout.loyola_80th, signs, roadMarkings));
  return group;
}

export function buildLoyolaGateWalk(mapped, terrain, walkHeight, references) {
  const surfaceHeight = (way, x, z) => walkHeight(way, x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mapped, surfaceHeight);
  return {
    points: mapped.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'loyola-gate', surfaceHeight),
    stageAt(metres) {
      if (metres < 76) return 'Loyola Boulevard · W 80th west sidewalk';
      if (metres < 230) return 'Loyola Boulevard · campus-side sidewalk';
      return 'Alumni Mall · approach to flagpoles';
    },
  };
}
