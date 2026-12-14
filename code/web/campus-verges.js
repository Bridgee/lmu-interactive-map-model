// Cross-sections reconstructed from model edges (east/south metres).
// [key, x, z, inward unit vector, half length, crest above terrain].
// These are ground fill, never a new crossing, stair bypass or network edge.
import * as THREE from './vendor/three/three.module.min.js';
import {groundMaterial,setGroundUV} from './campus-ground-material.js';

export const verges = [
  ['mccarthy-court',-509.446,-35.821,-.7302,-.6832,1.45,.105],
  ['facilities-walk',-4.316,77.769,-.9999,-.0123,1.3,.105],
  ['lions-threshold',-133.80,249.964,0,1,1.24,.115],
  ['gersten-apron',-139.88,248.603,-.0064,-1,4.9,.11],
  ['canisius-walk',-407.157,-170.788,.9998,.0178,2.8,.174],
  ['canisius-curb',-405.725,-167.517,-.9998,-.0178,2.5,.17],
  ['hilton-road',-346.45,-185.548,0,1,6.5,.11],
  ['facilities-south',58.666,93.68,-.0113,-.9999,1.65,.11],
  ['facilities-margin',57.67,72.603,.045,.999,1.7,.11],
  ['lot-f',57.085,60.18,0,-1,2,.11],
  ['pereira-garden',11.511,-27.591,.8177,-.5756,1.5,.14],
  ['facilities-north',5.523,64.96,.058,.9983,1.65,.11],
  ['jesuit-sidewalk',-317.116,-226.876,.9401,.3408,1.2,.115],
];

// Bury both toes and taper the ends. The inner toe remains beneath the
// existing finish. Terrain clipping keeps the grade valid across TIN seams.
export function addVergeGrades(scene,terrain) {
  const finish=groundMaterial('gravel',0xa4987f);
  for(const [id,x,z,nx,nz,half,rise] of verges){
    const positions=[];
    const point=(u,v)=>[x+nx*v-nz*u, (rise+.012)*Math.min(1,(half-Math.abs(u))/.58)*
      Math.max(0,1-Math.abs(v)/.72)-.012, z+nz*v+nx*u];
    const along=[-half,-half+.58,half-.58,half];
    for(let i=1;i<along.length;i++)for(const v of [-.72,0]){
      const a=point(along[i-1],v), b=point(along[i],v);
      const c=point(along[i-1],v+.72), d=point(along[i],v+.72);
      for(const face of [[a,b,c],[c,b,d]]){
        if(!terrain.drapeTriangle?.(positions,...face)){
          for(const [u,dy,w] of face)positions.push(u,terrain.heightAt(u,w)+dy,w);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh=new THREE.Mesh(geometry,finish);
    mesh.name='Graded verge · '+id;
    mesh.receiveShadow=true;
    Object.assign(mesh.userData,{walkFinish:true,gradeSupport:true,vergeId:'verge/'+id});
    scene.add(mesh);
  }
}
