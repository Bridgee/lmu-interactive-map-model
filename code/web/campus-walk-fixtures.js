import * as THREE from './vendor/three/three.module.min.js';

// Compatibility register for site modules predating explicit walk flags.
// Limit these rules to physical parts. Trim, paint, planting and overhead
// facade details should never become solid just because of a large bounding box.
const tread = /(?:solid concrete|external steel stair|individual granite stair|service stair|north entry|exterior stair|exterior) tread$/i;
const barrier = /(?:East Annexes · mesh screening|opaque exterior equipment screen|existing perimeter wall|garage terrace retaining wall|Rosecrans retaining wall|retaining wall behind the fountain|fixed entry bollard|protection bollard|square bollard|blue bollard|wood verge rail post|pale yellow workshop barrier|steel railing post|stair guardrail post|handrail post)$/i;
const solid = /(?:timber bench|concrete garden bench|path-side bench|concrete seat wall|outdoor table top|courtyard timber seat slat)$/i;
const guard = /(?:handrail|stair rail|side ramp rail|center rail|landing guardrail|sloped guardrail|West mesh guardrail rail|side-wall rail|Rosecrans guard rail|timber verge rail|horizontal platform rail|low platform rail)$/i;

// Thin bars fall between the walker's height probes. Keep each bar's sloped
// axis and add a short vertical curtain under it, never an axis-aligned box
// spanning a whole staircase or blocking the passage below a balcony.
function curtain(mesh, material) {
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const middle = box.getCenter(new THREE.Vector3());
  const lengths = box.getSize(new THREE.Vector3()).multiply(mesh.getWorldScale(new THREE.Vector3()));
  const axis = ['x','y','z'].sort((a,b)=>lengths[b]-lengths[a])[0];
  const a = middle.clone(), b = middle.clone();
  a[axis] = box.min[axis];
  b[axis] = box.max[axis];
  a.applyMatrix4(mesh.matrixWorld);
  b.applyMatrix4(mesh.matrixWorld);
  if (Math.hypot(b.x-a.x,b.z-a.z)<.12) return null;
  const points=[a,b,a,b,b,a].flatMap(({x,y,z},i)=>[x,y+([0,1,3].includes(i) ? .036 : -.76),z]);
  const plane=new THREE.BufferGeometry();
  plane.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const part=new THREE.Mesh(plane,material);
  part.name=mesh.name+' · rail span';
  part.userData.walkBlocker=true;
  return part;
}

export function registerWalkFixtures(scene) {
  const spans=new THREE.Group();
  spans.visible=false;
  spans.name='Pedestrian rail spans';
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  scene.updateMatrixWorld(true);
  scene.traverse(m=>{
    if(!m.isMesh || m.isInstancedMesh || m.userData.walkBlocker || m.userData.walkSurface) return;
    if(tread.test(m.name)) m.userData.walkStair=m.userData.walkSurface=true;
    else if(solid.test(m.name)) m.userData.walkSolid=m.userData.walkBlocker=true;
    else if(barrier.test(m.name)) m.userData.walkBlocker=true;
    else if(guard.test(m.name)){
      const part=curtain(m,material);
      if(part) spans.add(part);
    }
  });
  scene.add(spans);
}
