import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b7a';
import { addTrees } from './landscape.js?v=b7a';

function lineFrame(path) {
  const distance=[0];
  const segments=path.slice(1).map(([x,z],i)=>{
    const [a,b]=path[i], length=Math.hypot(x-a,z-b), dx=(x-a)/length,dz=(z-b)/length;
    const start=distance[i];
    distance.push(start+length);
    return { a,b,dx,dz,start,length,end:start+length };
  });
  function pointAt(measure,offset=0) {
    const i=segments.findIndex(({end},index)=>measure<=end+1e-7||index===segments.length-1);
    const {a,b,dx,dz,start,length}=segments[i];
    const local=THREE.MathUtils.clamp(measure-start,0,length);
    let nx=-dz, nz=dx;
    const adjacent=local<1e-6 ? segments[i-1] : local>length-1e-6 ? segments[i+1] : null;
    if (adjacent) {
      const scale=Math.max(.8,1+dx*adjacent.dx+dz*adjacent.dz);
      nx=(nx-adjacent.dz)/scale;
      nz=(nz+adjacent.dx)/scale;
    }
    return [a+dx*local+nx*offset,b+dz*local+nz*offset];
  }
  function nearest(x,z) {
    let best=Infinity, measure=0;
    for (const {a,b,dx,dz,start,length} of segments) {
      const local=THREE.MathUtils.clamp((x-a)*dx+(z-b)*dz,0,length);
      const d=(a+dx*local-x)**2+(b+dz*local-z)**2;
      if (d >= best) continue;
      best=d;
      measure=start+local;
    }
    return measure;
  }
  return { distance, pointAt, nearest, length:distance.at(-1) };
}

function profileFor(layout,way,datum) {
  const frame=lineFrame(way.centerline_xz_m);
  function heightAt(measure,steps) {
    const band=layout.stages.find(entry=>measure<entry.span_m[1]-1e-6) ?? layout.stages.at(-1);
    const [start,end]=band.span_m;
    const t=THREE.MathUtils.clamp((measure-start)/(end-start),0,1);
    const i=steps && band.risers ? Math.min(band.risers,1+Math.floor(t*band.risers+1e-7))/band.risers:t;
    return THREE.MathUtils.lerp(...band.levels_m,i)-datum;
  }
  return {...frame,heightAt};
}

export function addSunkenGardenRoutes(data, layouts=[]) {
  for (const layout of layouts) {
    const way=data.highways.find(({id})=>id===layout.way_id);
    if (!way||way.gardenStairApproach) continue;
    const {distance,pointAt,length}=lineFrame(way.centerline_xz_m);
    const points=distance.map((d,i)=>({d,node:way.osm_node_ids[i],xz:way.centerline_xz_m[i]}));
    for (const stage of layout.stages) {
      for (const d of stage.span_m) {
        if (d<=0||d>=length||points.some(point=>Math.abs(point.d-d)<.001)) continue;
        points.push({d,node:`${layout.way_id}/garden-step/${d}`,xz:pointAt(d)});
      }
    }
    points.sort((a,b)=>a.d-b.d);
    way.centerline_xz_m=points.map(({xz})=>xz);
    way.osm_node_ids=points.map(({node})=>node);
    way.modeled_stair_segments=points.slice(1).flatMap((point,i)=>{
      const prior=points[i];
      const midpoint=(point.d+prior.d)/2;
      const stairs=layout.stages.some(({span_m:[start,end],risers})=>risers&&midpoint>start&&midpoint<end);
      return stairs ? [[prior.node,point.node]] : [];
    });
    way.width=layout.width_m;
    way.authored_pavement=true;
    way.gardenStairApproach=true;
    data.route_endpoints.walk.push(layout.endpoint);
  }
}

export function sunkenGardenWalkProfiles(layouts, ways, terrain) {
  return (layouts ?? []).flatMap(layout=>{
    const way=ways.get(layout.way_id);
    if (!way) return [];
    const frame=profileFor(layout,way,terrain.referenceElevation);
    return [{way_id:way.id,profile:{
      width:layout.width_m,
      heightAt:(x,z)=>frame.heightAt(frame.nearest(x,z),true),
      gradeAt:(x,z)=>frame.heightAt(frame.nearest(x,z),false),
    }}];
  });
}

export function sunkenGardenTerrainControls(layouts,ways) {
  return (layouts ?? []).flatMap(layout=>{
    const way=ways.get(layout.way_id);
    if (!way) return [];
    const frame=profileFor(layout,way,0);
    const positions=Array.from(new Set([...frame.distance,...layout.stages.flatMap(({span_m})=>span_m)]))
      .filter(d=>d<=frame.length).sort((a,b)=>a-b);
    const knots=positions.map(d=>[...frame.pointAt(d),frame.heightAt(d,false)-.24]);
    return [{width_m:layout.width_m,collar_m:1.15,shoulder_m:.14,
      knots_xzy_m:knots.filter(([x,z],i)=>!i||Math.hypot(x-knots[i-1][0],z-knots[i-1][1])>.004)}];
  });
}

export function sunkenGardenTerrainCut(layouts, ways, material, extraStrips=[]) {
  const strips=(layouts ?? []).flatMap(layout=>{
    const way=ways.get(layout.way_id);
    if (!way) return [];
    const frame=lineFrame(way.centerline_xz_m);
    const width=layout.width_m/2-.013;
    return frame.distance.slice(1).flatMap((b,i)=>{
      const a=frame.distance[i];
      if (b-a < .001) return [];
      return [[frame.pointAt(a,-width),frame.pointAt(b,-width),
        frame.pointAt(b,width),frame.pointAt(a,width)]];
    });
  });
  // One shared mask for the visible terrain and the walking surface.
  const boundaries=[...strips,...extraStrips].map(strip=>strip.map(([x,z],i)=>{
    const [u,v]=strip[(i+1)%strip.length];
    return [z-v,u-x,x*v-z*u];
  }));
  if (material && boundaries.length) {
    const bind=material.onBeforeCompile.bind(material);
    const key=material.customProgramCacheKey.bind(material);
    const cuts=boundaries.map(edges=>'if ('+edges.map(([a,b,c])=>
      '(dot(gardenTerrainXZ,vec2('+a.toFixed(6)+','+b.toFixed(6)+'))+('+c.toFixed(6)+')>=0.0)').join(' && ')+') discard;').join('\n');
    material.onBeforeCompile=(shader,renderer)=>{
      bind(shader,renderer);
      shader.vertexShader='varying vec2 gardenTerrainXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ngardenTerrainXZ=position.xz;');
      shader.fragmentShader='varying vec2 gardenTerrainXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n'+cuts);
    };
    material.customProgramCacheKey=()=>key()+cuts;
  }
  return (x,z)=>boundaries.some(edges=>edges.every(([a,b,c])=>a*x+b*z+c>=0));
}

const rim=new THREE.MeshStandardMaterial({color:0xd7d3c7,roughness:.93});
const steel=new THREE.MeshStandardMaterial({color:0xa7aeaa,roughness:.44,metalness:.38});
const concrete=new THREE.MeshStandardMaterial({color:0xbfb2a1,roughness:.96});
const joint=new THREE.MeshStandardMaterial({color:0x9e8e7a,roughness:1});
const curb=new THREE.MeshStandardMaterial({color:0x8f4a43,roughness:.94});
const up=new THREE.Vector3(0,1,0);
const boxShape=new THREE.BoxGeometry();

function bands(group,name,a,b,finish,frame,section,terrain) {
  const breaks=[a,...frame.distance.filter(d=>d>a+.00001&&d<b-.00001),b];
  const pointsAt=[a];
  for (let i=1;i<breaks.length;i++) {
    const from=breaks[i-1], to=breaks[i], count=Math.ceil((to-from)/.35);
    for (let j=1;j<=count;j++) pointsAt.push(THREE.MathUtils.lerp(from,to,j/count));
  }
  const joints=pointsAt.map(section);
  const points=[], sides=[];
  const base=([x,y,z])=>[x,Math.min(y,terrain.heightAt(x,z))-.23,z];
  for (let i=1;i<joints.length;i++) {
    const [P,R]=joints[i-1], [Q,S]=joints[i];
    points.push(...P,...Q,...R,...R,...Q,...S);
    sides.push(...P,...base(P),...Q,...Q,...base(P),...base(Q),
      ...S,...base(S),...R,...R,...base(S),...base(R));
  }
  const surface=new THREE.BufferGeometry();
  surface.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  surface.computeVertexNormals();
  setGroundUV(surface);
  const item=new THREE.Mesh(surface,finish);
  item.name=name;
  item.receiveShadow=true;
  group.add(item);
  const foundation=new THREE.BufferGeometry();
  foundation.setAttribute('position',new THREE.Float32BufferAttribute(sides,3));
  foundation.computeVertexNormals();
  const riser=new THREE.Mesh(foundation,concrete);
  riser.name='Sunken Garden · continuous concrete stair sides';
  riser.receiveShadow=true;
  group.add(riser);
  return item;
}

function beam(group,name,material,A,B,width,height) {
  const a=new THREE.Vector3(...A), b=new THREE.Vector3(...B);
  const axis=b.clone().sub(a);
  const item=new THREE.Mesh(boxShape,material);
  item.name=name;
  item.position.copy(a).lerp(b,.5);
  item.scale.set(axis.length()+.013,height,width);
  item.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.normalize());
  item.castShadow=item.receiveShadow=true;
  group.add(item);
  return item;
}

function rail(group,frame,stage,side,width) {
  const [start,end]=stage.span_m;
  // Follow the same corners as the stone edging, including intermediate turns.
  const breaks=[start+.02,...frame.distance.filter(d=>d>start+.02 && d<end-.02),end-.02];
  const stations=[breaks[0]];
  for(let i=1;i<breaks.length;i++){
    const a=breaks[i-1],b=breaks[i],n=Math.ceil((b-a)/1.55);
    for(let j=1;j<=n;j++)stations.push(THREE.MathUtils.lerp(a,b,j/n));
  }
  let last;
  for (const u of stations) {
    const [x,z]=frame.pointAt(u,side*(width/2-.105));
    const y=frame.heightAt(u,false)+.94;
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.027,.027,.97,9),steel);
    const head=new THREE.Vector3(x,y,z);
    post.position.copy(head).y-=.473;
    post.castShadow=true;
    group.add(post);
    if (last) {
      const axis=head.clone().sub(last);
      const tube=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,axis.length(),9),steel);
      tube.name='Sunken Garden · continuous curved handrail';
      tube.position.copy(head).lerp(last,.5);
      tube.quaternion.setFromUnitVectors(up,axis.normalize());
      tube.castShadow=true;
      group.add(tube);
    }
    last=head;
  }
}

function planting(group,layout,terrain,frame) {
  const [O,P]=layout.road_edge_xz_m, dx=P[0]-O[0], dz=P[1]-O[1], run=Math.hypot(dx,dz);
  const u=dx/run,v=dz/run;
  const [x,z]=layout.center_xz_m, top=layout.planter_elevation_m-terrain.referenceElevation;
  const point=(wide,deep)=>[x+wide*u-deep*v,z+wide*v+deep*u];
  const arc=(radius,angle)=>point(radius*Math.sin(angle),radius*Math.cos(angle));
  // Keep the retaining face and its coping outside the modeled stair width.
  // The low concrete wall previously cut across the inside of the curved flight.
  const outsideStair = ([px, pz]) => {
    const [cx, cz] = frame.pointAt(frame.nearest(px, pz));
    const distance = Math.hypot(px - cx, pz - cz);
    const clearance = layout.width_m / 2 + .16;
    if (distance < .001 || distance >= clearance) return [px, pz];
    return [cx + (px - cx) * clearance / distance, cz + (pz - cz) * clearance / distance];
  };
  const inner=Array.from({length:25},(_,i)=>outsideStair(arc(layout.inner_radius_m,-Math.PI/2+i/24*Math.PI)));
  group.add(tintRing(inner,[],{heightAt:()=>top-.065},0,groundMaterial('soil',0x887953),'Sunken Garden · raised half-round flower bed'));
  const waist=(p)=>frame.heightAt(frame.nearest(...p),false);
  function wall(section, material, crest) {
    for (let i=1;i<section.length;i++) {
      const a=section[i-1],b=section[i];
      const hA=crest(a),hB=crest(b);
      const underside=Math.min(waist(a),waist(b),terrain.heightAt(...a),terrain.heightAt(...b))-.14;
      const thickness=Math.max(.175,(hA+hB)/2-underside);
      beam(group,'Sunken Garden · curved planter retaining face',material,[a[0],hA-thickness/2,a[1]],
        [b[0],hB-thickness/2,b[1]],.18,thickness).userData.walkBlocker=true;
      beam(group,'Sunken Garden · broad pale coping',rim,[a[0],hA+.024,a[1]],[b[0],hB+.024,b[1]],.28,.073);
    }
  }
  wall(inner,rim,()=>top);
  for (const [start,end] of [[-Math.PI/2,-.44],[.48,Math.PI/2]]) {
    const outside=Array.from({length:11},(_,i)=>outsideStair(arc(layout.outer_radius_m,THREE.MathUtils.lerp(start,end,i/10))));
    wall(outside,rim,p=>Math.max(waist(p),terrain.heightAt(...p))+.205);
  }
  addTrees(group,layout.planted_palms.map(([side,deep,height,radius])=>({xz_m:point(side,deep),form:'palm',
    ground_m:top-.06,height_m:height,radius_m:radius})),new THREE.MeshStandardMaterial({color:0x778954,roughness:.93}));
  const greenery=[0x626d49,0x7b8b5f,0x8c9b6b].map(color=>new THREE.MeshStandardMaterial({color,roughness:.96}));
  const blossoms=[0xb3615e,0xc4b3bf,0xc9b98f].map(color=>new THREE.MeshStandardMaterial({color,roughness:.89}));
  const tuft=new THREE.IcosahedronGeometry(1,1);
  for (const side of [-1,1]) {
    const vergeEdge=offset=>Array.from({length:13},(_,i)=>arc(layout.outer_radius_m+offset,
      side*THREE.MathUtils.lerp(.98,Math.PI/2,i/12)));
    const border=[...vergeEdge(.19),...vergeEdge(1.08).reverse()];
    group.add(tintRing(border,[],terrain,.056,groundMaterial('soil',0x827358),'Sunken Garden · roadside flower verge'));
  }
  for (let i=0;i<61;i++) {
    const inBed=i<37;
    const a=inBed ? THREE.MathUtils.lerp(-1.41,1.41,i/36) :
      (i%2===0?1:-1)*THREE.MathUtils.lerp(1.02,1.49,(i-37)/23);
    const radius=inBed ? layout.inner_radius_m*(.68+.21*Math.sin(i*2.72)**2) :
      layout.outer_radius_m+.50+.34*Math.sin(i*2.72)**2;
    const [x,z]=arc(radius,a);
    const ground=inBed ? top : terrain.heightAt(x,z)+.074;
    const height=.15+.16*Math.sin(i*2.41)**2;
    const shrub=new THREE.Mesh(tuft,greenery[i%greenery.length]);
    shrub.position.set(x,ground+height*.36,z);
    shrub.scale.set(.28,height,.27);
    shrub.castShadow=shrub.receiveShadow=true;
    group.add(shrub);
    if (i%3!==0) {
      for (const offset of [-.11,.08]) {
        const bloom=new THREE.Mesh(tuft,blossoms[i%blossoms.length]);
        bloom.position.set(x+offset,ground+height*.96,z+Math.cos(i)*.097);
        bloom.scale.set(.093,.07,.080);
        group.add(bloom);
      }
    }
  }
  const curb0=point(-run/2-.43,-.67),curb1=point(run/2+.43,-.67);
  const y=top-.17;
  const curbStrip=beam(group,'Ignatian Circle · red top curb by garden stairs',curb,
    [curb0[0],y,curb0[1]],[curb1[0],y,curb1[1]],.155,.124);
  curbStrip.receiveShadow=true;
}

export function buildSunkenGardenStairs(layouts,ways,terrain) {
  const all=new THREE.Group();
  all.name='Sunken Garden · two paired curved stairs';
  const beige=groundMaterial('concrete',0xc3ab8f);
  for(const layout of layouts ?? []) {
    const way=ways.get(layout.way_id);
    if (!way) continue;
    const group=new THREE.Group();
    group.name=layout.name;
    all.add(group);
    const profile=profileFor(layout,way,terrain.referenceElevation);
    const half=layout.width_m/2;
    for (const stage of layout.stages) {
      const [from,to]=stage.span_m, steps=stage.risers ?? 1;
      const section=(s,y)=>{
        const a=profile.pointAt(s,half), b=profile.pointAt(s,-half);
        // Overlap the abutting sidewalk slightly at the terminal joint.
        if (!stage.risers && (s<1e-6 || s>=profile.length-1e-6)) {
          const lip=profile.pointAt(s),inside=profile.pointAt(s<1e-6?.006:profile.length-.006);
          for (const p of [a,b]) for(let axis=0;axis<2;axis++) p[axis]+=lip[axis]-inside[axis];
        }
        return [[a[0],y,a[1]],[b[0],y,b[1]]];
      };
      for (let i=0;i<steps;i++) {
        const start=THREE.MathUtils.lerp(from,to,i/steps), end=THREE.MathUtils.lerp(from,to,(i+1)/steps);
        const y=profile.heightAt((start+end)/2,true);
        const shape=bands(group,stage.risers?'Sunken Garden · curved stair tread':'Sunken Garden · paved curved landing',
          start,end,beige,profile,s=>section(s,stage.risers?y:profile.heightAt(s,false)),terrain);
        shape.userData.walkSurface=true;
        if(stage.risers) {
          const previous=profile.heightAt(Math.max(0,start-.0002),true);
          const [P,R]=section(start,(y+previous)/2);
          beam(group,'Sunken Garden · pale stair riser',concrete,P,R,.042,Math.abs(y-previous)+.015);
        }
      }
      if(stage.risers) {
        for (const side of [-1,1]) rail(group,profile,stage,side,layout.width_m);
      } else {
        const panels=Math.round((to-from)/1.62);
        for(let i=1;i<panels;i++) {
          const measure=THREE.MathUtils.lerp(from,to,i/panels);
          const [a,b]=section(measure,profile.heightAt(measure,false)+.002);
          beam(group,'Sunken Garden · expansion joint',joint,a,b,.021,.005).castShadow=false;
        }
      }
    }
    planting(group,layout,terrain,profile);
  }
  return all;
}
