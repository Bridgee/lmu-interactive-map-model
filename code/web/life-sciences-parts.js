import * as THREE from './vendor/three/three.module.min.js';

// Shared finishes and building parts for the Life Sciences modules: boxes, bars, guards with steel mesh and walkable flights.
const colours = { panel:0xd3d4d1, joint:0x8d9293, white:0xe7e8e4, steel:0x9fa6a7, band:0x7d8890, concrete:0xb1ada3, dark:0x30383c, glass:0x55717c, glassLight:0x7a97a1 };
export const finish = Object.fromEntries(Object.entries(colours).map(([name,color]) => [name,
  new THREE.MeshStandardMaterial({ color, roughness:name.startsWith('glass') ? .32 : .8, metalness:name==='steel' ? .2 : 0 })]));
finish.lip = new THREE.MeshStandardMaterial({ color:0xe9eae7, roughness:.55, metalness:.1, side:THREE.DoubleSide });
finish.guardGlass = new THREE.MeshStandardMaterial({ color:0xb9d3d0, transparent:true, opacity:.34, roughness:.1, side:THREE.DoubleSide, depthWrite:false });
for (const name of ['glass','glassLight']) {
  finish[name].emissive.setHex(0xb4946c); finish[name].emissiveIntensity=0; finish[name].userData.nightGlow='evening';
}
export const box = new THREE.BoxGeometry(1,1,1), round = new THREE.CylinderGeometry(1,1,1,20), tube = new THREE.CylinderGeometry(1,1,1,8);


export function partsFor(group) {
  const add=(name,shape,material,position=[0,0,0],size=[1,1,1],role)=>{
    const mesh=new THREE.Mesh(shape,material);
    mesh.name=name; mesh.position.set(...position); mesh.scale.set(...size);
    mesh.receiveShadow=true; mesh.castShadow=size[1]>.12;
    if (role) mesh.userData[role]=true;
    group.add(mesh); return mesh;
  };
  const bar=(name,material,a,b,r,shape=tube)=>{
    const start=new THREE.Vector3(...a), way=new THREE.Vector3(...b).sub(start), length=way.length();
    const mesh=add(name,shape,material,start.addScaledVector(way,.5).toArray(),[r,length,r]);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),way.normalize()); return mesh;
  };
  const surface=(name,vertices,material)=>{
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); geometry.computeVertexNormals();
    return add(name,geometry,material);
  };
  const lines=(name,points,color,opacity=1)=>{
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const mesh=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity})); mesh.name=name; group.add(mesh);
  };
  const quad=(list,a,b,c,d)=>list.push(...a,...c,...b,...b,...c,...d);
  const many=(name,shape,material,items)=>{
    const batch=new THREE.InstancedMesh(shape,material,items.length), pose=new THREE.Object3D();
    batch.name=name; batch.castShadow=batch.receiveShadow=true;
    items.forEach(([x,y,z,w,h,d],i)=>{ pose.position.set(x,y,z); pose.scale.set(w,h,d); pose.updateMatrix(); batch.setMatrixAt(i,pose.matrix); });
    group.add(batch); return batch;
  };

  const wires=[];
  const guard=(points,{glass=false}={})=>{
    const lengths=[0]; for (let i=1;i<points.length;i++) lengths.push(lengths.at(-1)+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));
    const total=lengths.at(-1), on=(s,h)=>{ s=THREE.MathUtils.clamp(s,0,total); const i=Math.max(1,lengths.findIndex(v=>v>=s-1e-6)), t=(s-lengths[i-1])/(lengths[i]-lengths[i-1]);
      const p=points[i].map((v,k)=>THREE.MathUtils.lerp(points[i-1][k],v,t)); return [p[0],p[1]+h,p[2]]; };
    const count=Math.max(1,Math.round(total/1.55));
    for (let i=0;i<=count;i++) {
      const s=i/count*total; bar('Terrace guard post',finish.steel,on(s,0),on(s,1.06),.019);
      if (i) { bar('Terrace guard · smooth top rail',finish.steel,on(s-total/count,1.06),on(s,1.06),.022); bar('Terrace guard · lower frame',finish.steel,on(s-total/count,.1),on(s,.1),.011); }
    }
    if (glass) { for (let i=0;i<count;i++) {
      const a=on(i/count*total+.03,.12), b=on((i+1)/count*total-.03,.12), list=[], up=([x,y,z])=>[x,y+.88,z];
      quad(list,up(a),up(b),a,b); surface('Glass guard panel',list,finish.guardGlass);
    } return; }
    for (let s=0;s<total;s+=.16) for (const way of [-1,1]) { const e=THREE.MathUtils.clamp(s+way*.9,0,total); wires.push(...on(s,.11),...on(e,.11+Math.abs(e-s))); }
  };
  const flight=(name,from,to,z1,z2,top,bottom,risers,axis)=>{       // from is the upper end
    const rise=(top-bottom)/risers, treads=risers-1, step=(to-from)/treads;
    for (let i=0;i<treads;i++) {
      const c=from+(i+.5)*step, y=top-(i+1)*rise, size=axis==='x'?[Math.abs(step)+.02,.34,z2-z1]:[z2-z1,.34,Math.abs(step)+.02];
      const mesh=add(name,box,finish.concrete,axis==='x'?[c,y-.17,(z1+z2)/2]:[(z1+z2)/2,y-.17,c],size,'walkSurface'); mesh.userData.walkStair=true;
    }
    for (const side of [z1+.09,z2-.09]) {
      const p=(c,y)=>axis==='x'?[c,y,side]:[side,y,c], count=Math.max(2,Math.round(Math.abs(to-from)/1.7));
      bar(name+' · handrail',finish.steel,p(from+step*.4,top-rise+.92),p(to-step*.4,bottom+rise+.92),.021);
      for (let i=0;i<=count;i++) { const t=i/count*.94+.03, c=from+(to-from)*t, y=top-(i===0?1:Math.min(treads,Math.floor(t*treads)+1))*rise; bar(name+' · rail post',finish.steel,p(c,y),p(c,THREE.MathUtils.lerp(top-rise,bottom+rise,t)+.92),.018); }
    }
  };
  // Call once after the last guard
  const meshPanels=(name)=>{
    const wireGeometry=new THREE.BufferGeometry(); wireGeometry.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
    const steelMesh=new THREE.LineSegments(wireGeometry,new THREE.LineBasicMaterial({color:0x8c9698,transparent:true,opacity:.32})); steelMesh.name=name; group.add(steelMesh);
  };
  return { add,bar,surface,lines,quad,many,guard,flight,meshPanels };
}
