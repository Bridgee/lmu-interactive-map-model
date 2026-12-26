import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { mappedStairProfile,buildMappedStairs,walkCornerTriangle } from './campus-stairs.js?v=walk-junctions';
import { drapedStrip } from './campus-terrain.js?v=b6a';

const warmSlab=groundMaterial('concrete',0xc7baa2);
const iron=new THREE.MeshStandardMaterial({color:0x666660,roughness:.61,metalness:.22});

function station(x,z,a,b) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  return THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx**2+dz**2),0,1);
}

function apronProfile(survey, datum) {
  const knots=survey.knots_xzy_m;
  return {
    width:survey.width_m,authoredSurface:true,
    heightAt(x,z) {
      let nearest=Infinity, selected;
      for(let i=1;i<knots.length;i++){
        const a=knots[i-1],b=knots[i];
        const t=station(x,z,a,b);
        const d=(x-THREE.MathUtils.lerp(a[0],b[0],t))**2+(z-THREE.MathUtils.lerp(a[1],b[1],t))**2;
        if(d>=nearest) continue;
        nearest=d;
        selected=THREE.MathUtils.lerp(a[2],b[2],t)-datum;
      }
      return selected;
    },
  };
}

function stairLayout(layout, ways, terrain) {
  const way=ways.get(layout.stair_way);
  if (!way) return null;
  const first=way.centerline_xz_m[0], last=way.centerline_xz_m.at(-1);
  const length=Math.hypot(last[0]-first[0],last[1]-first[1]);
  const point=m=>first.map((p,i)=>THREE.MathUtils.lerp(p,last[i],m/length));
  const [from,to]=layout.steps.map(point);
  const upper=layout.upper_m-terrain.referenceElevation,lower=layout.lower_m-terrain.referenceElevation;
  const base=(x,z)=>THREE.MathUtils.lerp(upper,lower,station(x,z,from,to));
  const stepWay={centerline_xz_m:[from,to],step_count:layout.risers+1};
  const ground={heightAt:(x,z)=>base(x,z)-.25};
  return {first,last,from,to,upper,lower,base,stepWay,ground};
}

export function robertsNorthPavement(layout,ways,terrain) {
  if (!layout) return [];
  const profiles=layout.pavement.map(spec=>[spec.way_id,apronProfile(spec,terrain.referenceElevation)]);
  const stair=stairLayout(layout,ways,terrain);
  if(!stair) return profiles;
  const profile=mappedStairProfile(stair.stepWay,stair.ground);
  // The higher concrete nosing overlaps the next lower tread by 3 cm.
  const overlap=stair.to.map((p,i)=>(p-stair.from[i])*.03/profile.length);
  profiles.push([layout.stair_way,{width:layout.width_m,stairs:true,
    heightAt:(x,z)=>profile.heightAt(x-overlap[0],z-overlap[1])}]);
  return profiles;
}

export function robertsNorthTerrainControls(layout,ways) {
  if(!layout) return [];
  const stair=stairLayout(layout,ways,{referenceElevation:0});
  const [ramp,...other]=layout.pavement;
  const beds=[ramp,...other].map(path=>({...path,collar_m:.64,shoulder_m:.04,
    knots_xzy_m:path.knots_xzy_m.map(([x,z,y])=>[x,z,y-.16])}));
  if (stair) {
    beds.push({width_m:layout.width_m,collar_m:.68,shoulder_m:.045,
      knots_xzy_m:[stair.first,stair.from,stair.to,stair.last].map(p=>[...p,stair.base(...p)-.28])});
  }
  return beds;
}

export function buildRobertsNorthLink(layout,ways,terrain) {
  const group=new THREE.Group();
  group.name='St. Robert’s Hall · northern service-walk steps and landings';
  const stair=layout && stairLayout(layout,ways,terrain);
  if(!stair) return group;
  const {first,last,from,to,upper,lower,stepWay,ground}=stair;
  const treads=buildMappedStairs(stepWay,ground,{label:'St. Robert’s Hall north · compact concrete steps',width_m:layout.width_m});
  group.add(treads);
  function surface(name, positions) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh=new THREE.Mesh(geometry,warmSlab);
    mesh.receiveShadow=true;
    mesh.name=name;
    mesh.userData.walkSurface=true;
    group.add(mesh);
  }
  function strip(name, line, width, profile) {
    const positions = [];
    for (let i = 1; i < line.length; i++) drapedStrip(positions, line[i - 1], line[i], width, profile, 0);
    surface(name, positions);
  }
  for (const [end, stairPoint, height] of [[first, from, upper], [last, to, lower]]) {
    for (const apron of layout.pavement) {
      for (const [corner, adjacent] of [[apron.knots_xzy_m[0], apron.knots_xzy_m[1]],
        [apron.knots_xzy_m.at(-1), apron.knots_xzy_m.at(-2)]]) {
        if (Math.hypot(end[0] - corner[0], end[1] - corner[1]) > .015) continue;
        const join = walkCornerTriangle(adjacent, end, stairPoint, apron.width_m / 2, layout.width_m / 2);
        if (!join.length) continue;
        surface('St. Robert’s Hall north · sidewalk to stair corner', join.flatMap(([x,z]) => [x,height,z]));
      }
    }
  }
  for(const [a,b,y] of [[first,from,upper],[to,last,lower]]){
    strip('St. Robert’s Hall north · concrete stair landing',[a,b],layout.width_m,{heightAt:()=>y});
  }
  for(const spec of layout.pavement){
    strip('St. Robert’s Hall north · graded parallel sidewalk',spec.knots_xzy_m,spec.width_m,
      apronProfile(spec,terrain.referenceElevation));
  }
  const axis=new THREE.Vector3(to[0]-from[0],lower-upper,to[1]-from[1]);
  for(const side of [-1,1]){
    const zOff=side*(layout.width_m/2-.058);
    const rail=new THREE.Mesh(new THREE.BoxGeometry(axis.length()+.21,.045,.043),iron);
    rail.name='St. Robert’s Hall north · short stair rail';
    rail.position.set((from[0]+to[0])/2,(upper+lower)/2+.88,(from[1]+to[1])/2+zOff);
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.clone().normalize());
    rail.castShadow=true;
    group.add(rail);
    for (const [p,at] of [[from,upper],[to,lower]]) {
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.88,8),iron);
      post.name='St. Robert’s Hall north · stair rail post';
      post.position.set(p[0],at+.437,p[1]+zOff);
      post.castShadow=true;
      group.add(post);
    }
  }
  return group;
}
