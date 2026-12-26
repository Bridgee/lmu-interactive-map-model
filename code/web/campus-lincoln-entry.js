import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

const cube = new THREE.BoxGeometry(1, 1, 1);
const mat = (color, roughness = 0.91) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
const wet = mat(0x778b89, 0.45);
const gray = mat(0x9a978b);
const slab = mat(0xc8bfad);
const paint = mat(0xeeeadd);
const rail = mat(0x575e5e);
const portal = mat(0x434341, 0.96);
const rock = mat(0xffffff);
const dropletTexture = (() => {
  const size=24;
  const pixels=new Uint8Array(size*size*4);
  for (let y=0;y<size;y++) {
    for (let x=0;x<size;x++) {
      const r=Math.hypot(x-size/2+.5,y-size/2+.5)/(size*.49);
      const alpha=Math.round(255 * Math.max(0,1-r*r)**1.62);
      pixels.set([255,255,255,alpha],(y*size+x)*4);
    }
  }
  const texture=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);
  texture.needsUpdate=true;
  return texture;
})();

function addBox(group, finish, x, y, z, w, h, d) {
  const piece = new THREE.Mesh(cube, finish);
  piece.position.set(x, y, z);
  piece.scale.set(w, h, d);
  piece.castShadow = true;
  piece.receiveShadow = true;
  group.add(piece);
  return piece;
}

function drawSurface(group, vertices, finish, name) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, finish);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function buildFountain(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Lincoln Fountain · rock bed and fountain spray';
  const [x, z] = layout.center_xz_m;
  const { radius_m: radius } = layout;
  const elevation = terrain.heightAt(x, z) + 0.34;
  const [nozzleX,nozzleZ] = layout.spray_xz_m ?? [x,z];
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.20, 64), gray);
  bowl.position.set(x, elevation - 0.06, z);
  bowl.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.22, 64).rotateX(-Math.PI / 2), wet);
  floor.position.set(x, elevation + 0.06, z);
  floor.receiveShadow = true;
  group.add(bowl, floor);
  if (layout.stone_coping_m && layout.apron_width_m) {
    const coping = new THREE.Mesh(
      new THREE.RingGeometry(radius - layout.stone_coping_m, radius + 0.12, 64).rotateX(-Math.PI / 2),
      slab,
    );
    coping.name = 'Lincoln Fountain · stone coping';
    coping.position.set(x, elevation + 0.10, z);
    coping.receiveShadow = true;
    group.add(coping);

    const apron = new THREE.RingGeometry(radius + 0.12, radius + layout.apron_width_m, 64).rotateX(-Math.PI / 2);
    const positions = apron.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const px = x + positions.getX(i), pz = z + positions.getZ(i);
      positions.setXYZ(i, px, Math.min(elevation + 0.06, terrain.heightAt(px, pz) + 0.12), pz);
    }
    apron.computeVertexNormals();
    const stoneApron = new THREE.Mesh(apron, gray);
    stoneApron.name = 'Lincoln Fountain · perimeter apron';
    stoneApron.receiveShadow = true;
    group.add(stoneApron);
  }

  const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), rock, 815);
  stones.name = 'Lincoln Fountain stone bed';
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < stones.count; i++) {
    const t = (i + 0.42) / stones.count;
    const distance = Math.sqrt(t) * (radius - 0.28);
    const angle = i * goldenAngle;
    const xx=x+distance*Math.cos(angle),zz=z+distance*Math.sin(angle);
    if (Math.hypot(xx-nozzleX,zz-nozzleZ)<1.36) {
      pose.scale.setScalar(0);
      pose.updateMatrix();
      stones.setMatrixAt(i,pose.matrix);
      continue;
    }
    const size = 0.39 + 0.24 * Math.abs(Math.sin(i * 0.67));
    const level = elevation + .16 + .065*Math.sin(i*2.17);
    pose.position.set(xx,level,zz);
    pose.rotation.set(angle * 0.17, angle, angle * 0.52);
    pose.scale.set(size * 1.04, size * 0.62, size * 0.80);
    pose.updateMatrix();
    stones.setMatrixAt(i, pose.matrix);
    const fleck=.5+.5*Math.cos(i*2.486);
    stones.setColorAt(i,color.setHSL(.102+.11*Math.sin(i),.041+.055*fleck,.51+.30*fleck));
  }
  stones.receiveShadow = true;
  group.add(stones);

  const nozzlePad=new THREE.Mesh(new THREE.CircleGeometry(1.25,32).rotateX(-Math.PI/2),slab);
  nozzlePad.name='Lincoln Fountain · pale nozzle bed';
  nozzlePad.position.set(nozzleX,elevation+.18,nozzleZ);
  nozzlePad.receiveShadow=true;
  group.add(nozzlePad);
  if (layout.main_jet_height_m > 0) {
    const spray = fountainJets(nozzleX,elevation+.20,nozzleZ,layout);
    const veil = new THREE.MeshStandardMaterial({
      color:0xd5ebec,transparent:true,opacity:.29,roughness:.53,depthWrite:false,side:THREE.DoubleSide,
    });
    for (const [angle,power] of [[0,1],[.72,.46],[2.4,.40],[4.63,.43]]) {
      const side = power < .9;
      const anchor = side ? 1.13 : 0;
      const height = layout.main_jet_height_m * power;
      const xx = nozzleX+Math.cos(angle)*anchor, zz=nozzleZ+Math.sin(angle)*anchor;
      const stem=new THREE.CatmullRomCurve3([
        new THREE.Vector3(xx,elevation+.34,zz),
        new THREE.Vector3(xx+.14,elevation+height*.46,zz-.13),
        new THREE.Vector3(xx+.29,elevation+height*.87,zz-.22),
      ]);
      const column=new THREE.Mesh(new THREE.TubeGeometry(stem,15,side?.121:.19,9),veil);
      column.name='Lincoln Fountain · pale water column';
      group.add(column);
    }
    group.add(spray);
  }
  return group;
}

function fountainJets(x,y,z,layout) {
  const streams=[];
  const count=2190;
  const coords=new Float32Array(count*3);
  const colors=new Float32Array(count*3);
  const blue=new THREE.Color(0xbcd9df), foam=new THREE.Color(0xf1faf8), tint=new THREE.Color();
  let index=0;
  const g=9.81;
  for (let jet=0;jet<7;jet++) {
    const direction=(jet-1)*Math.PI/3;
    const anchor=jet===0?0:1.14;
    const samples=jet===0?810:230;
    const rise=jet===0?layout.main_jet_height_m:layout.side_jet_height_m*(.69+.13*(jet%3));
    for (let i=0;i<samples;i++) {
      const weight=.72+.28*Math.abs(Math.sin(i*3.717+jet));
      const velocity=Math.sqrt(2*g*rise)*weight;
      const cycle=2*velocity/g;
      const phase=(i*.618033989+jet*.2133)%1;
      const yaw=i*2.399963+jet;
      const dispersion=(.14+.50*Math.abs(Math.sin(i*7.311)))*(jet===0?1:.61);
      streams.push({
        sourceX:x+anchor*Math.cos(direction),sourceZ:z+anchor*Math.sin(direction),velocity,cycle,phase,
        dx:Math.cos(yaw)*dispersion+.09,dz:Math.sin(yaw)*dispersion-.12,
      });
      tint.copy(blue).lerp(foam,.47+.53*Math.abs(Math.cos(i*1.49+jet)));
      tint.toArray(colors,index*3);
      index++;
    }
  }
  const geo=new THREE.BufferGeometry();
  const position=new THREE.BufferAttribute(coords,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',position);
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const points=new THREE.Points(geo,new THREE.PointsMaterial({
    map:dropletTexture,size:.229,transparent:true,opacity:.77,alphaTest:.026,
    depthWrite:false,vertexColors:true,toneMapped:false,
  }));
  points.name='Lincoln Fountain · spray particles';
  points.userData.updateJet=(seconds)=>{
    for (const [i,drop] of streams.entries()) {
      const time=(drop.phase+seconds/drop.cycle)%1*drop.cycle;
      const dispersion=time*(.24+.24*time);
      position.setXYZ(i,drop.sourceX+drop.dx*dispersion,y+drop.velocity*time-g*time*time*.5,drop.sourceZ+drop.dz*dispersion);
    }
    position.needsUpdate=true;
  };
  points.userData.updateJet(3.72);
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(x,y+layout.main_jet_height_m*.5,z),layout.main_jet_height_m+4);
  return points;
}

function buildGraniteApron(group,terrain,layout) {
  const [x,z]=layout.center_xz_m;
  const [inner,outer]=layout.radii_m;
  const [first,last]=layout.arc_degrees.map(THREE.MathUtils.degToRad);
  const stride=(first-last+Math.PI*2)/50;
  const positions=[];
  const ends=(angle,radius)=>{
    const xx=x+radius*Math.sin(angle),zz=z-radius*Math.cos(angle);
    return [xx,terrain.heightAt(xx,zz)+.186,zz];
  };
  for(let i=1;i<=50;i++){
    const a=last+stride*(i-1),b=last+stride*i;
    const p=ends(a,inner),q=ends(a,outer),u=ends(b,inner),v=ends(b,outer);
    positions.push(...p,...q,...u,...u,...q,...v);
  }
  const edge=drawSurface(group,positions,groundMaterial('gravel',0xb6a181),'Lincoln Fountain · stabilized decomposed granite apron');
  setGroundUV(edge.geometry);
}

function directionalSign(group, x, y, z, angle) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 108;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e6dfc8';
  ctx.fillRect(0, 0, 256, 108);
  ctx.fillStyle = '#535046';
  ctx.font = 'bold 29px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('DELIVERIES', 128, 44);
  ctx.font = 'bold 38px Arial';
  ctx.fillText('→', 128, 84);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.77, 0.325),
    new THREE.MeshStandardMaterial({ map, roughness: 0.89 }));
  // Bare back, so the text never shows mirrored
  const back = new THREE.Mesh(panel.geometry, new THREE.MeshStandardMaterial({ color: 0xa9a79e, roughness: .8 }));
  back.rotation.y = Math.PI;
  back.name = 'Deliveries sign · back';
  panel.add(back);
  panel.position.set(x, y, z);
  panel.rotation.y = angle;
  group.add(panel);
}

export function gradeLincolnServiceRamp(ramp, referenceElevation) {
  const { from_xz_m: [a, b], to_xz_m: [c, d], width_m: width } = ramp;
  const length = Math.hypot(c - a, d - b);
  const ux = (c - a) / length, uz = (d - b) / length;
  return (x, z, ground) => {
    const east = x - a, south = z - b;
    const along = east * ux + south * uz;
    const cross = Math.abs(east * uz - south * ux);
    const blend = (1 - THREE.MathUtils.smoothstep(cross, width / 2 + 0.46, width / 2 + 2.7))
      * THREE.MathUtils.smoothstep(along, -2.0, 1.4) * (1 - THREE.MathUtils.smoothstep(along, length + 2.1, length + 6.4));
    if (!blend) return ground;
    const t = THREE.MathUtils.clamp(along / length, 0, 1);
    const floor = THREE.MathUtils.lerp(ramp.approach_elevation_m, ramp.portal_floor_elevation_m, t) - referenceElevation;
    return THREE.MathUtils.lerp(ground, floor, blend);
  };
}

export function buildLincolnEntry(terrain, layout, signs, roadMarkings) {
  const group = new THREE.Group();
  group.name = 'Lincoln Blvd approach · fountain, service ramp and walking edges';
  group.add(buildFountain(terrain, layout.fountain));
  if (layout.granite_apron) buildGraniteApron(group,terrain,layout.granite_apron);
  const { from_xz_m: [x, z], to_xz_m: [u, v], width_m: width, portal_clear_height_m: clear } = layout.service_ramp;
  const dx = u - x;
  const dz = v - z;
  const length = Math.hypot(dx, dz);
  const normalX = dz / length;
  const normalZ = -dx / length;
  const paving = [];
  drapedStrip(paving, [x, z], [u, v], width, terrain, 0.21);
  drawSurface(group, paving, slab, 'Service driveway concrete surface');
  const grade = terrain.heightAt(u, v);
  const opening = new THREE.Group();
  opening.position.set(u, grade, v);
  opening.rotation.y = Math.atan2(dx, dz);
  addBox(opening, portal, 0, 0.04 + clear / 2, 0, width * 0.87, clear - 0.03, 0.18);
  addBox(opening, gray, 0, clear + 0.38, 0.11, width + 0.70, 0.74, 0.77);
  addBox(opening, slab, -width * 0.47, clear / 2, 0.035, 0.51, clear + 0.13, 0.88);
  addBox(opening, slab, width * 0.47, clear / 2, 0.035, 0.51, clear + 0.13, 0.88);
  group.add(opening);

  for (const side of [-1, 1]) {
    const inset = side * (width / 2 + 0.12);
    let earlier;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const px = x + dx * t + normalX * inset;
      const pz = z + dz * t + normalZ * inset;
      const y = terrain.heightAt(px, pz);
      const wall = 0.24 + t * 1.54;
      const high = y + wall + 0.52;
      addBox(group, rail, px, high - 0.25, pz, 0.058, 0.54, 0.058);
      if (earlier) {
        const [a, b, base, top] = earlier;
        const wallPiece = addBox(group, slab, (a + px) / 2, (base + y) / 2 + wall * 0.48, (b + pz) / 2,
          length / 12 + 0.03, wall, 0.28);
        wallPiece.rotation.y = -Math.atan2(dz, dx);
        const grip = addBox(group, rail, (a + px) / 2, (top + high) / 2, (b + pz) / 2,
          Math.hypot(length / 12, high - top), 0.042, 0.043);
        grip.rotation.y = wallPiece.rotation.y;
        grip.rotateZ(Math.atan2(high - top, length / 12));
      }
      earlier = [px, pz, y, high];
    }
  }
  const entries = [-885.8, 383.35];
  directionalSign(signs, entries[0], terrain.heightAt(...entries) + 0.89, entries[1], -0.85);
  addBox(signs, gray, entries[0] - 0.03, terrain.heightAt(...entries) + 0.37, entries[1], 0.054, 0.74, 0.054);
  const [gx, gz] = layout.access_gate_xz_m;
  const gateY = terrain.heightAt(gx, gz);
  addBox(signs, gray, gx, gateY + 0.48, gz, 0.47, 0.94, 0.37);
  const warning = mat(0xb44739);
  for (let i = 0; i < 12; i++) {
    addBox(signs, i % 3 === 0 ? warning : paint, gx - 0.04, gateY + 0.85 + (i + 0.5) * 0.23,
      gz, 0.082, 0.232, 0.108);
  }
  const markings = [];
  for (const { from_xz_m: a, to_xz_m: b } of layout.crossing_parts) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const distance = Math.hypot(dx, dz);
    const acrossX = dz / distance, acrossZ = -dx / distance;
    for (let i = 0.68; i < distance - 0.36; i += 0.78) {
      const xx = a[0] + dx * i / distance;
      const zz = a[1] + dz * i / distance;
      drapedStrip(markings, [xx - acrossX * 1.46, zz - acrossZ * 1.46],
        [xx + acrossX * 1.46, zz + acrossZ * 1.46], 0.42, terrain, 0.29);
    }
  }
  for (let i = 1; i < layout.service_curb.length; i++) {
    drapedStrip(markings, layout.service_curb[i - 1], layout.service_curb[i], 0.065, terrain, 0.21);
  }
  drawSurface(roadMarkings, markings, paint, 'LMU Drive visitor approach crosswalk marks');
  return group;
}

export function buildLincolnWalk(mappedRoute, terrain, references) {
  const surface = (_way, x, z) => terrain.heightAt(x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mappedRoute, surface);
  const position = new THREE.Vector3();
  return {
    points: mappedRoute.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'lincoln', surface),
    stageAt(metres) {
      if (metres >= length - 0.10) return 'University Hall · LMU Drive sidewalk';
      const { z } = at(metres, position);
      if (z > 378) return 'Lincoln Fountain · campus-side path';
      if (z > 349) return 'LMU Drive · main entrance sidewalk';
      return 'University Hall · lower lawn approach';
    },
  };
}
