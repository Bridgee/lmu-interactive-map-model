import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

export function buildChildrensCenterGround(layout, terrain) {
  const group = new THREE.Group();
  group.name = 'Children’s Center · exterior courtyards';
  for (const { name, ring, finish, color } of layout.paving) {
    const surface = tintRing(ring, [], terrain, .116, groundMaterial(finish, color), name);
    setGroundUV(surface.geometry);
    group.add(surface);
  }
  const cloth = new THREE.MeshStandardMaterial({ color:0x526f70, roughness:.98, side:THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color:0x555b55, roughness:.68 });
  const post = new THREE.CylinderGeometry(.058,.061,1,8);
  for (const [index, { corners, heights }] of layout.shade.entries()) {
    const edge = [];
    for (let i = 0; i < corners.length; i++) {
      const [x,z] = corners[i], y = terrain.heightAt(x,z), height = heights[i];
      edge.push([x,y+height,z]);
      const leg = new THREE.Mesh(post, metal);
      leg.name='Children’s Center · shade post';
      leg.position.set(x,y+height/2,z);
      leg.scale.y=height;
      leg.castShadow=true;
      group.add(leg);
    }
    const middle=edge.reduce((sum,p)=>sum.add(new THREE.Vector3(...p)),new THREE.Vector3()).multiplyScalar(.25);
    middle.y-=.19;
    const faces=[];
    for (let i=0; i<edge.length; i++) faces.push(...edge[i],...middle.toArray(),...edge[(i+1)%edge.length]);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));
    geometry.computeVertexNormals();
    const shade=new THREE.Mesh(geometry,cloth);
    shade.name='Children’s Center · shade cloth '+(index+1);
    shade.castShadow=true;
    group.add(shade);
  }
  return group;
}
