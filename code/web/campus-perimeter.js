import * as THREE from './vendor/three/three.module.min.js';
import { sheaFrame } from './campus-shea-terrace.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js';
import { addTrees } from './landscape.js?v=street-survey-2';

const cube = new THREE.BoxGeometry();
const finish = color => new THREE.MeshStandardMaterial({color, roughness:.88});
const iron = finish(0x464f49), stone = finish(0xc5bfad), shrubs = finish(0x526638);
const length = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
const mix = (a,b,t) => a.map((x,i)=>x+(b[i]-x)*t);
const along = new THREE.Vector3(1,0,0);

// The returns follow the long axis of the hall. Regrade only the landward
// side outside the fountain court. The contour bends around each L-shaped wall.
export function gradeWestReturns(hall,layout,reference) {
  if (!hall || !layout) return (_x,_z,y)=>y;
  const frame=sheaFrame(hall.footprint_xz_m);
  const levels=layout.terrace_levels_m;
  return (x,z,y)=>{
    if(x < -860 || x > -700 || z < 390 || z > 510) return y;
    const [u,v]=frame.toLocal(x,z);
    const margin=Math.min(u-50.5,84-u,v+9,59-v);
    if(margin<=0) return y;
    let elevation=levels[0];
    for (const [i,[,[a,b]]] of layout.wall_returns_uv_m.entries()) {
      elevation+=(levels[i+1]-levels[i])*THREE.MathUtils.smoothstep(Math.max(u-a,v-b),-.97,.97);
    }
    return THREE.MathUtils.lerp(y,elevation-reference,THREE.MathUtils.smoothstep(margin,0,6));
  };
}

// Pickets share a draw call. A continuous panel follows each short interval
// of the terrain for collision, even when the camera hides vegetation.
export function addWestPerimeter(group,terrain,spec,hall,tintRing,edges) {
  if(!spec || !hall) return;
  const frame = sheaFrame(hall.footprint_xz_m);
  const uv = p => frame.point(...p);
  const h = p => terrain.heightAt(...p);
  const pose = new THREE.Object3D();
  const bars=[], leaves=[], coping=[];
  function batch(name,geo,mat,matrices) {
    const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  function span(a,b,base,top,width,material,name,visible=true) {
    const obj = new THREE.Mesh(cube,material);
    obj.position.set((a[0]+b[0])/2,(base+top)/2,(a[1]+b[1])/2);
    obj.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);
    obj.scale.set(length(a,b),top-base,width);
    obj.name=name;
    obj.visible=visible;
    obj.userData.walkBlocker=obj.userData.walkSolid=true;
    obj.castShadow=obj.receiveShadow=visible;
    group.add(obj);
    return obj;
  }
  function rail(a,b,y1,y2,width,rows=bars) {
    const axis=new THREE.Vector3(b[0]-a[0],y2-y1,b[1]-a[1]);
    pose.position.set((a[0]+b[0])/2,(y1+y2)/2,(a[1]+b[1])/2);
    pose.scale.set(axis.length(),width,width);
    pose.quaternion.setFromUnitVectors(along,axis.normalize());
    pose.updateMatrix();
    rows.push(pose.matrix.clone());
  }
  function intervals(line,pitch,fn) {
    for(let i=1;i<line.length;i++) {
      const a=line[i-1], b=line[i], n=Math.ceil(length(a,b)/pitch);
      for(let j=0;j<n;j++) fn(mix(a,b,j/n),mix(a,b,(j+1)/n),j);
    }
  }
  for(const feature of [...spec.fences,spec.gate]) {
    const gate=feature.kind==='gate';
    intervals(feature.line_xz_m,gate?4:2.35,(a,b)=>{
      const y=h(a),v=h(b),height=gate?1.84:1.65;
      const panel=span(a,b,Math.min(y,v)-.45,Math.max(y,v)+height,.07,iron,feature.kind,false);
      panel.userData.perimeter=feature.id;
      for(const dy of [.15,height-.09]) rail(a,b,y+dy,v+dy,.051);
      const n=Math.ceil(length(a,b)/.156);
      for(let i=0;i<=n;i++) {
        const p=mix(a,b,i/n),top=y+(v-y)*i/n+height;
        const post=i===0||i===n;
        rail(p,p,h(p)+(post?-.08:.085),top+(post ? .035 : -.09),post ? .085 : .025);
      }
    });
  }
  // The Loyola entrance walls and Lot F wall are built by their own modules.
  // Each physical span also blocks movement when the detail is culled.
  const masonry=[], trim=[], timber=[], screens=[], gates=[], hedge=[], tips=[], trees=[];
  function block(a,b,low,high,width,rows) {
    const mid=mix(a,b,.5);
    pose.position.set(mid[0],(low+high)/2,mid[1]);
    pose.rotation.set(0,-Math.atan2(b[1]-a[1],b[0]-a[0]),0);
    pose.scale.set(length(a,b),high-low,width);
    pose.updateMatrix();
    rows.push(pose.matrix.clone());
  }
  for(const {id,finish:style,height_m:height,line_xz_m:line} of edges?.segments ?? []) {
    const gate=style==='closed-gate', wood=style==='timber', wall=style==='lattice';
    const green=style==='hedge', mesh=style==='mesh';
    intervals(line,gate?2.7:2.42,(a,b,k)=>{
      const y=h(a),v=h(b),low=Math.min(y,v),top=Math.max(y,v)+height;
      const panel=span(a,b,low-.32,top,wall ? .28 : .13,iron,id,false);
      panel.userData.perimeter=id;
      // The outside belt stays off the service lane between the courts and homes.
      const d=length(a,b), dx=(b[1]-a[1])/d, dz=(a[0]-b[0])/d;
      if(green || mesh || style==='existing') {
        for(let i=0;i<3;i++){
          const p=mix(a,b,(i+.5)/3), seed=p[0]*.73+p[1]*1.38;
          const x=p[0]+dx*.82,z=p[1]+dz*.82;
          const size=(green?1.27:1.04)+.13*Math.sin(seed);
          pose.position.set(x,h([x,z])+size*.81,z);
          pose.rotation.set(0,seed,0);
          pose.scale.set(.94,size,.88);
          pose.updateMatrix();
          (Math.cos(seed)>.4?tips:hedge).push(pose.matrix.clone());
        }
        if(k%9===4 && style!=='existing'){
          const p=[a[0]+dx*2.1,a[1]+dz*2.1];
          trees.push({xz_m:p,ground_m:h(p),form:'broadleaf',radius_m:3.2+.7*Math.sin(k),height_m:8+Math.cos(k)});
        }
      }
      if(style==='existing') return;
      if(wall || wood) {
        const sill=top-(wall ? .46:.31);
        if(wall) {
          block(a,b,low-.22,sill,.27,masonry);
          block(a,b,sill-.04,sill+.05,.32,trim);
        } else {
          const n=Math.ceil(d/.165);
          for(let i=0;i<n;i++)block(mix(a,b,i/n),mix(a,b,(i+.95)/n),low-.12,sill,.09,timber);
        }
        const rows=wall?trim:timber;
        for(const p of [a,b])rail(p,p,h(p)-.09,top+.04,.116,rows);
        for(const dy of [sill,top])rail(a,b,dy,dy,.076,rows);
        const n=Math.ceil(d/.24);
        for(let i=0;i<n;i++){
          const p=mix(a,b,i/n),q=mix(a,b,(i+1)/n);
          rail(p,q,sill,top,.031,rows);
          rail(q,p,sill,top,.031,rows);
        }
        return;
      }
      for(const p of [a,b])rail(p,p,h(p)-.07,h(p)+height+.02,gate ? .115 : .075);
      for(const dy of [.14,height-.07])rail(a,b,y+dy,v+dy,.056);
      if(gate || style==='screen'){
        block(mix(a,b,.015),mix(a,b,.985),low+.11,top-.08,.041,gate?gates:screens);
        if(gate) rail(a,b,k?top-.13:low+.15,k?low+.15:top-.13,.071);
        return;
      }
      const n=Math.ceil(d/.24);
      for(let i=1;i<n;i++){
        const p=mix(a,b,i/n),g=y+(v-y)*i/n;
        rail(p,p,g+.075,g+height-.07,.018);
      }
      for(let dy=.36;dy<height-.14;dy+=.24)rail(a,b,y+dy,v+dy,.017);
    });
  }
  if(masonry.length)batch('Campus boundary · block wall',cube,stone,masonry);
  if(trim.length)batch('Campus boundary · coping and lattice',cube,finish(0xe2d8c4),trim);
  if(screens.length)batch('East parking · windscreen',cube,finish(0x434847),screens);
  if(timber.length)batch('East annex · slats',cube,finish(0x705649),timber);
  if(gates.length)batch('W 80th · closed double gate',cube,finish(0x365343),gates);
  const leaf=new THREE.IcosahedronGeometry(1,1);
  if(hedge.length)batch('Boundary hedge',leaf,finish(0x405a31),hedge);
  if(tips.length)batch('Boundary hedge · growth',leaf,shrubs,tips);
  batch('Campus boundary · pickets, sports mesh and double gate',cube,iron,bars);
  function paint(line,width,lift,kind,color,name) {
    const points=[];
    for(let i=1;i<line.length;i++) drapedStrip(points,line[i-1],line[i],width,terrain,lift,.01,true);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geo.computeVertexNormals();
    setGroundUV(geo);
    const mesh=new THREE.Mesh(geo,groundMaterial(kind,color));
    mesh.name=name;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  // Local context only. None of these meshes enters the navigation graph.
  const [campion]=spec.roads;
  const circle=campion.line_xz_m[0];
  const apron=Array.from({length:48},(_,i)=>[circle[0]+spec.turnaround.radius_m*Math.cos(i*Math.PI/24),
    circle[1]+spec.turnaround.radius_m*Math.sin(i*Math.PI/24)]);
  group.add(tintRing(apron,[],terrain,.122,groundMaterial('asphalt',0x88847a),'Campion Drive · turning circle'));
  for(const road of spec.roads) {
    // One ribbon with a shared mitre at each bend avoids cracks between quads.
    const line=road.line_xz_m;
    const normals=line.slice(1).map((p,i)=>[(p[1]-line[i][1])/length(p,line[i]),(line[i][0]-p[0])/length(p,line[i])]);
    const edge=width=>line.map((p,i)=>{
      const a=normals[i-1]??normals[0],b=normals[i]??normals.at(-1);
      const k=width/(1+a[0]*b[0]+a[1]*b[1]);
      return p.map((x,j)=>x+(a[j]+b[j])*k);
    });
    for(const [w,lift,mat] of [[road.width_m+.48,.088,stone],[road.width_m,.108,groundMaterial('asphalt',0x88847a)]]) {
      group.add(tintRing([...edge(w/2),...edge(-w/2).reverse()],[],terrain,lift,mat,road.label));
    }
  }
  const gate=spec.gate.line_xz_m;
  const drive=spec.roads[2].line_xz_m[0];
  paint([drive,gate[1],[-396,126.6]],6.9,.165,'pavers',0xad9f8a,'Fordham · gated return');
  group.add(tintRing([[-400,114.6],[-395.6,113.9],[-392,115.8],[-392,125],[-395,130],[-400,128]],
    [],terrain,.17,groundMaterial('pavers',0xb9aa91),'Hughes · field apron'));
  const layout=spec.upper_edge;
  const [first,last]=layout.posts_xz_m;
  for(let i=0;i<layout.post_count;i++) {
    const p=mix(first,last,i/(layout.post_count-1));
    span([p[0]-.105,p[1]],[p[0]+.105,p[1]],h(p)-.06,h(p)+.72,.21,stone,'Altavan · short post');
  }
  const lawn=groundMaterial('grass',0x829555);
  group.add(tintRing([uv([76,-261]),[-628,216],[-657,311],[-663,356],[-663,391],
    [-698,414],[-751,434],[-759,447],[-742,480],uv([77,54])],[],terrain,.049,lawn,'Altavan · grass slope'));
  paint([[-658,318.3],[-662,318.3]],3.6,.098,'concrete',0xc7bdab,'Altavan · verge pad');
  paint([[-748,437],[-751,433]],5.6,.138,'concrete',0xc7bdab,'Campion · closed fence apron');
  function bush(p,i) {
    pose.position.set(p[0],h(p)+.33,p[1]);
    pose.scale.set(.62+.17*Math.sin(i),.51+.09*Math.cos(i),.7);
    pose.rotation.set(0,i*1.32,0);
    pose.updateMatrix();
    leaves.push(pose.matrix.clone());
  }
  // Grass wraps around the ends of the three walls toward the bluff.
  group.add(tintRing([[50.5,31.9],[76.9,31.9],[76.9,56],[62,56],[53,48]].map(uv),[],
    terrain,.046,lawn,'University Hall · south return garden'));
  for(const [i,line] of layout.wall_returns_uv_m.entries()) {
    const points=line.map(uv);
    intervals(points,2.4,(a,b)=>{
      const top=p=>{
        const [,v]=frame.toLocal(...p);
        return Math.max(h(p),v>0?layout.terrace_levels_m[i+1]-terrain.referenceElevation:h([p[0]+.81,p[1]+.41]))+.44;
      };
      const ya=top(a),yb=top(b);
      span(a,b,Math.min(h(a),h(b))-3.3,Math.max(ya,yb),.36,stone,'University Hall · retaining wall');
      rail(a,b,ya,yb,.43,coping);
    });
    const [[x,z],[u,v]]=line;
    group.add(tintRing([[x-8,z],[x,z],[u,v-.2],[u-8,v-.2]].map(uv),[],terrain,.064,
      lawn,'University Hall · planted terrace '+(i+1)));
  }
  batch('University Hall · wall coping',cube,stone,coping);
  paint([[84,-251],[84,40]].map(uv),1.16,.102,'concrete',0xb2ac93,'University Hall · garden maintenance strip');
  for(let v=-253;v<43;v+=1.48) {
    if(layout.hedge_along_m.some(t=>Math.abs(v-t)<1.35)) continue;
    bush(uv([79.8+.46*Math.sin(v),v]),v);
    if(Math.abs(v%17)<1.48) {
      const p=uv([78.6,v]);
      trees.push({xz_m:p,ground_m:h(p),form:'broadleaf',radius_m:2.2,height_m:5.5});
    }
  }
  for(const v of layout.hedge_along_m) paint([[77.4,v],[84,v]].map(uv),1.45,.105,'pavers',0xb9a382,'University Hall · planting break');
  for(const line of [[[-407,126],[-427,126]], [[-402,113],[-408,113]], [[-397,135],[-395,139]],
      [[-398,112.6],[-395,109]], [[-404.7,128.9],[-408.8,122.6]], [[-399,129],[-404,124]],
      [[-758,442],[-754,453]], [[-739,430],[-727,427]], [[-676,313],[-672,302]]]) {
    intervals(line,1.14,(a,b,i)=>bush(a,i));
  }
  batch('West perimeter · low shrubs',new THREE.IcosahedronGeometry(1,1),shrubs,leaves);
  addTrees(group,trees,shrubs);
}
