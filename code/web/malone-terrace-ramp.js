import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

const pavement = groundMaterial('concrete', 0xcfc5b1);
const stucco = new THREE.MeshStandardMaterial({ color: 0xd9d1c4, roughness: .94 });
const rail = new THREE.MeshStandardMaterial({ color: 0xb8bab1, roughness: .68, metalness: .18 });
const seam = new THREE.MeshStandardMaterial({ color: 0xa79b86, roughness: .97 });
const bed = groundMaterial('asphalt', 0x6a5e4c);
const foliage = [0x536247,0x6b7552,0x596942].map(color => new THREE.MeshStandardMaterial({ color, roughness: .94 }));
const box = new THREE.BoxGeometry();
const blade = new THREE.ConeGeometry(.1, .66, 4);

function beam(group, name, material, a, b, width, height) {
  const [start, end] = [a, b].map(coords => new THREE.Vector3(...coords));
  const axis = end.clone().sub(start);
  const mesh = new THREE.Mesh(box, material);
  mesh.name = name;
  mesh.position.copy(start).lerp(end, .5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.clone().normalize());
  mesh.scale.set(axis.length()+.025,height,width);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

export function maloneTerraceRampProfile(terrain, layout) {
  const knots=layout.controls[0].knots_xzy_m;
  const segments=knots.slice(1).map(([x,z,y],i)=>{
    const [ax,az,ay]=knots[i];
    const dx=x-ax,dz=z-az;
    return {ax,az,ay,dx,dz,rise:y-ay,lengthSquared:dx*dx+dz*dz};
  });
  const elevation=layout.paving_lift_m-terrain.referenceElevation;
  return {
    width:layout.width_m,authoredSurface:true,
    heightAt(x,z){
      let distance=Infinity, floor;
      for(const {ax,az,ay,dx,dz,rise,lengthSquared} of segments){
        const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/lengthSquared,0,1);
        const squared=(x-ax-t*dx)**2+(z-az-t*dz)**2;
        if(squared>=distance) continue;
        distance=squared;
        floor=ay+t*rise;
      }
      return floor+elevation;
    },
  };
}

export function buildMaloneTerraceRamp(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Malone · Regents Terrace garden ramps';
  const deck = layout.width_m;
  const height = maloneTerraceRampProfile(terrain,layout);
  const at = ([x,z],offset=0) => [x,height.heightAt(x,z)+offset,z];

  function strip(name, material, from, to, width, offset=0) {
    const positions=[];
    drapedStrip(positions,from,to,width,height,() => offset);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const surface=new THREE.Mesh(geometry,material);
    surface.name=name;
    surface.receiveShadow=true;
    surface.userData.walkSurface=material===pavement;
    group.add(surface);
  }
  const points=layout.turns_xz_m;
  for (const [i,b] of points.slice(1).entries()) {
    const a=points[i];
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
    const perpendicular=[dz/length,-dx/length];
    strip('Malone · scored concrete garden ramp',pavement,a,b,deck);
    for(let distance=1.56;distance<length-.60;distance+=1.56){
      const p=a.map((v,j)=>v+(b[j]-v)*distance/length);
      const ends=[-1,1].map(side=>p.map((v,j)=>v+side*perpendicular[j]*deck*.483));
      strip('Malone · ramp control joint',seam,ends[0],ends[1],.021,.012);
    }
  }
  for (const [x,z] of points.slice(1,-1)) {
    const half=deck*.494;
    strip('Malone · garden ramp turn landing',pavement,[x-half,z],[x+half,z],deck,.006);
  }
  for(const {line_xz_m:[a,b], height_m:wallHeight, rail:hasRail} of layout.wall_runs){
    const span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const count=Math.ceil(span/2.2);
    const wallPoint=t=>a.map((v,j)=>THREE.MathUtils.lerp(v,b[j],t));
    for(let i=0;i<count;i++){
      const [start,end]=[wallPoint(i/count),wallPoint((i+1)/count)];
      const wall=beam(group,'Malone · pale garden-ramp retaining wall',stucco,
        at(start,wallHeight/2-.14),at(end,wallHeight/2-.14),.24,wallHeight+.28);
      wall.userData.walkBlocker=true;
      if(hasRail){
        beam(group,'Malone · garden-ramp handrail',rail,at(start,.94),at(end,.94),.035,.044);
        const p=wallPoint((i+.30)/count);
        const [x,y,z]=at(p);
        const post=new THREE.Mesh(box,rail);
        post.name='Malone · garden-ramp rail post';
        post.position.set(x,y+(wallHeight+.94)/2,z);
        post.scale.set(.038,.94-wallHeight,.038);
        post.castShadow=true;
        group.add(post);
      }
    }
  }
  for(const {from_xz_m:a,to_xz_m:b,width_m:width} of layout.plant_beds){
    strip('Malone · raised garden mulch',bed,a,b,width,.04);
    for(let i=0;i<7;i++){
      const t=(i+.59)/7;
      const x=THREE.MathUtils.lerp(a[0],b[0],t);
      const z=THREE.MathUtils.lerp(a[1],b[1],t)+.26*Math.sin(i*2);
      const y=terrain.heightAt(x,z)+.21;
      for(let leaf=0;leaf<9;leaf++){
        const angle=leaf*2.399+i*.31;
        const p=new THREE.Mesh(blade,foliage[(i+leaf)%foliage.length]);
        const sway=.14+.095*(leaf%4);
        p.name='Malone · strap-leaf planter foliage';
        p.position.set(x+sway*Math.cos(angle),y+.23,z+sway*Math.sin(angle));
        p.rotation.set(.75*Math.sin(angle),0,-.75*Math.cos(angle),'YXZ');
        p.scale.set(.82, .62+(leaf%4)*.14, .65);
        p.castShadow=p.receiveShadow=true;
        group.add(p);
      }
    }
  }
  return group;
}
