import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b7a';
import { addTrees } from './landscape.js?v=b7a';
import { buildGardenGrasses } from './interfaith-garden.js?v=b7a';
import { buildMappedStairs } from './campus-stairs.js';

function stairsFrame([a,b]) {
  const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
  return {
    length,
    yaw:-Math.atan2(dz,dx),
    point:(along,across=0)=>[a[0]+dx*along-dz*across,a[1]+dz*along+dx*across],
    local:(x,z)=>[(x-a[0])*dx+(z-a[1])*dz,-(x-a[0])*dz+(z-a[1])*dx],
  };
}

export function eastWingRecess(wall) {
  if (!wall) return [];
  const frame=stairsFrame(wall.axis_xz_m);
  const half=wall.width_m/2-.008;
  const end=wall.flight_from_to_m[1]+wall.top_landing_m-.008;
  return [[frame.point(.008-wall.toe_extension_m,-half),frame.point(end,-half),frame.point(end,half),frame.point(.008-wall.toe_extension_m,half)]];
}

export function addLeaveyEastStairRoute(data, layout) {
  if (!layout) return;
  const way=data.highways.find(({id})=>id===layout.way_id);
  const left=way?.osm_node_ids.indexOf(layout.axis_nodes[0]) ?? -1;
  const right=left+1;
  if (left<0 || way.osm_node_ids[right]!==layout.axis_nodes[1]) return;
  const frame=stairsFrame(way.centerline_xz_m.slice(left,right+1));
  const [lower,upper]=layout.endpoints;
  const boundaries=layout.centerline_surface.slice(1).map(({from_m})=>from_m);
  const nodes=boundaries.map((_,i)=>'lmu/leavey-4/east-stair-joint-'+i);
  nodes[0]=lower.node;
  nodes[nodes.length-1]=upper.node;
  way.centerline_xz_m.splice(right,0,...boundaries.map(along=>frame.point(along)));
  way.osm_node_ids.splice(right,0,...nodes);
  const pieces=layout.centerline_surface.slice(1,-1);
  way.modeled_stair_segments=[...(way.modeled_stair_segments ?? []), ...pieces.flatMap(({risers},i)=>risers?[[nodes[i],nodes[i+1]]]:[])];
  data.route_endpoints.walk.push(...layout.endpoints);
}

function walkwayProfile(layout,datum) {
  const frame=stairsFrame(layout.axis_xz_m);
  const pieces=layout.centerline_surface;
  const start=pieces[0].from_m;
  const firstStep=pieces[1].from_m;
  function widthAt(along) {
    return THREE.MathUtils.lerp(layout.width_toe_m,layout.width_min_m,
      THREE.MathUtils.smoothstep(along,firstStep,firstStep+layout.flared_approach_m));
  }
  function elevationAt(along,stepped) {
    const piece=pieces.find(entry=>along<entry.to_m) ?? pieces.at(-1);
    const t=THREE.MathUtils.clamp((along-piece.from_m)/(piece.to_m-piece.from_m),0,1);
    const progress=piece.risers && stepped ? Math.min(1,(1+Math.floor(t*piece.risers))/piece.risers) : t;
    return THREE.MathUtils.lerp(...piece.floor_m,progress)-datum;
  }
  return { ...frame,widthAt,elevationAt,start,finish:pieces.at(-1).to_m };
}

export function leaveyEastStairProfiles(layout,terrain) {
  if (!layout) return [];
  const series=walkwayProfile(layout,terrain.referenceElevation);
  const elevation=(x,z,stepped)=>{
    const [along]=series.local(x,z);
    return along>=series.start && along<=series.finish
      ? series.elevationAt(along,stepped) : terrain.heightAt(x,z)+.18;
  };
  return [{
    way_id:layout.way_id,
    profile:{heightAt:(x,z)=>elevation(x,z,true),gradeAt:(x,z)=>elevation(x,z,false)},
  }];
}

export function leaveyEastStairGroundControls(layout) {
  if (!layout) return [];
  const corridor=walkwayProfile(layout,0);
  return [{
    width_m:layout.width_toe_m, shoulder_m:.02, collar_m:.78,
    knots_xzy_m:[...layout.centerline_surface.map(seg=>[...corridor.point(seg.from_m),seg.floor_m[0]-.21]),
      [...corridor.point(corridor.finish),layout.centerline_surface.at(-1).floor_m[1]-.21]],
  }];
}

export function buildLeaveyEastStairGround(layout,terrain) {
  const group=new THREE.Group();
  group.name='Leavey 4 · paver flights and outside landings';
  if (!layout) return group;
  const datum=terrain.referenceElevation;
  const frame=walkwayProfile(layout,datum);
  const pavers=groundMaterial('pavers',0xc7ae92);
  const riserFinish=new THREE.MeshStandardMaterial({color:0xab9175,roughness:.96});
  const edge=new THREE.MeshStandardMaterial({color:0xb3a18c,roughness:.89});
  const steel=new THREE.MeshStandardMaterial({color:0x686b64,roughness:.63,metalness:.24});
  const up=new THREE.Vector3(0,1,0);
  const at=(along,across,y)=>{
    const [x,z]=frame.point(along,across);
    return new THREE.Vector3(x,y,z);
  };

  function solid(name,geometry,material) {
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }

  function slab(a,b,yA,yB,thickness) {
    const point=(distance,side,y)=>at(distance,side*frame.widthAt(distance)/2,y).toArray();
    const P=point(a,1,yA), Q=point(b,1,yB), R=point(a,-1,yA), S=point(b,-1,yB);
    const positions=[...P,...Q,...R,...R,...Q,...S];
    for (const [x,y] of [[R,P],[Q,S],[P,Q],[S,R]]) {
      const u=[x[0],x[1]-thickness,x[2]],v=[y[0],y[1]-thickness,y[2]];
      positions.push(...x,...u,...y,...y,...u,...v);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    geometry.addGroup(0,6,0);
    geometry.addGroup(6,positions.length/3-6,1);
    setGroundUV(geometry);
    return geometry;
  }

  for (const stage of layout.centerline_surface) {
    const {from_m:a,to_m:b,floor_m:[bottom,top],risers}=stage;
    if (!risers) {
      const slabMesh = solid('Leavey 4 · continuous paver landing',slab(a,b,bottom-datum,top-datum,.22),[pavers,riserFinish]);
      slabMesh.userData.walkSolid = slabMesh.userData.walkSurface = true;
      continue;
    }
    const run=(b-a)/risers,rise=(top-bottom)/risers;
    for(let index=0;index<risers;index++) {
      const y=bottom+(index+1)*rise-datum;
      const from=a+index*run,to=from+run;
      const slabMesh = solid('Leavey 4 · paver stair tread',slab(from,to,y,y,rise+.19),[pavers,riserFinish]);
      slabMesh.userData.walkSolid = slabMesh.userData.walkSurface = true;
      solid('Leavey 4 · continuous tread nosing',slab(from,from+.046,y+.006,y+.006,.072),[edge,edge]);
    }
    for (const side of [-1,1]) {
      const spacing=Math.ceil((b-a)/1.35);
      let previous;
      for (let i=0;i<=spacing;i++) {
        const d=THREE.MathUtils.lerp(a,b,i/spacing);
        const level=THREE.MathUtils.lerp(bottom,top,i/spacing)-datum;
        const peak=at(d,side*(frame.widthAt(d)/2-.095),level+.948);
        const post=solid('Leavey 4 · charcoal handrail stanchion',new THREE.CylinderGeometry(.026,.026,.97,8),steel);
        post.position.copy(peak).y-=.474;
        if (previous) {
          const axis=peak.clone().sub(previous);
          const rail=solid('Leavey 4 · sloped handrail',new THREE.CylinderGeometry(.027,.027,axis.length(),9),steel);
          rail.position.copy(previous).lerp(peak,.5);
          rail.quaternion.setFromUnitVectors(up,axis.normalize());
        }
        previous=peak;
      }
    }
  }

  for (const { along_m:[a,b],across_m:offset,height_m:height } of layout.raised_planting_edges_m) {
    const bays=Math.ceil((b-a)/.72);
    for (let i=0;i<bays;i++) {
      const mid=THREE.MathUtils.lerp(a,b,(i+.5)/bays);
      const floor=frame.elevationAt(mid,false), [x,z]=frame.point(mid,offset);
      const underside=Math.min(terrain.heightAt(x,z)-.035,floor-.14);
      const thickness=floor+height-underside;
      const wall=solid('Leavey 4 · stepped planting retaining wall',new THREE.BoxGeometry((b-a)/bays+.03,thickness,.19),edge);
      wall.position.set(x,underside+thickness/2,z);
      wall.rotation.y=frame.yaw;
      wall.userData.walkBlocker=true;
    }
  }

  if (layout.planting_m) {
    const plants=layout.planting_m;
    const foliage=new THREE.MeshStandardMaterial({color:0x788653,roughness:.93});
    for (const {kind,ring} of plants.beds) {
      const finish=groundMaterial(kind,kind==='grass'?0x75864f:0xa08d65);
      group.add(tintRing(ring.map(([d,s])=>frame.point(d,s)),[],terrain,.062,finish,'Leavey 4 · stair-side planting bed'));
    }
    addTrees(group,plants.trees.map(([d,s,height,radius])=>{
      const xz=frame.point(d,s);
      return {xz_m:xz,ground_m:terrain.heightAt(...xz),height_m:height,radius_m:radius,form:'broadleaf'};
    }),foliage);
    group.add(buildGardenGrasses({grasses_xzr_m:plants.tufts.map(([d,s,r,h])=>[...frame.point(d,s),r,h])},
      terrain,'Leavey 4 · low grass around terraced planting'));
  }

  const wall=layout.wall_side_stair;
  if (wall) {
    const local=stairsFrame(wall.axis_xz_m);
    const [a,b]=wall.flight_from_to_m;
    const [base,top]=wall.rise_m.map(value=>value-datum);
    const wing={centerline_xz_m:[local.point(a),local.point(b)],step_count:wall.risers};
    const supports={heightAt:(x,z)=>THREE.MathUtils.lerp(base,top,THREE.MathUtils.clamp((local.local(x,z)[0]-a)/(b-a),0,1))-.25};
    const stair=buildMappedStairs(wing,supports,{label:'Leavey 4 · independent white stair beside east wing',width_m:wall.width_m,handrails:true});
    stair.traverse(mesh=>{ if (mesh.userData.walkStair) mesh.userData.walkSolid=true; });
    group.add(stair);
    // Match the cross slope at the low end without transferring that tilt to
    // the stair treads. The terrain mask and apron share this same frame.
    const apron=[];
    const corners=(s)=>{
      const near=local.point(-wall.toe_extension_m,s),far=local.point(a,s);
      return [[near[0],terrain.heightAt(...near)+.016,near[1]],[far[0],base,far[1]]];
    };
    for (let i=0;i<6;i++) {
      const [p,q]=corners((i/6-.5)*wall.width_m);
      const [r,s]=corners(((i+1)/6-.5)*wall.width_m);
      apron.push(...p,...r,...q,...r,...s,...q);
    }
    const ramp=new THREE.BufferGeometry();
    ramp.setAttribute('position',new THREE.Float32BufferAttribute(apron,3));
    ramp.computeVertexNormals();
    const shoe=solid('Leavey 4 · sloped concrete toe',ramp,edge);
    shoe.userData.walkSurface=true;
    {
      const start=b,finish=b+wall.top_landing_m,y=top;
      const landing=new THREE.BoxGeometry(finish-start,.22,wall.width_m+.17);
      const [x,z]=local.point((start+finish)/2);
      const platform=solid('Leavey 4 · east wing exterior landing',landing,edge);
      platform.position.set(x,y-.11,z);
      platform.rotation.y=local.yaw;
      platform.userData.walkSolid = platform.userData.walkSurface = true;
    }
    const flight=b-a, thickness=.15;
    const slope=Math.atan2(top-base,flight);
    const run=Math.hypot(flight,top-base);
    const finishMat=new THREE.MeshStandardMaterial({color:0xc1c2b7,roughness:.80});
    for(const side of [-1,1]){
      const [x,z]=local.point((a+b)/2,side*(wall.width_m/2-.064));
      const stringer=solid('Leavey 4 · sloped concrete stair stringer',new THREE.BoxGeometry(run,.26,thickness),finishMat);
      stringer.position.set(x,(base+top)/2-.16,z);
      stringer.rotation.set(0,local.yaw,slope,'YXZ');
    }
  }
  return group;
}
