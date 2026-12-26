import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial } from './campus-ground-material.js';
import { tintRing } from './campus-fields.js?v=b6a';

const mat=(color,roughness=.92)=>new THREE.MeshStandardMaterial({color,roughness});
const rim=mat(0xbcb9ac,.57), pale=mat(0xd0c6b4), soffit=mat(0xb8af9d);
const glazing=mat(0x4d5c5e,.59), frame=mat(0x706b5e,.59), light=mat(0xe2d5b6);
glazing.userData.windowLight='evening';
const box=new THREE.BoxGeometry();

function part(group,name,finish,x,y,z,w,h,d) {
  const mesh=new THREE.Mesh(box,finish);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

export function buildLeaveySouthCourtFacade(layout,local) {
  const group=new THREE.Group();
  group.name='Leavey Hall · southern court canopy and exterior doorway';
  const [A,B]=layout.wall_xz_m;
  const wall=x=>THREE.MathUtils.lerp(A[1],B[1],(x-A[0])/(B[0]-A[0]));
  const x=layout.canopy_center_x_m, edge=wall(x);
  const depth=layout.canopy_depth_m,width=layout.canopy_width_m;
  const front=local(layout.canopy_elevation_m), back=local(layout.canopy_wall_elevation_m);
  const tilt=Math.atan2(back-front,depth);
  const sheet=part(group,'Leavey Hall south · folded metal canopy',rim,x,(front+back)/2-.046,edge+depth/2,width,.092,depth+.12);
  sheet.rotation.x=tilt;
  part(group,'Leavey Hall south · shallow canopy fascia',rim,x,front-.109,edge+depth+.027,width+.068,.166,.086);
  part(group,'Leavey Hall south · sheltered canopy underside',soffit,x,(front+back)/2-.144,edge+depth*.52,width-.078,.099,depth*.99)
    .rotation.x=tilt;
  for(const side of [-1,1]){
    part(group,'Leavey Hall south · wall end flashing',pale,x+side*(width/2-.039),(front+back)/2-.078,edge+depth*.53,.10,.16,depth+.04)
      .rotation.x=tilt;
  }
  for(const dx of [-1.76,0,1.76]){
    part(group,'Leavey Hall south · exterior soffit fixture',light,x+dx,front-.227,edge+depth*.64,.136,.055,.136);
  }

  const door=layout.door_center_x_m, z=wall(door), sill=local(layout.threshold_m), w=layout.door_width_m;
  part(group,'Leavey Hall south · recessed double door surround',pale,door,sill+1.17,z+.045,w+.27,2.37,.126);
  part(group,'Leavey Hall south · glass door with transom',glazing,door,sill+1.15,z+.12,w,2.25,.083);
  for (const dx of [-w/2,0,w/2]) part(group,'Leavey Hall south · door jamb and stile',frame,door+dx,sill+1.15,z+.18,.059,2.29,.05);
  for (const h of [.137,.98,1.94,2.28]) part(group,'Leavey Hall south · door rail',frame,door,sill+h,z+.18,w,.061,.062);
  for (const dx of [-.14,.14]) part(group,'Leavey Hall south · door pull',rim,door+dx,sill+1.046,z+.218,.027,.265,.048);
  part(group,'Leavey Hall south · shallow concrete threshold',pale,door,sill-.075,z+.312,w+.22,.15,.62)
    .userData.walkSurface=true;
  return group;
}

export function buildLeaveySouthCourtGround(layout, terrain) {
  const group=new THREE.Group();
  group.name='Leavey Hall · McKay-side courtyard garden and paths';
  const warmSlab=groundMaterial('concrete',0xbeb2a0);
  for(const ring of layout.paving_xz_m) {
    const path=tintRing(ring,[],terrain,.093,warmSlab,'Leavey Hall south · warm concrete approach');
    path.userData.walkSurface=true;
    group.add(path);
  }
  group.add(tintRing(layout.lawn_xz_m,[],terrain,.087,groundMaterial('grass',0x718758),
    'Leavey Hall south · sheltered lawn'));
  group.add(tintRing(layout.shrub_bed_xz_m,[],terrain,.095,groundMaterial('soil',0x746656),
    'Leavey Hall south · mulch beneath shrubs'));

  const form=new THREE.IcosahedronGeometry(1,1);
  const shades=[mat(0x5f744d),mat(0x496443),mat(0x738252)];
  function plant(mesh,x,z,y,w,h,d) {
    mesh.position.set(x,terrain.heightAt(x,z)+y,z);
    mesh.scale.set(w,h,d);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  const [start,end]=layout.shrub_centerline_xz_m;
  for(let i=0;i<13;i++){
    const t=i/12, x=THREE.MathUtils.lerp(start[0],end[0],t)+Math.sin(i*2.3)*.17;
    const z=THREE.MathUtils.lerp(start[1],end[1],t);
    plant(new THREE.Mesh(form,shades[i%3]),x,z,.29,.57,.38+.07*Math.cos(i*2.5),.48);
  }
  const blossom=[mat(0x974d3c),mat(0xb46042),mat(0xa55440)];
  for(const [i,[x,z]] of layout.flower_centers_xz_m.entries()){
    plant(new THREE.Mesh(form,shades[i%3]),x,z,.23,.36,.26,.33);
    for(let k=0;k<6;k++){
      const a=Math.PI*k/3;
      plant(new THREE.Mesh(form,blossom[k%3]),x+.22*Math.cos(a),z+.22*Math.sin(a),.37+.04*Math.sin(k*3.2),.078,.061,.076);
    }
  }
  return group;
}
