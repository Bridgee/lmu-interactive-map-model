import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';

// One side of the installed outline, read clockwise from the January 2026 LMU photograph.
export const mane = [
  [0,320], [37,419], [39,313], [52,325], [60,342], [63,352], [72,360],
  [87,368], [99,378], [105,392], [108,378], [106,367], [100,358], [94,350],
  [90,338], [90,325], [84,311], [77,296], [164,344], [98,263], [200,280],
  [120,227], [134,228], [149,226], [163,219], [174,215], [188,218], [198,214],
  [209,205], [196,205], [181,199], [172,195], [162,192], [147,193], [131,198],
  [115,195], [197,134], [98,155], [159,72], [77,118], [85,105], [91,92],
  [96,78], [97,65], [98,54], [105,46], [91,49], [80,57], [72,73], [64,81],
  [54,87], [45,100], [39,111], [37,0], [0,89],
];
export const faceOpening = [[0,276],[44,289],[57,274],[70,255],[77,238],[81,220],[71,204],
  [56,185],[49,168],[48,153],[39,142],[24,130],[15,121],[0,123]];
export const symmetric = (half) => [...half, ...half.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
const path = 'lmu/spirit-mark/approach';
const entrance = 'lmu/spirit-mark/forecourt';
const apron = { width:4.9, near:5.75, far:-.85 };
// The terrace looks out along heading_degrees. Its own axes: u to the right of someone facing the mark, v from the mark back towards the path.
const turn = (entry) => -THREE.MathUtils.degToRad(entry.heading_degrees ?? 0);
const place = (entry,u,v) => {
  const [x,z]=entry.center_xz_m, c=Math.cos(turn(entry)), s=Math.sin(turn(entry));
  return [x+u*c+v*s,z-u*s+v*c];
};
const distance = (entry,[x,z]) => (x-entry.center_xz_m[0])*Math.sin(turn(entry))+(z-entry.center_xz_m[1])*Math.cos(turn(entry));
// The slabs run nearly level from the path, at most 1 in 20, and clear the ground everywhere
const planes = new WeakMap();
function plane(entry,terrain) {
  if (planes.has(terrain)) return planes.get(terrain);
  const ground=[];
  for (const u of [-.5,0,.5]) for (let k=0;k<=6;k++) {
    const v=THREE.MathUtils.lerp(apron.far,apron.near,k/6);
    ground.push([v,terrain.heightAt(...place(entry,u*apron.width,v))]);
  }
  const level=(k)=>(ground[k][1]+ground[k+7][1]+ground[k+14][1])/3;
  const slope=THREE.MathUtils.clamp((level(0)-level(6))/(apron.near-apron.far),-.05,.05);
  const height=Math.max(...ground.map(([v,y])=>y+v*slope))+.03;
  planes.set(terrain,{slope,height});
  return planes.get(terrain);
}
const frontGrade = (entry,terrain,v) => plane(entry,terrain).height - v*plane(entry,terrain).slope;

export function addSpiritMarkRoute(data, entry) {
  const endpoints = data.route_endpoints?.walk;
  const source = data.highways.find(({id})=>id===entry?.approach_way_id);
  const from = source?.centerline_xz_m[source.osm_node_ids.indexOf(entry.approach_osm_node)];
  if (!from || !endpoints || endpoints.some(({id})=>id===entry.endpoint)) return;
  data.highways.push({
    id:path, highway:'footway', pedestrian_candidate:true, surface:'paving_stones', width:2.7,
    authored_pavement:true, osm_node_ids:[entry.approach_osm_node,entrance],
    centerline_xz_m:[from,place(entry,0,4.1)], reference_alignment:entry.source_ids,
  });
  endpoints.push({id:entry.endpoint,label:'LMU Spirit Mark · Bluff overlook',node:entrance});
}

export function spiritMarkWalkProfile(data, entry, terrain) {
  const pathStart = data.highways.find(({id})=>id===path)?.centerline_xz_m[0];
  if (!entry || !pathStart) return [];
  const start = distance(entry,pathStart);
  return [{way_id:path,profile:{heightAt:(x,z)=>{
    const v=distance(entry,[x,z]);
    if (v<=apron.near) return frontGrade(entry,terrain,v);
    const t=THREE.MathUtils.clamp((v-apron.near)/(start-apron.near),0,1);
    return THREE.MathUtils.lerp(frontGrade(entry,terrain,apron.near),terrain.heightAt(x,z)+.11,t);
  }}}];
}

export function buildSpiritMark(entry, terrain) {
  const group=new THREE.Group();
  group.name=entry.name;
  const [x,z]=entry.center_xz_m;
  const [width,height,depth]=entry.sculpture_size_m;
  group.position.set(x,frontGrade(entry,terrain,0),z);
  group.rotation.y=turn(entry);
  function mesh(name,geometry,material,casts=true) {
    const piece=new THREE.Mesh(geometry,material);
    piece.name=name;
    piece.castShadow=casts;
    piece.receiveShadow=true;
    group.add(piece);
    return piece;
  }

  const outer=symmetric(mane).map(([u,v])=>new THREE.Vector2(u*width/418,v*height/419));
  const hole=symmetric(faceOpening).map(([u,v])=>new THREE.Vector2(u*width/418,v*height/419));
  const shape=new THREE.Shape(outer);
  shape.holes.push(new THREE.Path(hole));
  const crimson=new THREE.MeshStandardMaterial({
    color:0xb30c36, emissive:0x910025, emissiveIntensity:0, metalness:.11, roughness:.36,
  });
  crimson.userData.nightGlow='evening';
  const sides=new THREE.MeshStandardMaterial({color:0x730926,roughness:.41,metalness:.19});
  const emblem=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}).translate(0,0,-depth/2);
  const sculpture=mesh('Crimson metal mane with open lion face',emblem,[crimson,sides]);
  sculpture.userData.walkBlocker=true;
  sculpture.userData.placeId=entry.id;

  const {slope}=plane(entry,terrain);
  const pavingLength=apron.near-apron.far;
  const slab=(w,d,t,u,v)=>new THREE.BoxGeometry(w,t,d)
    .translate(u,-t/2,v).applyMatrix4(new THREE.Matrix4().set(1,0,0,0, 0,1,-slope,0, 0,0,1,0, 0,0,0,1));
  const charcoal=groundMaterial('stone',0x46474b);
  const bed=mesh('Dark grouted overlook paving',slab(apron.width,pavingLength,1.1,0,(apron.far+apron.near)/2)
    .translate(0,-.018,0),charcoal,false);
  bed.userData.walkSurface=true;
  const cols=7, rows=9, tileWidth=apron.width/cols, tileLength=pavingLength/rows;
  const sections=[[],[],[]];
  for(let j=0;j<rows;j++) {
    for(let i=0;i<cols;i++) {
      sections[(i*13+j*19+i*j)%sections.length].push(slab(tileWidth-.012,tileLength-.012,.032,
        (i+.5)*tileWidth-apron.width/2,apron.far+(j+.5)*tileLength));
    }
  }
  [0x54555a,0x4c4d51,0x58585b].forEach((color,i)=>{
    const geometry=mergeBuildingSolids(sections[i]);
    setGroundUV(geometry);
    mesh('Charcoal stone tile field',geometry,groundMaterial('stone',color),false);
  });
  const pale=groundMaterial('gravel',0xb6a283);
  const approach=[];
  drapedStrip(approach,place(entry,0,apron.near-.015),place(entry,0,apron.near+.82),4.9,terrain,(t)=>{
    const at=apron.near-.015+t*.835;
    return THREE.MathUtils.lerp(frontGrade(entry,terrain,at)-terrain.heightAt(...place(entry,0,at)),.10,t);
  });
  const approachGeo=new THREE.BufferGeometry();
  const localApproach=approach.map((coordinate,i)=>coordinate-[x,group.position.y,z][i%3]);
  approachGeo.setAttribute('position',new THREE.Float32BufferAttribute(localApproach,3));
  approachGeo.rotateY(-turn(entry));
  approachGeo.computeVertexNormals();
  setGroundUV(approachGeo);
  mesh('Pale aggregate apron at the Bluff path',approachGeo,pale,false).userData.walkSurface=true;

  const trim=new THREE.MeshStandardMaterial({color:0x43464a,metalness:.36,roughness:.51});
  const glass=new THREE.MeshStandardMaterial({color:0x8a9395,metalness:.13,roughness:.31,emissive:0xffa576,emissiveIntensity:0});
  glass.userData.nightGlow='evening';
  for(const side of [-1,1]) {
    mesh('Flush sculpture footing',new THREE.BoxGeometry(.26,.05,.31).translate(side*.39,.001,0),sides);
  }
  for(const u of [-1.03,0,1.03]) {
    const front=1.03, y=-slope*front;
    mesh('Recessed uplight rim',new THREE.CylinderGeometry(.114,.114,.025,16).translate(u,y+.008,front),trim,false);
    mesh('Recessed uplight glass',new THREE.CylinderGeometry(.086,.086,.008,14).translate(u,y+.024,front),glass,false);
  }

  const grasses=[[],[],[]];
  const point=(u,g,v)=>[u,g-group.position.y,v];
  for(const side of [-1,1]) {
    for(let row=0;row<7;row++) {
      const v=.14+row*.69;
      const u=side*(3.05+.24*Math.sin(row*2.4));
      const y=terrain.heightAt(...place(entry,u,v));
      for(let blade=0;blade<22;blade++) {
        const direction=blade*2.399;
        const spread=.57+.31*Math.sin(blade*7.19+row);
        const growth=.46+.48*Math.abs(Math.sin(row*2.18+blade));
        const dx=Math.cos(direction)*spread, dz=Math.sin(direction)*spread;
        grasses[blade%3].push(...point(u-.023,y,v),...point(u+.023,y,v),
          ...point(u+dx*.43,y+growth*.73,v+dz*.43),...point(u+.023,y,v),
          ...point(u+dx*.43+.013,y+growth*.73,v+dz*.43),...point(u+dx*.43,y+growth*.73,v+dz*.43),
          ...point(u+dx*.43,y+growth*.73,v+dz*.43),...point(u+dx*.43+.013,y+growth*.73,v+dz*.43),
          ...point(u+dx,y+growth,v+dz));
      }
    }
  }
  [0x727854,0x868363,0xa09a76].forEach((color,i)=>{
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(grasses[i],3));
    geometry.computeVertexNormals();
    mesh('Bluff overlook bordering bunchgrasses',geometry,
      new THREE.MeshStandardMaterial({color,roughness:.94,side:THREE.DoubleSide}));
  });
  return group;
}
