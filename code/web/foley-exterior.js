import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { groundMaterial,setGroundUV } from './campus-ground-material.js';

const cube=new THREE.BoxGeometry();
const plaster=new THREE.MeshStandardMaterial({color:0xe7e6df,roughness:.89});
const glaze=new THREE.MeshStandardMaterial({color:0x354750,roughness:.45});
const frame=new THREE.MeshStandardMaterial({color:0x545b58,roughness:.74});
glaze.userData.windowLight=true;

function placeBox(group,name,material,width,height,depth,x,y,z) {
  const mesh=new THREE.Mesh(cube,material);
  mesh.name=name;
  mesh.scale.set(width,height,depth);
  mesh.position.set(x,y,z);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

let moldingTexture;
function moldedPanels() {
  const material=plaster.clone();
  if (typeof document==='undefined') return material;
  if (!moldingTexture) {
    const canvas=document.createElement('canvas');
    canvas.width=128;
    canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#eae8dd';
    ctx.fillRect(0,0,128,256);
    for (const [x,y] of [[64,128],[0,0],[128,0],[0,256],[128,256]]) {
      ctx.beginPath();
      ctx.moveTo(x,y-122);ctx.lineTo(x+59,y-97);ctx.lineTo(x+59,y+97);
      ctx.lineTo(x,y+122);ctx.lineTo(x-59,y+97);ctx.lineTo(x-59,y-97);ctx.closePath();
      ctx.strokeStyle='#cecdc1';ctx.lineWidth=5;ctx.stroke();
      ctx.strokeStyle='#faf8ed';ctx.lineWidth=2;ctx.stroke();
    }
    moldingTexture=new THREE.CanvasTexture(canvas);
    moldingTexture.colorSpace=THREE.SRGBColorSpace;
    moldingTexture.wrapS=moldingTexture.wrapT=THREE.RepeatWrapping;
    moldingTexture.anisotropy=8;
    moldingTexture.repeat.set(1/.75,1/2.5);
  }
  material.map=moldingTexture;
  return material;
}

export function buildFoleyExterior(terrain,base,roof,layout) {
  const group=new THREE.Group();
  group.name='Foley Building · pointed arcades and patterned exterior walls';
  const panels=moldedPanels();
  for (const {side,from_xz_m:from,to_xz_m:to,wall_offset_m:wall,bays,entrance} of layout) {
    const edge=new THREE.Group();
    edge.name='Foley '+side+' · arcade';
    const length=Math.hypot(to[0]-from[0],to[1]-from[1]);
    const ux=(to[0]-from[0])/length, uz=(to[1]-from[1])/length;
    edge.position.set(from[0],0,from[1]);
    edge.rotation.y=-Math.atan2(uz,ux);
    group.add(edge);
    const grade=(along,offset)=>terrain.heightAt(from[0]+ux*along-uz*offset,from[1]+uz*along+ux*offset)-base+.17;
    const member=(name,material,w,h,d,a,y,o)=>placeBox(edge,'Foley '+side+' · '+name,material,w,h,d,a,y,o);
    const ribPositions=[];
    for(let along=.22;along<length-.18;along+=.43) {
      ribPositions.push([along,roof-.14,wall*.53,.15,.19,wall+.19]);
    }
    const pitch=length/bays;
    for(let i=0;i<=bays;i++) {
      const a=i*pitch;
      const bottom=grade(a,.16), spring=roof-3.13;
      const post=member('slender arcade column',plaster,.148,spring-bottom,.15,a,(spring+bottom)/2,.16);
      post.userData.walkBlocker=true;
      if(i===bays) continue;
      for(const direction of [-1,1]) {
        const start=a+(direction>0 ? pitch : 0);
        const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(start,spring,.16),
          new THREE.Vector3(start-direction*pitch*.19,roof-.82,.16),
          new THREE.Vector3(a+pitch/2,roof-.40,.16));
        const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,12,.077,7,false),plaster);
        mesh.name='Foley '+side+' · pointed arcade arch';
        mesh.castShadow=mesh.receiveShadow=true;
        edge.add(mesh);
      }
    }
    member('roof fascia',plaster,length+.12,.215,.214,length/2,roof-.105,-.06);
    member('solid inner canopy soffit',plaster,length+.14,.19,wall-.90,length/2,roof-.102,(wall+1.0)/2);
    const ribs=new THREE.InstancedMesh(cube,plaster,ribPositions.length);
    const pose=new THREE.Object3D();
    ribPositions.forEach(([x,y,z,w,h,d],index)=>{
      pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.updateMatrix();
      ribs.setMatrixAt(index,pose.matrix);
    });
    ribs.name='Foley '+side+' · open canopy ribs';
    ribs.castShadow=ribs.receiveShadow=true;
    edge.add(ribs);
    const bottom=grade(length/2,wall)-.08, height=roof-.25-bottom;
    const masonry=new THREE.PlaneGeometry(length-.06,height).rotateY(Math.PI);
    const position=masonry.attributes.position, uv=masonry.attributes.uv;
    for(let i=0;i<position.count;i++) uv.setXY(i,position.getX(i)+length/2,position.getY(i)+height/2);
    const relief=new THREE.Mesh(masonry,panels);
    relief.name='Foley '+side+' · interlocking elongated hexagonal relief';
    relief.receiveShadow=true;
    relief.userData.buildingPickable=true;
    relief.position.set(length/2,bottom+height/2,wall-.044);
    edge.add(relief);
    if(!entrance) continue;
    const center=(entrance.from_m+entrance.to_m)/2;
    const width=entrance.to_m-entrance.from_m;
    const depth=wall-.125, threshold=grade(center,depth);
    member('tall dark entrance assembly',frame,width+.18,roof-threshold-.83,.12,center,
      (roof+threshold-.83)/2,depth);
    member('entrance glazing',glaze,width,roof-threshold-.98,.064,center,(roof+threshold-.98)/2,depth-.08);
    for(const u of [-width*.31,0,width*.31]) {
      member('entrance vertical glazing mullion',frame,.059,roof-threshold-.98,.067,
        center+u,(roof+threshold-.98)/2,depth-.124);
    }
    for(const y of [threshold+2.42,threshold+4.31,roof-2.73]) {
      member('entrance glazing transom',frame,width,.078,.066,center,y,depth-.125);
    }
    for(const u of [-.229,.229]) member('entrance door pull',frame,.035,.247,.072,center+u,
      threshold+1.02,depth-.181);
    for(const offset of entrance.slit_group_offsets_m) {
      for(const y of [roof-1.77,roof-4.52,roof-7.32]) for(const slit of [-.50,-.17,.17,.50]) {
        member('divided vertical window',glaze,.246,1.18,.066,center+offset+slit,y,depth+.027);
      }
    }
  }
  return group;
}

export function buildFoleyPaving(terrain,layout,basin) {
  const { outline_xz_m:outer, circle_origin_xz_m:origin, spacing_m:spacing, radius_m:radius }=layout;
  const [left,north,right,south]=basin;
  const concrete=groundMaterial('stone',0x68696b);
  if(typeof document!=='undefined') {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    const radiusPx=256*radius/spacing;
    ctx.fillStyle='#68696c';
    ctx.fillRect(0,0,256,256);
    ctx.beginPath();ctx.arc(128,128,radiusPx,0,Math.PI*2);ctx.fillStyle='#d0c8b8';ctx.fill();
    ctx.strokeStyle='#a39b8b';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(128,128,radiusPx-1,0,Math.PI*2);ctx.stroke();
    const pattern=new THREE.CanvasTexture(canvas);
    pattern.colorSpace=THREE.SRGBColorSpace;
    pattern.wrapS=pattern.wrapT=THREE.RepeatWrapping;
    pattern.repeat.setScalar(1/spacing);
    pattern.offset.set(.5-origin[0]/spacing,.5-origin[1]/spacing);
    pattern.anisotropy=8;
    concrete.map=pattern;
    concrete.color.setHex(0xffffff);
  }
  const pool=[[left,north],[right,north],[right,south],[left,south]];
  const paving=tintRing(outer,[pool],terrain,.171,concrete,'Foley Pond · round inlaid concrete paving and dark joints');
  if(concrete.map) setGroundUV(paving.geometry);
  paving.userData.walkSurface=true;
  return paving;
}

export function buildFoleySouthSteps(terrain,layout) {
  const group=new THREE.Group();
  group.name='Foley Pond · steps to the southwest arcade';
  const length=layout.to_x_m-layout.from_x_m;
  const depth=length/layout.risers;
  const y0=layout.lower_elevation_m-terrain.referenceElevation;
  const y1=layout.upper_elevation_m-terrain.referenceElevation;
  const rise=(y1-y0)/layout.risers;
  const { center_z_m:z,width_m:width }=layout;
  const concrete=groundMaterial('concrete',0xc4bdb0);
  const railGeometry=new THREE.CylinderGeometry(.020,.020,1,8);
  function rail([x,y,az],[u,v,bz]) {
    const start=new THREE.Vector3(x,y,az), end=new THREE.Vector3(u,v,bz);
    const axis=end.clone().sub(start);
    const mesh=new THREE.Mesh(railGeometry,frame);
    mesh.position.copy(start).lerp(end,.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.clone().normalize());
    mesh.scale.y=axis.length();
    mesh.name='Foley · southwest stair handrail';
    mesh.userData.walkBlocker=true;
    mesh.castShadow=true;
    group.add(mesh);
  }
  for(let i=0;i<layout.risers;i++) {
    const x=layout.from_x_m+(i+.5)*depth;
    const top=y0+(i+1)*rise;
    const underside=Math.min(terrain.heightAt(x,z)-.14,top-.18);
    placeBox(group,'Foley · south stair concrete riser',plaster,depth,top-underside,width,x,(top+underside)/2,z);
    const tread=new THREE.PlaneGeometry(depth,width).rotateX(-Math.PI/2);
    tread.translate(x,top+.003,z);
    setGroundUV(tread);
    const mesh=new THREE.Mesh(tread,concrete);
    mesh.name='Foley · south stair tread';
    mesh.receiveShadow=true;
    mesh.userData.walkSurface=true;
    group.add(mesh);
  }
  const side=z+.5*width-.09;
  const lower=[layout.from_x_m+.08,y0+rise+.91,side];
  const upper=[layout.to_x_m-.04,y1+.91,side];
  rail(lower,upper);
  rail([lower[0],y0+rise,side],lower);
  rail([upper[0],y1,side],upper);
  return group;
}
