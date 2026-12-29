import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { signLettering } from './campus-sign-lettering.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';

const courtDoor = [-25.46,-2.642];
const eastDoor = [3.10,62.28];
// USGS B23 lidar: a ramp along the wall from z 56.5 up to a landing at 46.57 m, 0.75 m above the car aisle beside it.
const eastRamp = { x:[2.95,4.65], z:[56.5,60], end_z:64.4, floor_m:46.57 };
const eastApproach = [[-10.184,46.155],[4.4,46.12],[4.4,56],[3.95,60.1],[3.95,eastDoor[1]]];
const courtApproach = [[-32.328,-1.364],[-28.3,-1.47],[courtDoor[0],-1.8]];

export function addPereiraDoorApproaches(data) {
  const endpoints = data.route_endpoints?.walk;
  if (!endpoints || endpoints.some(({id})=>id==='pereira-court-doors')) return;
  // Both west-facing passages use their original OSM outdoor footways.
  const records = [
    ['pereira-court-doors','Pereira Hall · north court doors',9882139608,
      courtApproach.slice(1)],
    ['pereira-east-doors','Pereira Hall · east double doors',9882139612,
      eastApproach.slice(1)],
  ];
  for (const [id,label,anchor,points] of records) {
    const way=data.highways.find(({osm_node_ids:nodes})=>nodes.includes(anchor));
    if (!way) continue;
    const node='lmu/'+id+'/threshold';
    data.highways.push({
      id:'lmu/'+id+'/approach', name:label, highway:'footway', pedestrian_candidate:true, surface:'concrete',
      width:1.65, centerline_xz_m:[way.centerline_xz_m[way.osm_node_ids.indexOf(anchor)],...points],
      osm_node_ids:[anchor,...points.slice(1).map((_,i)=>'lmu/'+id+'/'+i),node],
      authored_pavement:true, reference_alignment:id==='pereira-east-doors'?['FL-E6']:['PE-QUAD-OFFICIAL'],
    });
    endpoints.push({id,label,node});
  }
}

export function buildPereiraShell(layout, terrain, base, foundation, extrudeFootprint) {
  const at = (absolute) => absolute - terrain.referenceElevation - base;
  const underside = at(layout.underside_elevation_m);
  const canopy = at(layout.canopy_top_elevation_m);
  return mergeBuildingSolids([
    ...layout.solid_parts.map(({ outer_xz_m: ring, holes_xz_m: holes, roof_elevation_m: y }) =>
      extrudeFootprint(ring, holes, at(y) + foundation).translate(0, -foundation, 0)),
    ...[...layout.canopy_parts, ...(layout.south_passage?.canopy_parts ?? [])].map(({ outer_xz_m: ring, holes_xz_m: holes }) =>
      extrudeFootprint(ring, holes, canopy - underside).translate(0, underside, 0)),
  ]);
}

export function buildPereiraPassage(layout, terrain) {
  const group = new THREE.Group();
  group.name = 'Pereira Hall · covered walkway, near-side steps and handrail';
  const at = (absolute) => absolute - terrain.referenceElevation;
  const slab = new THREE.MeshStandardMaterial({ color: 0xc7bfad, roughness: 0.95 });
  const post = new THREE.MeshStandardMaterial({ color: 0x626461, roughness: 0.72 });
  const shade = new THREE.MeshStandardMaterial({ color: 0xa69a81, roughness: 0.95 });
  const plaster = new THREE.MeshStandardMaterial({ color:0xded9c9,roughness:.89 });
  const frame = new THREE.MeshStandardMaterial({ color:0x505552,roughness:.65,metalness:.13 });
  const glass = new THREE.MeshStandardMaterial({ color:0x425c68,roughness:.43,metalness:.14 });
  glass.userData.windowLight = true;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const solid = (material, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const { from_x_m: start, to_x_m: end, edge_z_m: near, end_z_m: far, treads } = layout.stairs;
  const center = (near + far) / 2;
  const bottom = terrain.heightAt(start, center) + 0.17;
  const top = Math.max(bottom + 0.26, terrain.heightAt(end, center) + 0.19);
  for (let i = 0; i < treads; i++) {
    const stepTop = THREE.MathUtils.lerp(bottom, top, (i + 1) / treads);
    const y = (bottom + stepTop - 0.17) / 2;
    const step = solid(slab, THREE.MathUtils.lerp(start, end, (i + 0.5) / treads), y, center,
      (end - start) / treads + 0.01, stepTop - bottom + 0.17, far - near);
    step.name='Pereira west passage · concrete tread';
    step.userData.walkSurface = true;
  }

  const [[x, z], [last, farZ]] = layout.handrail;
  const a = terrain.heightAt(x, z) + 1.03, b = terrain.heightAt(last, farZ) + 1.03;
  const rail = solid(post, (x + last) / 2, (a + b) / 2, (z + farZ) / 2,
    Math.hypot(last - x, b - a), 0.047, 0.047);
  rail.rotation.z = Math.atan2(b - a, last - x);
  for (const xx of [x, (x + last) / 2, last]) solid(post, xx, terrain.heightAt(xx, z) + 0.56, z, 0.052, 1.0, 0.052);
  for (let i = 0; i < 7; i++) solid(shade, -44.0 + i * 0.31, terrain.heightAt(-43, 0.74) + 0.59, 1.33, 0.13, 1.22, 0.18);
  for (let i = 0; i < 4; i++) solid(shade, -43.07, terrain.heightAt(-43, 0.74) + 0.15 + i * 0.34, 1.33, 1.99, 0.12, 0.20);

  function opening(name,[x,z],yaw,width,height,sill,{door=false, floor, transom=false, paired=width>1.45, estimated=false}={}) {
    const bay=new THREE.Group();
    bay.name=name;
    if (estimated) {
      bay.userData.buildingOwnerId=layout.building_id;
      bay.userData.evidence='2026-12-15 user views and opposite wing. Location, openings and materials estimated. Access unverified.';
    }
    bay.position.set(x,(floor ?? terrain.heightAt(x,z))+sill,z);
    bay.rotation.y=yaw;
    group.add(bay);
    function detail(label,finish,x,y,z,w,h,d) {
      const part=new THREE.Mesh(geometry,finish);
      part.name=label;
      part.position.set(x,y,z);
      part.scale.set(w,h,d);
      part.receiveShadow=true;
      bay.add(part);
      return part;
    }
    detail('Exterior plaster reveal',plaster,0,height/2,.043,width+.17,height+.13,.105);
    detail(door?'Door leaves':'Shadow lining',frame,0,height/2,.10,width,height,.05);
    if (!door || transom) {
      const glazedHeight=door ? .67 : height-.11;
      detail(door?'Door transom glass':'Recessed window glazing',glass,0,
        door?height-.39:height/2,.132,width-.104,glazedHeight,.023);
      const bars=door ? [height-.71] : [height*.34,height*.67];
      for(const y of bars) detail('Horizontal steel framing',frame,0,y,.145,width,.038,.032);
    }
    for(const dx of (door&&!paired?[-width/2,width/2]:[-width/2,0,width/2])) detail('Vertical steel framing',frame,dx,height/2,.153,.047,height,.046);
    if (door) {
      for(const dx of (paired?[-.13,.13]:[width*.30])) {
        detail('Door pull',post,dx,1.02,.195,.031,.235,.061);
      }
      const lights=paired?[-width*.25,width*.25]:[0];
      for(const dx of lights){
        const w=width*(paired ? .35 : .54);
        detail('Door vision panel',glass,dx,1.46,.138,w,.76,.021);
        detail('Door kick plate',post,dx,.16,.14,width*(paired ? .44 : .89),.21,.018);
      }
    } else {
      detail('Projecting pale sill',plaster,0,-.055,.137,width+.19,.082,.235);
    }
  }

  // May 2024 through SV-29. An open tunnel remains between the two wing faces.
  for(const x of [-50.85,-45.73,-42.83]) {
    opening('Pereira west passage · north wall window',[x,near-3.07],0,1.16,1.37,1.02);
  }
  opening('Pereira west passage · north wall entrance',[-48.28,near-3.07],0,1.42,2.31,.12,{door:true,transom:true});
  opening('Pereira west passage · south wall return door',[-44.26,far+.24],Math.PI,1.0,2.16,.11,{door:true});
  for (const x of [-51.25,-47.7,-44.15,-41.55]) {
    const y = layout.underside_elevation_m-terrain.referenceElevation-.10;
    solid(plaster,x,y,near+.12,.94,.062,.18).name='Pereira passage · recessed linear soffit fitting';
  }

  if (layout.south_passage) {
    const [[,north],,[,south]] = layout.south_passage.clearance_boundary_xz_m;
    const soffit = layout.underside_elevation_m - terrain.referenceElevation;
    for (const x of [-51.25,-47.7,-44.15,-41.99]) {
      solid(plaster,x,soffit-.042,(north+south)/2,.94,.065,.18).name='Pereira south passage · soffit fitting';
    }
    // Match the opposite passage. Door leaves are closed facade details.
    for (const x of [-50.85,-45.73,-42.83]) {
      opening('Pereira south passage · inset window',[x,south],Math.PI,1.16,1.37,1.02,{estimated:true});
    }
    opening('Pereira south passage · south wall entrance',[-48.28,south],Math.PI,1.42,2.31,.12,
      {door:true,transom:true,estimated:true});
    opening('Pereira south passage · north wall return door',[-44.26,north],0,1.0,2.16,.11,
      {door:true,estimated:true});

    // Fill just the missing inner wall. engineering-frontages.js owns the
    // adjoining return windows and both rows on the tall central block.
    const corner=layout.south_passage.clearance_boundary_xz_m[1][0];
    const wing=layout.solid_parts.find(p=>p.outer_xz_m.some(([x,z])=>x===corner&&z===south)).outer_xz_m;
    function courtBay(a,b,s,door=false){
      const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
      const x=a[0]+dx*s/length, z=a[1]+dz*s/length;
      const floor=terrain.heightAt(x,z-.2);
      opening('Pereira south wing · '+(door?'quad double doors':'quad window'),
        [x,z],Math.atan2(dz,-dx),door?1.84:1.58,door?2.48:1.31,door ? .12 : 1.265,
        {door,transom:door,floor,estimated:true});
    }
    // Approximate the north wing spacing. The second door occupies the
    // existing break between the recorded return window bays.
    for (const s of [3.24,6.51,9.77,13.02,16.28,19.52]) courtBay(wing[3],wing[2],s,s===16.28);
    courtBay(wing[1],wing[0],Math.hypot(wing[1][0]-wing[0][0],wing[1][1]-wing[0][1])-12.45,true);
  }

  // LMU's courtyard photograph shows the north row adjacent to the taller west wing.
  for(const [x,z] of [[-37.02,-2.753],[-33.86,-2.728],[-30.56,-2.698],[-21.57,-2.629],[-17.98,-2.600],[-14.65,-2.57]]) {
    opening('Pereira north wing · inner court window',[x,z],0,1.53,1.16,1.20);
  }
  const northGrade=terrain.heightAt(courtDoor[0],courtDoor[1]+.9);
  opening('Pereira north wing · court double doors',courtDoor,0,1.79,2.37,0,{door:true,floor:northGrade+.262,transom:true});
  for(let i=0;i<2;i++) {
    const raise=.132*(i+1);
    const step=solid(slab,courtDoor[0],northGrade+raise/2,courtDoor[1]+.72-i*.34,2.13,raise,.37);
    step.name='Pereira north wing · two court entry treads';
    step.userData.walkSurface=true;
  }
  for(const [name,points] of [['Pereira east doors · approach pavement',[...eastApproach.slice(0,2),[4.4,eastRamp.z[0]]]],['Pereira court doors · approach pavement',courtApproach]]) {
    const positions=[];
    for(let i=1;i<points.length;i++) drapedStrip(positions,points[i-1],points[i],1.30,terrain,.118);
    if(points[0]===eastApproach[0]) drapedStrip(positions,[4.62,46.9],[4.62,64.6],2.86,terrain,.07);      // wall to kerb, one paving
    const pavement=new THREE.BufferGeometry();
    pavement.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    pavement.computeVertexNormals();
    const path=new THREE.Mesh(pavement,slab);
    path.name=name;
    path.receiveShadow=true;
    path.userData.walkSurface=true;
    group.add(path);
  }
  // RP-A4 looking northwest exposes the short north-wing return behind the Annex.
  for(const [x,w] of [[-1.12,1.58],[1.72,1.49]]) {
    opening('Pereira north wing · Annex-side return window',[x,-4.45],0,w,1.15,1.22);
  }

  // FL-E6 looking west: one glazed transom above double doors, two windows and a roof ladder.
  const yaw=Math.PI/2;
  const eastFloor=at(eastRamp.floor_m), windowFloor=at(46.425);
  for(const z of [50.96,56.61]) {
    opening('Pereira south wing · east end steel window',[3.19,z],yaw,2.55,1.52,0,{floor:windowFloor+2.25});
  }
  opening('Pereira south wing · east double doors and high transom',eastDoor,yaw,2.56,3.48,0,
    {door:true,transom:true,floor:eastFloor});
  const [west,east]=eastRamp.x,[low,high]=eastRamp.z,south=eastRamp.end_z,middle=(west+east)/2;
  const foot=terrain.heightAt(east,south)-.25, lowest=terrain.heightAt(4.4,low)+.118;
  const platform=solid(slab,middle,(eastFloor+foot)/2,(high+south)/2,east-west,eastFloor-foot,south-high);
  platform.name='Pereira south wing · raised east threshold walk';
  platform.userData.walkSurface=true;
  const wedge=new THREE.BoxGeometry(east-west,1,high-low), corner=wedge.attributes.position;
  for(let i=0;i<corner.count;i++) corner.setY(i,corner.getY(i)<0?foot:corner.getZ(i)<0?lowest:eastFloor);
  wedge.computeVertexNormals();
  const ramp=new THREE.Mesh(wedge,slab);
  ramp.name='Pereira south wing · ramp to the east landing';
  ramp.position.set(middle,0,(low+high)/2);
  ramp.castShadow=ramp.receiveShadow=true;
  ramp.userData.walkSurface=true;
  group.add(ramp);
  const railX=east-.06, floorAt=(z)=>z<high?lowest+(eastFloor-lowest)*(z-low)/(high-low):eastFloor;
  for(const z of [low+.1,(low+high)/2,high,(high+south)/2,south-.06]) {
    solid(post,railX,floorAt(z)+.45,z,.055,.90,.055).name='Pereira east landing · metal guard post';
  }
  for(const h of [.48,.94]) {
    for(const [from,to] of [[low+.1,high],[high,south-.06]]) {
      const a=floorAt(from)+h,b=floorAt(to)+h,bar=solid(post,railX,(a+b)/2,(from+to)/2,.047,.048,Math.hypot(to-from,b-a));
      bar.rotation.x=-Math.atan2(b-a,to-from);
      bar.name='Pereira east landing · guardrail';
    }
    solid(post,(west+.2+railX)/2,eastFloor+h,south-.06,railX-west-.2,.048,.047).name='Pereira east landing · guardrail';
  }
  const ladderY=52.05-terrain.referenceElevation;
  for(const dz of [-.245,.245]) solid(frame,3.56,(ladderY+eastFloor+.48)/2,53.37+dz,.044,ladderY-eastFloor+.94,.044);
  for(let y=eastFloor+.28;y<ladderY+.72;y+=.29) solid(frame,3.56,y,53.37,.041,.041,.49).name='Pereira east end · fixed ladder rung';
  if(typeof document!=='undefined') {
    const name=signLettering(['PEREIRA HALL','ENGINEERING'],3.52,.54,{color:'#343936',serif:true});
    name.name='Pereira Hall · west entrance lettering';
    name.position.set(-54.53,terrain.heightAt(-55.1,8.8)+3.66,8.8);
    name.rotation.y=-Math.PI/2;
    group.add(name);
  }
  return group;
}
