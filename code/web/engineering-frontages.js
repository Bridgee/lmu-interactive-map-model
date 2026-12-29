import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';

const cube = new THREE.BoxGeometry(1, 1, 1);
const wall = new THREE.MeshStandardMaterial({ color: 0xe6e1d5, roughness: .89 });
const reveal = new THREE.MeshStandardMaterial({ color: 0xbebbae, roughness: .93 });
const rail = new THREE.MeshStandardMaterial({ color: 0x4d5150, roughness: .77 });
const glass = new THREE.MeshStandardMaterial({ color: 0x455865, roughness: .48 });
const frame = new THREE.MeshStandardMaterial({ color: 0x696b62, roughness: .69 });
const darkDoor = new THREE.MeshStandardMaterial({ color: 0x41494e, roughness: .73 });

function place(group, name, material, [x,y,z], [w,h,d], yaw = 0) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.rotation.y = yaw;
  mesh.castShadow = h > .12 && material !== glass;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function glazing(group, terrain, label, wallFace) {
  const [a,b] = wallFace.segment_xz_m;
  const dx = b[0]-a[0], dz = b[1]-a[1], span = Math.hypot(dx,dz);
  const nx = -dz/span, nz = dx/span;
  const yaw = -Math.atan2(dz,dx);
  const point = (offset,y,depth) => [a[0]+dx*offset/span+nx*depth,y,a[1]+dz*offset/span+nz*depth];
  for (const [distance,width] of wallFace.bays) {
    const [x,,z] = point(distance,0,.2);
    const grade = terrain.heightAt(x,z);
    for (const [center,height] of wallFace.courses_m) {
      const y = grade + center;
      const piece = (part, material, offset, elevation, depth, dimensions) =>
        place(group, label+' · '+part, material, point(offset,elevation,depth), dimensions, yaw);
      piece('plaster reveal', reveal, distance, y,.043,[width+.15,height+.15,.11]);
      piece('window frame', rail, distance,y,.105,[width+.044,height+.04,.057]);
      piece('blue-grey glazing', glass, distance,y,.139,[width-.074,height-.067,.026]);
      for (const fraction of [-.24,0,.24]) {
        piece('vertical sash',frame,distance+width*fraction,y,.161,[.037,height,.025]);
      }
      for (const fraction of [-.19,.21]) {
        piece('horizontal window member',frame,distance,y+height*fraction,.16,[width,.049,.03]);
      }
      piece('pale window sill',wall,distance,y-height/2-.081,.112,[width+.19,.08,.24]);
    }
  }
  if (wallFace.eave_elevation_m) {
    const height = wallFace.eave_elevation_m - terrain.referenceElevation;
    // Without a measured reach the eave ends 0.39 m in front of the wall
    const reach = wallFace.eave_reach_m ?? .39;
    place(group,label+' · projecting flat eave',wall,point(span/2,height-.10,(reach-.09)/2),[span+.19,.21,reach+.09],yaw);
  }
}

function serviceEntry(group, terrain, spec) {
  const [x,z] = spec.xz_m;
  const grade = terrain.heightAt(x,z+1);
  const rise = spec.rise_m;
  place(group,'Pereira south · metal service door',darkDoor,[x,grade+rise+1.07,z+.042],[.91,2.14,.12]);
  place(group,'Pereira south · service door casing',reveal,[x,grade+rise+2.175,z+.067],[1.02,.071,.14]);
  place(group,'Pereira south · concrete service landing',wall,[x,grade+rise/2,z+.65],[2.38,rise,1.28]);
  const run = .29;
  for (let i=0;i<5;i++) {
    const h=rise*(5-i)/5;
    place(group,'Pereira south · service stair tread',wall,[x+1.19+(i+.5)*run,grade+h/2,z+.65],[run+.015,h,1.28]);
  }
  for (const [i,dx] of [-1.10,0,1.18,2.56].entries()) {
    const floor = grade + (i===3 ? .1 : rise);
    place(group,'Pereira south · guardrail post',rail,[x+dx,floor+.455,z+1.22],[.047,.91,.047]);
  }
  for (const height of [.45,.90]) {
    place(group,'Pereira south · landing guardrail',rail,[x+.025,grade+rise+height,z+1.22],[2.36,.046,.047]);
    place(group,'Pereira south · sloped handrail',rail,[x+1.87,grade+rise/2+height,z+1.22],
      [Math.hypot(1.42,rise),.044,.046]).rotation.z = -Math.atan2(rise,1.42);
  }
}

function addPaving(group, terrain, surfaces) {
  const concrete = groundMaterial('concrete', 0xc9c1b1);
  const seams = new THREE.MeshStandardMaterial({ color:0xa8a196, roughness:.92, side:THREE.DoubleSide });
  for (const { label, centerline_xz_m: line, width_m: width } of surfaces) {
    const paving=[], joints=[];
    for (let i=1;i<line.length;i++) {
      const [a,b]=line.slice(i-1,i+1);
      const dx=b[0]-a[0], dz=b[1]-a[1], span=Math.hypot(dx,dz);
      drapedStrip(paving,a,b,width,terrain,.219);
      for (let q=1.15;q<span-.29;q+=2.31) {
        const x=a[0]+dx*q/span, z=a[1]+dz*q/span;
        const off=(width-.036)/(2*span);
        drapedStrip(joints,[x-dz*off,z+dx*off],[x+dz*off,z-dx*off],.035,terrain,.232);
      }
    }
    for (const [suffix,vertices,finish] of [['',paving,concrete],[' joints',joints,seams]]) {
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geometry.computeVertexNormals();
      setGroundUV(geometry);
      const mesh=new THREE.Mesh(geometry,finish);
      mesh.receiveShadow=true;
      mesh.name=label+suffix;
      group.add(mesh);
    }
  }
}

export function buildEngineeringFrontages(terrain, quad) {
  const group = new THREE.Group();
  group.name = 'Doolan Hall and Pereira Hall · verified exterior faces';
  for (const { label, ...face } of quad.faces) glazing(group, terrain, label, face);
  if (quad.pereira_service) serviceEntry(group, terrain, quad.pereira_service);
  addPaving(group, terrain, quad.paving ?? []);
  return group;
}
