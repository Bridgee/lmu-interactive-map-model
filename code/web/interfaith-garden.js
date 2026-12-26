import * as THREE from './vendor/three/three.module.min.js';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { groundMaterial,setGroundUV } from './campus-ground-material.js';
import { signLettering } from './campus-sign-lettering.js';

const radians = THREE.MathUtils.degToRad;

export function buildInterfaithGarden(layout, terrain) {
  const group = new THREE.Group();
  group.name = 'Interfaith Peace Garden · stone benches and inscribed pillars';
  const concrete = new THREE.MeshStandardMaterial({ color: 0xa09282, roughness:.98 });
  const cap = new THREE.MeshStandardMaterial({ color: 0xbeae9a, roughness:.95 });
  const shadowJoint = new THREE.MeshStandardMaterial({ color: 0x9b8e7c, roughness:.98 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xad9d84, roughness:.96, flatShading:true });
  function part(geometry, finish, name, center, heading, height) {
    const mesh = new THREE.Mesh(geometry,finish);
    mesh.name = name;
    mesh.position.set(center[0],height,center[1]);
    mesh.rotation.y = -radians(heading);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  for (const { center_xz_m: center, length_m: length, heading_degrees: heading } of layout.benches) {
    const y = terrain.heightAt(...center) - .04;
    part(new THREE.BoxGeometry(length,.44,.48),concrete,'Board-formed concrete garden bench',center,heading,y+.20);
    part(new THREE.BoxGeometry(length+.08,.077,.56),cap,'Projecting garden seat slab',center,heading,y+.46);
    for (const course of [.145,.274,.393]) {
      part(new THREE.BoxGeometry(length+.014,.013,.487),shadowJoint,'Concrete board seam',center,heading,y+course);
    }
  }
  for (const { center_xz_m: center, height_m: height, width_m: width, heading_degrees: heading, title } of layout.stones) {
    const depth = width * .72;
    const corners = [[-.5,-.38],[-.36,-.52],[.33,-.52],[.52,-.32],[.47,.40],[.26,.52],[-.40,.47]];
    const positions = [];
    const edge = (i, upper) => {
      const [u, v] = corners[i % corners.length];
      return [u * width, upper ? height * (.94 + .066 * Math.sin(i*.92+.16)) : -.055, v * depth];
    };
    for (let i=0;i<corners.length;i++) {
      const a=edge(i,false), b=edge(i+1,false), c=edge(i,true), d=edge(i+1,true);
      positions.push(...a,...c,...b,...c,...d,...b,0,height*.976,0,...d,...c);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    const y=terrain.heightAt(...center);
    const block = part(geometry,stone,'Rough-cut garden inscription stone',center,heading,y);
    if (title && typeof document !== 'undefined') {
      const lettering=signLettering(title,width*.63,.128,{color:'#574b3f',serif:true});
      lettering.position.set(0,height*.60,depth*.512);
      block.add(lettering);
    }
  }
  return group;
}

export function buildGardenGrasses(layout, terrain, name = 'Drollinger garden stairs · ornamental grasses',
  colors = [0x8e9569,0xb6a580]) {
  const grove = new THREE.Group();
  grove.name = name;
  const bladeFinishes = [
    new THREE.MeshStandardMaterial({color:colors[0],side:THREE.DoubleSide,roughness:1}),
    new THREE.MeshStandardMaterial({color:colors[1],side:THREE.DoubleSide,roughness:1}),
  ];
  const foliage=[[],[]];
  for (const [x,z,radius,height] of layout.grasses_xzr_m) {
    const y=terrain.heightAt(x,z);
    for (let i=0;i<36;i++) {
      const theta=i*2.39996, width=.022+.012*Math.sin(i*.73)**2;
      const dx=Math.sin(theta), dz=Math.cos(theta);
      const spread=radius*(.24+.72*((i*17)%29)/29);
      const h=height*(.46+.52*((i*13)%31)/31);
      const bladePoints=[
        x+dx*spread*.18-dz*width,y,z+dz*spread*.18+dx*width,
        x+dx*spread*.18+dz*width,y,z+dz*spread*.18-dx*width,
        x+dx*spread*.49-dz*width*.48,y+h*.73,z+dz*spread*.49+dx*width*.48,
        x+dx*spread*.49-dz*width*.48,y+h*.73,z+dz*spread*.49+dx*width*.48,
        x+dx*spread*.18+dz*width,y,z+dz*spread*.18-dx*width,
        x+dx*spread*.51+dz*width*.48,y+h*.73,z+dz*spread*.51-dx*width*.48,
        x+dx*spread*.49-dz*width*.48,y+h*.73,z+dz*spread*.49+dx*width*.48,
        x+dx*spread*.51+dz*width*.48,y+h*.73,z+dz*spread*.51-dx*width*.48,
        x+dx*spread,y+h,z+dz*spread,
      ];
      foliage[i%6 === 0 ? 1 : 0].push(...bladePoints);
    }
  }
  foliage.forEach((points,index)=>{
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,bladeFinishes[index]);
    mesh.name = name;
    mesh.receiveShadow=true;
    grove.add(mesh);
  });
  return grove;
}

function pavementLine(knots, datum) {
  const segments = knots.slice(1).map(([bx,bz,by],i) => {
    const [ax,az,ay] = knots[i];
    const dx = bx-ax, dz = bz-az;
    return {ax,az,dx,dz,scale:1/(dx*dx+dz*dz),y:ay-datum,rise:by-ay};
  });
  return (x,z) => {
    let closest=Infinity, elevation;
    for (const {ax,az,dx,dz,scale,y,rise} of segments) {
      const t = THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)*scale,0,1);
      const distance=(x-ax-dx*t)**2 + (z-az-dz*t)**2;
      if (distance<closest) {
        closest=distance;
        elevation=y+rise*t;
      }
    }
    return elevation;
  };
}

function surveyFlight(run, way, datum) {
  const [[x,z],[bx,bz]] = way.centerline_xz_m;
  const length = Math.hypot(bx-x,bz-z);
  const dx=(bx-x)/length,dz=(bz-z)/length;
  const [toe,end] = run.flight_span_m, count=run.model_treads;
  const [start, low, high, finish] = run.anchor_elevations_m.map(y=>y-datum);
  // Preserve the surveyed approach gradient and the nine risers. Separate
  // the first rise from the slope with a short level toe on the upper flight.
  const begin=toe+(run.estimated_level_toe_m ?? 0);
  const tread=(end-begin)/count,rise=(high-low)/count;
  const point=(along,across=0)=>[x+dx*along+dz*across,z+dz*along-dx*across];
  const yAt=(along)=>{
    if (along<begin) return THREE.MathUtils.lerp(start,low,THREE.MathUtils.clamp(along/toe,0,1));
    if (along>=end) return THREE.MathUtils.lerp(high,finish,Math.min(1,(along-end)/(length-end)));
    return low+rise*(Math.floor((along-begin)/tread)+1);
  };
  const heightAt=(u,v)=>yAt((u-x)*dx+(v-z)*dz);
  return {toe,begin,end,count,tread,rise,length,low,high,point,yAt,heightAt,yaw:-Math.atan2(dz,dx),width:run.width_m};
}

export function peaceGardenWalkSurfaces(layout, ways, terrain) {
  const detail=layout?.approach_detail;
  if (!detail) return [];
  const datum=terrain.referenceElevation;
  const profiles=detail.paved_reaches.map(reach=>[reach.way_id,{
    width:reach.width_m, heightAt:pavementLine(reach.knots_xzy_m,datum),
  }]);
  for (const run of layout.stairs) {
    const way=ways.get(run.way_id);
    if (!way) continue;
    profiles.push([run.way_id,surveyFlight(run,way,datum)]);
  }
  return profiles;
}

export function peaceGardenTerrainControls(layout, ways) {
  const detail=layout?.approach_detail;
  if (!detail) return [];
  const controls=detail.paved_reaches.map(({width_m,knots_xzy_m})=>({
    width_m, collar_m:1.35, shoulder_m:.09,
    knots_xzy_m:knots_xzy_m.map(([x,z,y])=>[x,z,y-.13]),
  }));
  for (const run of layout.stairs) {
    const way=ways.get(run.way_id);
    if (!way) continue;
    const spec=surveyFlight(run,way,0);
    const [start,low,high,finish]=run.anchor_elevations_m;
    const profile=[[0,start],[spec.toe,low],[spec.end,high],[spec.length,finish]];
    if (spec.toe<spec.begin) profile.splice(2,0,[spec.begin,low]);
    controls.push({width_m:run.width_m,collar_m:1.0,shoulder_m:.09,
      knots_xzy_m:profile.map(([along,y])=>[...spec.point(along),y-.28])});
  }
  return controls;
}

function stripSurface(name, lines, width, profile, finish, lift=0) {
  const positions = [];
  for (let i=1;i<lines.length;i++) drapedStrip(positions,lines[i-1],lines[i],width,profile,()=>lift);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const mesh=new THREE.Mesh(geometry,finish);
  mesh.name=name;
  mesh.receiveShadow=true;
  return mesh;
}

export function buildPeaceGardenApproach(layout, ways, terrain, tintRing) {
  const group=new THREE.Group();
  group.name='Interfaith Peace Garden · surveyed stair flights and lower apron';
  const detail=layout?.approach_detail;
  if (!detail) return group;
  const profiles=new Map(peaceGardenWalkSurfaces(layout,ways,terrain));
  const concrete=groundMaterial('concrete',0xd2cabb);
  const coping=new THREE.MeshStandardMaterial({color:0xc7bead,roughness:.94});
  const aggregate=groundMaterial('stone',0xb1aa98);
  const alloy=new THREE.MeshStandardMaterial({color:0xbbc1bf,roughness:.38,metalness:.45});
  const paint=new THREE.MeshStandardMaterial({color:0xc1a442,roughness:.56});
  const cabinet=new THREE.MeshStandardMaterial({color:0x5d645d,roughness:.77});
  const inset=new THREE.MeshStandardMaterial({color:0x333633,roughness:.83});
  const positions=(shape,finish,name,x,y,z)=>{
    const mesh=new THREE.Mesh(shape,finish);
    mesh.name=name;
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  };
  for (const reach of detail.paved_reaches) {
    const path=reach.knots_xzy_m.map(([x,z])=>[x,z]);
    const surface=stripSurface('Peace Garden · jointed concrete walk',path,reach.width_m,profiles.get(reach.way_id),
      groundMaterial(reach.finish,new THREE.Color(reach.color).getHex()));
    surface.userData.walkSurface=true;
    group.add(surface);
  }
  for (const run of layout.stairs) {
    const spec=profiles.get(run.way_id);
    if (!spec) continue;
    const {point,begin,end,length,tread,rise,count,yAt,yaw,width}=spec;
    const foot={heightAt:(x,z)=>Math.min(spec.low,spec.heightAt(x,z))};
    for (const [a,b,profile] of [[0,spec.toe,foot],[spec.toe,begin,foot],[end,length,spec]]) {
      if (b<=a) continue;
      const pad=stripSurface('Peace Garden · concrete stair landing',[point(a),point(b)],width,profile,concrete);
      pad.userData.walkSurface=true;
      group.add(pad);
    }
    for (let i=0;i<count;i++) {
      const along=begin+(i+.5)*tread,[x,z]=point(along),y=yAt(along);
      const thickness=rise+.25;
      const step=positions(new THREE.BoxGeometry(tread+.008,thickness,width),coping,'Peace Garden · concrete tread',x,y-thickness/2,z);
      step.rotation.y=yaw;
      step.userData.walkSurface=true;
    }
    const supports=Math.ceil((end-begin)/1.7);
    for (const side of [-1,1]) {
      const edge=side*(width/2-.073);
      const top=(d,y)=>new THREE.Vector3(point(d,edge)[0],y,point(d,edge)[1]);
      let previous;
      for (let i=0;i<=supports;i++) {
        const t=i/supports;
        const d=THREE.MathUtils.lerp(begin-.14,end+.14,t);
        const y=THREE.MathUtils.lerp(spec.low,spec.high,t);
        const head=top(d,y+.92);
        positions(new THREE.CylinderGeometry(.026,.026,.99,8),alloy,'Peace Garden · galvanized rail post',head.x,head.y-.488,head.z);
        if (previous) {
          const axis=head.clone().sub(previous);
          const beam=positions(new THREE.CylinderGeometry(.032,.032,axis.length(),10),alloy,'Peace Garden · continuous handrail',0,0,0);
          beam.position.copy(previous).lerp(head,.5);
          beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
        }
        previous=head;
      }
    }
  }
  for (const ring of detail.ground_cover_rings_xz_m ?? []) {
    group.add(tintRing(ring,[],terrain,.032,groundMaterial('soil',0x9e906e),'Peace Garden · tan gravel between grass clumps'));
  }
  for (const ring of detail.apron_rings_xz_m) {
    const pad=tintRing(ring,[],terrain,.147,concrete,'Peace Garden · scored pedestrian apron');
    pad.userData.walkSurface=true;
    group.add(pad);
  }
  for (const line of detail.bands_xz_m) {
    group.add(stripSurface('Peace Garden · exposed aggregate paving band',line,.47,terrain,aggregate,.164));
  }
  const estimates=detail.fixture_estimates;
  const {xz_m:[binX,binZ],heading_degrees:heading}=estimates.receptacles;
  const y=terrain.heightAt(binX,binZ)+.15;
  const bins=new THREE.Group();
  bins.position.set(binX,y,binZ);
  bins.rotation.y=Math.PI-radians(heading);
  for (const offset of [-.45,0,.45]) {
    for (const [shape,finish,name,height,z] of [
      [[.432,.98,.68],cabinet,'Painted steel waste receptacle',.50,0],
      [[.43,.095,.66],cabinet,'Hinged bin lid',1.026,0],
      [[.22,.13,.018],inset,'Waste opening',.87,.346],
      [[.15,.052,.018],alloy,'Receptacle face plate',.73,.347],
    ]) {
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(...shape),finish);
      mesh.position.set(offset,height,z);
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.userData.walkBlocker=height<.6;
      bins.add(mesh);
    }
  }
  group.add(bins);
  const [hx,hz]=estimates.hydrant_xz_m,hy=terrain.heightAt(hx,hz)+.115;
  positions(new THREE.CylinderGeometry(.134,.144,.57,12),paint,'Peace Garden · yellow fire hydrant',hx,hy+.285,hz);
  positions(new THREE.SphereGeometry(1,12,6).scale(.155,.09,.155),paint,'Fire hydrant cap',hx,hy+.575,hz);
  for (const side of [-1,1]) positions(new THREE.CylinderGeometry(.074,.074,.125,10).rotateZ(Math.PI/2),paint,
    'Hydrant side outlet',hx+side*.15,hy+.37,hz);
  const [gx,gz]=estimates.drain_xz_m,gy=terrain.heightAt(gx,gz)+.173;
  positions(new THREE.BoxGeometry(.47,.032,.27),inset,'Peace Garden · cast drain grate',gx,gy,gz);
  for (let i=-3;i<=3;i++) positions(new THREE.BoxGeometry(.018,.013,.22),alloy,'Drain grate bar',gx+i*.056,gy+.019,gz);
  return group;
}
