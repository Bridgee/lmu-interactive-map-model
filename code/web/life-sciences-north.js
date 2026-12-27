import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { signLettering } from './campus-sign-lettering.js';
import { box, round, finish, partsFor } from './life-sciences-parts.js?v=b5m';
import { northSteps } from './life-sciences-court.js?v=b8a';

// Street side and north end of the Life Sciences Building: level-two terrace, stairs up to the roof garden and down to the
// passage, glazing, wall panels and the photovoltaic canopy. Positions and heights (NAVD88 metres) are read from USGS B23
// lidar, the look from street photographs of May 2024. Panel joints, window rhythm south of z -10 and furniture are schematic.
const stepLamp = new THREE.MeshStandardMaterial({ color:0xd9c39a, emissive:0xffc98c, emissiveIntensity:0, roughness:.6 }); stepLamp.userData.nightGlow='evening';
export const NORTH = {
  roof:60.83, deck:51.40, soffit:50.90, third:55.45,
  east:-92.93, inner:-103, end:-29.08, glazing:-22.3,       // the second floor stands back under the third
  terrace:{ west:-103.9, east:-91, north:-39, south:-17.4 },
  lip:{ east:-88.45, north:-41.2, y:50.2 },
};
export const PODIUM = [
  { ground:[-137.4,57.3], upper:[-134,60.9] }, { ground:[-137.4,66.6], upper:[-134,66.6] }, { ground:[-108,57.3], upper:[-108,60.9] },
];
const faceX = (z) => THREE.MathUtils.mapLinear(z,-29.084,81.638,-92.926,-92.797);
export const canopyAt = (z) => 65.75-.0296*(z+37.5);
const canopy = { west:-102.6, east:-88.6, north:-37.6, south:84.2 };

export function lifeSciencesStoreys(footprint, height) {
  const local = (elevation) => elevation-NORTH.roof+height;
  const corner = footprint.findIndex(([x,z]) => Math.abs(x+92.93)<.2 && Math.abs(z+29.08)<.2);
  if (corner<0) return null;
  const before=footprint.slice(0,corner+1), after=footprint.slice(corner+2), [westX,westZ]=footprint[corner+1];
  // Above the ground floor the south wing stands back behind its planted podium
  const upper=(ring)=>ring.map((point)=>PODIUM.find(({ground})=>Math.hypot(ground[0]-point[0],ground[1]-point[1])<.05)?.upper ?? point);
  return [
    // Ground floor, open passage under the north-west corner where the terrace stair comes down
    { ring:[...before,[-105.8,westZ],[-105.8,-22],[westX,-22],...after], from:null, to:local(NORTH.soffit) },
    { ring:[[-109.9,westZ],[westX,westZ],[westX,-24.9],[-109.9,-24.9]], from:null, to:local(NORTH.soffit) },
    { ring:upper([...footprint.slice(0,corner),[NORTH.east,NORTH.glazing],[NORTH.inner,NORTH.glazing],[NORTH.inner,westZ],[westX,westZ],...after]),
      from:local(NORTH.soffit), to:local(NORTH.third) },
    { ring:upper(footprint), from:local(NORTH.third), to:height },
  ];
}

export function dots(kind) {
  if (typeof document === 'undefined') return null;
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');
  if (kind==='perforated') {
    c.fillStyle='#cfd0cd'; c.fillRect(0,0,256,256); c.fillStyle='#4b5356';
    for (let i=0;i<8;i++) for (let j=0;j<8;j++) { c.beginPath(); c.arc(16+i*32,16+j*32,3.2+i*.75,0,7); c.fill(); }
  } else {                                      // cells of a glass-glass module, light shows between them
    c.clearRect(0,0,256,256); c.fillStyle='#1d2836';
    for (let i=0;i<4;i++) for (let j=0;j<4;j++) { c.beginPath(); c.roundRect(4+i*64,4+j*64,56,56,9); c.fill(); }
    c.fillStyle='#59626a'; c.fillRect(0,0,256,3); c.fillRect(0,253,256,3);
  }
  const map=new THREE.CanvasTexture(canvas); map.colorSpace=THREE.SRGBColorSpace; map.wrapS=map.wrapT=THREE.RepeatWrapping; map.anisotropy=8;
  return map;
}

// Glass photovoltaic modules. From below, light shows between the cells. From above the cells are only a shade lighter at their
// joints, so that they do not sparkle on a coarse screen
export function moduleMaterial() {
  const cells=dots('cells'), material=new THREE.MeshStandardMaterial({ color:cells?0xffffff:0x1d2836, map:cells, alphaTest:cells?.4:0, side:THREE.DoubleSide, roughness:.42, metalness:.15 });
  if (cells) material.onBeforeCompile=(shader)=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      if (gl_FrontFacing) diffuseColor=vec4(mix(vec3(.030,.047,.074),vec3(.0123,.0212,.0369),diffuseColor.a),1.);`);
  };
  return material;
}

// Fills the open strips between the rows once they get narrower than a few pixels. Only a picture for the browser: the exported
// model, walking and collisions keep the open rows
export function closeRowsFromAfar(surface,name,vertices) {
  if (typeof document === 'undefined') return;
  const material=new THREE.MeshStandardMaterial({ color:0x1d2836, transparent:true, depthWrite:false, side:THREE.DoubleSide, roughness:.42, metalness:.15 });
  // render_plan.cjs sets this to 1: simulators draw its tiles much smaller, without smoothing
  const always=material.userData.fromAfar={ value:0 };
  material.onBeforeCompile=(shader)=>{
    shader.uniforms.fromAfar=always;
    shader.fragmentShader='uniform float fromAfar;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float metresPerPixel=max(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
      diffuseColor.a*=.92*max(fromAfar,smoothstep(.07,.26,metresPerPixel));`);
  };
  const sheet=surface(name,vertices,material); sheet.castShadow=false; sheet.raycast=()=>{};
}

export function buildLifeSciencesNorth(terrain) {
  const group=new THREE.Group();
  group.name='Life Sciences · street front, terrace and photovoltaic canopy';
  group.userData.featureId='way/703233794';
  const at=(elevation)=>elevation-terrain.referenceElevation, ground=(x,z)=>terrain.heightAt(x,z);
  const { add,bar,surface,lines,quad,many,guard,flight,meshPanels }=partsFor(group);

  // Terrace deck with its folded white edge
  const {west,east,north,south}=NORTH.terrace, deck=at(NORTH.deck);
  const slab=(name,x1,z1,x2,z2,top,thick)=>add(name,box,finish.concrete,[(x1+x2)/2,top-thick/2,(z1+z2)/2],[x2-x1,thick,z2-z1],'walkSurface');
  slab('Terrace deck',west,north,east,NORTH.end+.02,deck,.5).userData.walkSolid=true;
  slab('Terrace deck under the third floor',NORTH.inner,NORTH.end,east,NORTH.glazing,deck,.5).userData.walkSolid=true;
  slab('Terrace deck beside the glazed corner',NORTH.east,NORTH.glazing,east,south,deck,.5).userData.walkSolid=true;
  const edge=[], joints=[];
  const fold=(points)=>{              // each point: top edge, lip, underside
    points.slice(1).forEach((b,i)=>{ const a=points[i];
      for (let k=0;k<3;k++) quad(edge,a[k],b[k],a[k+1],b[k+1]);
      if (!b.corner) joints.push(...b[1],...b[2]);
    });
  };
  const lipY=at(NORTH.lip.y), section=(x,z,dx,dz,rise=0,top=0)=>[[x,deck+rise+.02+top,z],[x,deck+rise-.36,z],
    [x+dx,lipY+rise,z+dz],[x-Math.sign(dx)*.4,at(NORTH.soffit)+rise-.62,z-Math.sign(dz)*.4]];
  const run=[];
  for (let z=south;z>north;z-=1.2) run.push(section(east,z,NORTH.lip.east-east,0));
  const mitre=section(east,north,NORTH.lip.east-east,NORTH.lip.north-north); run.push(mitre);
  const climb=(x)=>THREE.MathUtils.clamp((-103.3-x)/12.6,0,1)*(56-NORTH.deck);
  for (let x=east-1.1;x>-134;x-=1.1) {
    const garden=THREE.MathUtils.smoothstep(-x,114.5,116.5), depth=THREE.MathUtils.lerp(north,-40.3,garden);
    run.push(section(x,depth,0,NORTH.lip.north-depth,climb(x),climb(x)*.02));
  }
  fold(run);
  const end=run[0]; quad(edge,end[1],end[2],end[3],end[3]);
  const folded=surface('Terrace · folded white metal edge rising to the roof garden',edge,finish.lip); folded.castShadow=true;
  lines('Terrace · metal edge joints',joints,0xa4aaaa);

  // Guard with a smooth top rail, posts and steel mesh
  guard([[east-.12,deck,south],[east-.12,deck,north+.12],[west+.5,deck,north+.12]]);

  // Stairs: west along the north edge to the garden, and down to the ground passage
  flight('Garden stair on the north edge',-115.9,-103.9,-38.85,-36.65,at(55.94),deck,30,'x');
  add('Garden stair · concrete base',box,finish.concrete,[0,0,0],[1,1,1]).geometry=new THREE.ExtrudeGeometry(
    new THREE.Shape([[-116,at(55.55)],[-116,at(55.05)],[-103.6,at(50.9)],[-103.6,at(51.1)]].map(([x,y])=>new THREE.Vector2(x,y))),{depth:2.25,bevelEnabled:false}).translate(0,0,-38.87);
  const middle=at(50.31);
  flight('Terrace stair · upper steps',-103.9,-105.9,-36.3,-34.1,deck,middle,7,'x');
  add('Terrace stair · landing',box,finish.concrete,[-107.3,middle-.17,-35.2],[2.75,.34,2.2],'walkSurface');
  const foot=ground(-107.3,-24.6)+.08;
  flight('Terrace stair · lower flight',-34.1,-25.2,-108.6,-106.1,middle,foot,24,'z');
  add('Terrace stair · paved foot',box,finish.concrete,[-108.2,foot-.1,-23.6],[4.7,.2,3.1],'walkSurface');
  guard([[-108.55,middle,-34.1],[-108.55,middle,-36.25],[-106,middle,-36.25]]);
  guard([[-104.02,deck,-34.0],[-104.02,deck,NORTH.end+.1]]);
  meshPanels('Terrace guard · steel mesh');

  // Columns: garage piers in the open, one under the third floor, two tall white ones to the canopy
  for (const [x,z,r] of [[-90.9,-34.8,.42],[-90.9,-39.35,.42],[-98.6,-34.8,.36],[-98.6,-39.35,.36],[-103.6,-39.2,.36]])
    add('Terrace concrete pier',round,finish.concrete,[x,(ground(x,z)-.1+deck-.45)/2,z],[r,deck-.35-ground(x,z),r],'walkBlocker');
  for (const x of [-94,-99]) add('Column under the third floor',round,finish.concrete,[x,(deck+at(NORTH.third))/2,-24.4],[.31,at(NORTH.third)-deck,.31],'walkBlocker');
  const beam=(z)=>at(canopyAt(z))-.62;
  for (const x of [-91.2,-100.1]) add('Photovoltaic canopy · tall white column',round,finish.white,[x,(deck+beam(-34.2))/2,-34.2],[.2,beam(-34.2)-deck,.2],'walkBlocker');

  // Glazing: corner room of the second floor and the north end of the third
  const pane=(name,x1,z1,x2,z2,bottom,top,widths)=>{
    const length=Math.hypot(x2-x1,z2-z1), ux=(x2-x1)/length, uz=(z2-z1)/length, along=Math.abs(ux)>Math.abs(uz); let s=0, i=0;
    const place=(label,material,c,y,w,h,d)=>add(name+' · '+label,box,material,[x1+ux*c,y,z1+uz*c],along?[w,h,d]:[d,h,w]);
    while (s<length-.05) {
      const w=Math.min(widths[i%widths.length],length-s);
      place('glass',i%3===1?finish.glassLight:finish.glass,s+w/2,(bottom+top)/2,w-.05,top-bottom,.06);
      place('mullion',finish.dark,s,(bottom+top)/2,.07,top-bottom,.13);
      s+=w; i++;
    }
    place('mullion',finish.dark,length,(bottom+top)/2,.07,top-bottom,.13);
    for (const y of [bottom,bottom+(top-bottom)*.74,top]) place('transom',finish.dark,length/2,y,length,.09,.12);
  };
  const room=at(NORTH.third)-.05;
  pane('Second-floor corner room · east',-92.86,-16.9,-92.86,NORTH.glazing-.06,deck+.02,room,[.95,2.05,1.95,.5]);
  pane('Second-floor corner room · north',-92.9,NORTH.glazing-.06,-101.2,NORTH.glazing-.06,deck+.02,room,[1.5,1.9,1.3]);
  pane('Third floor · north glazing',-93.05,NORTH.end-.05,-102.9,NORTH.end-.05,at(56),at(60.45),[.55,1.35,1.35,.75,1.3]);
  for (const [x1,z1,x2,z2] of [[-92.8,NORTH.end-.1,-92.8,-16.4],[-92.8,NORTH.end-.1,-110.5,NORTH.end-.1]])
    add('Third floor · blue-grey metal band',box,finish.band,[(x1+x2)/2,at(55.62),(z1+z2)/2],[Math.max(.16,Math.abs(x1-x2)),.42,Math.max(.16,Math.abs(z1-z2))]);

  // Street front: pale panels with staggered joints, slender windows beside perforated panels
  const storeys=[[46.75,51.0,-13.7],[51.45,55.35,-11.9],[55.9,60.55,-21.1]], glass=[], frames=[], screens=[], seam=[];
  storeys.forEach(([low,high,first],level)=>{
    const y=at((low+high)/2), h=high-low, windows=[];
    for (let z=first;z<79;z+=5.15) {
      windows.push([z-.6,z+.6]);
      glass.push([faceX(z)+.03,y,z,.08,h,1.1]);
      frames.push([faceX(z)+.05,y,z,.07,h,.05]); for (const e of [-.58,.58]) frames.push([faceX(z)+.06,y,z+e,.16,h,.06]);
      for (const part of [.33,.72]) frames.push([faceX(z)+.05,at(low+h*part),z,.07,.05,1.1]);
      screens.push([faceX(z)+.045,y,z+1.62,.07,h,1.92]);
    }
    const from=level===0?-29:level===1?-16.6:-29, x=(z)=>faceX(z)+.012;
    let n=0;
    for (let z=from;z<81.4;z+=1.21,n++) {
      if (!windows.some(([a,b])=>z>a && z<b)) seam.push(x(z),at(low-.2),z,x(z),at(high+.2),z);
      const joint=at(low+h*[.28,.62,.45,.78][n%4]), next=Math.min(z+1.21,81.4);
      if (!windows.some(([a,b])=>next>a && z<b)) seam.push(x(z),joint,z,x(next),joint,next);
    }
    seam.push(x(from),at(high+.2),from,x(81.4),at(high+.2),81.4);
  });
  many('Street front · slender windows',box,finish.glass,glass);
  many('Street front · dark window frames',box,finish.dark,frames);
  const perforated=dots('perforated'), panel=finish.panel.clone();
  if (perforated) { panel.map=perforated; panel.color.setHex(0xffffff); perforated.repeat.set(1.6,3.6); }
  many('Street front · perforated panels',box,panel,screens);
  lines('Street front · panel joints',seam,0x8d9293,.75);
  const name=signLettering('LIFE SCIENCES BUILDING',1.75,.42);
  name.position.set(faceX(-26.6)+.09,at(56.7),-26.6); name.rotation.y=Math.PI/2; group.add(name);

  // Garage front: service gate, warning sign, clearance bars and the availability board
  const street=ground(-91.5,-27);
  add('Service gate',box,finish.steel,[-92.86,street+1.62,-26.9],[.1,3.25,3.4],'walkBlocker');
  for (let i=0;i<=12;i++) add('Service gate · folded ribs',box,i===6?finish.dark:finish.band,[-92.8,street+1.62,-28.6+i*3.4/12],[.03,3.2,i===6?.05:.025]);
  add('Garage front · concrete wall beside the exit',box,finish.panel,[-92.95,(street-.2+at(NORTH.soffit))/2,-29.65],[.3,at(NORTH.soffit)-street+.2,1.2],'walkBlocker');
  const board=(text,x,y,z,w,h)=>{ const sign=signLettering(text,w,h); sign.position.set(x,y,z); sign.rotation.y=Math.PI/2; group.add(sign); };
  board('CAR COMING',-92.76,street+2.35,-24.75,1.0,.22);
  for (const [text,z,w] of [['EXIT ONLY',-32.45,3.7],['ENTRY  8 FT 2 IN CLEARANCE',-36.95,3.4]]) {
    add('Garage clearance bar',box,finish.band,[-91.1,street+2.62,z],[.12,.2,w]);
    board(text,-91.03,street+2.62,z,Math.min(w-.4,text.length*.105),.15);
  }
  add('Parking availability board',box,finish.dark,[-90.38,street+2.1,-39.35],[.12,1.35,.78]);
  board('PARKING AVAILABLE',-90.3,street+2.62,-39.35,.74,.24);
  const stripes=[];
  for (let z=-37.7;z<-30.8;z+=1.12) { const p=(a,b)=>[a,ground(a,b)+.24,b]; for (const [a,b] of [[-88,-86.9],[-86.9,-85.8]]) quad(stripes,p(a,z),p(b,z),p(a,z+.56),p(b,z+.56)); }
  surface('Garage driveway · crossing stripes',stripes,finish.white).castShadow=false;

  // Behind the ramps: a plain concrete wall, and paving through the open passage below the terrace
  const back=ground(-103.1,-34.5);
  add('Garage · rear concrete wall',box,finish.concrete,[-103.03,back+1.05,-34.52],[.16,2.9,8.7],'walkBlocker');
  const paving=[], level=(x,z)=>z<=-34 ? at(northSteps.high)+.03 : Math.min(ground(x,z)+.06,at(northSteps.high)+.03);
  for (const [x1,z1,x2,z2] of [[-117.9,-39.97,-103.1,-37],[-121.6,-37,-103.1,-34],[-121.6,-34,-103.1,-21.4]])
    for (let x=x1;x<x2-.01;x+=1) for (let z=z1;z<z2-.01;z+=1) {
      const u=Math.min(x+1,x2), v=Math.min(z+1,z2), p=(a,b)=>[a,level(a,b),b];
      if (x>-110.6 && z>-23) continue;
      quad(paving,p(x,z),p(u,z),p(x,v),p(u,v));
    }
  const floor=surface('Open passage · concrete paving',paving,groundMaterial('concrete',0xc2beb3)); setGroundUV(floor.geometry); floor.userData.walkSurface=true; floor.castShadow=false;

  // Wide low steps along the auditorium, a sloping concrete wall on the garden side, step lights and two handrails
  const { foot:stepFoot,going,risers,low,high,north:stepNorth,south:stepSouth }=northSteps, rise=(high-low)/risers;
  for (let i=0;i<risers;i++) {
    const x1=stepFoot+i*going, last=i===risers-1, y=at(low+(i+1)*rise), wide=last?1.9:going;
    add('North steps · concrete tread',box,finish.concrete,[x1+wide/2,y-.4,(stepNorth+stepSouth)/2],[wide+.01,.8,stepSouth-stepNorth],'walkSurface').userData.walkStair=true;
    add('North steps · step light',box,stepLamp,[x1-.012,y-rise*.42,(stepNorth+stepSouth)/2+.6],[.02,.04,.5]);
  }
  const slope=(x)=>at(low+THREE.MathUtils.clamp((x-stepFoot)/(going*(risers-1)),0,1)*(high-low))+.42;
  for (let x=stepFoot-.6;x<-117;x+=1.1) {
    const x2=Math.min(x+1.1,-117), y=slope((x+x2)/2);
    const wall=add('North steps · sloping concrete wall',box,finish.concrete,[(x+x2)/2,y-.7,stepNorth-.16],[x2-x+.02,1.4,.32],'walkBlocker'); wall.castShadow=true;
  }
  for (const z of [stepNorth+.14,stepSouth-.1]) {
    const a=[stepFoot-.3,at(low)+.92,z], b=[stepFoot+going*(risers-1)+.3,at(high)+.92,z];
    bar('North steps · handrail',finish.steel,a,b,.021);
    for (let i=0;i<=7;i++) { const x=THREE.MathUtils.lerp(a[0],b[0],i/7), y=THREE.MathUtils.lerp(a[1],b[1],i/7); bar('North steps · handrail post',finish.steel,[x,y-.92,z],[x,y,z],.019); }
  }

  // Photovoltaic canopy: rows of glass modules on dark purlins and white beams, open to the sky between the rows
  const holes=(z)=>z>-11.4 && z<1 ? [[canopy.west,-99.6],[-91,canopy.east]] : [[canopy.west,canopy.east]];
  const moduleFinish=moduleMaterial(), modules=[], uv=[], sheet=[];
  for (let z=canopy.north;z<canopy.south;z+=1.62) for (const [x1,x2] of holes(z)) {
    const y1=at(canopyAt(z))+.02, y2=at(canopyAt(z+1.1))+.02, r=(x2-x1)/1.1;
    const y3=at(canopyAt(z+1.62)), end=Math.min(z+1.62,Math.max(canopy.south,z+1.1));
    sheet.push(x1,y1-.02,z,x1,y3,end,x2,y1-.02,z,x2,y1-.02,z,x1,y3,end,x2,y3,end);
    modules.push(x1,y1,z,x1,y2,z+1.1,x2,y1,z,x2,y1,z,x1,y2,z+1.1,x2,y2,z+1.1); uv.push(0,1,0,0,r,1,r,1,0,0,r,0);
  }
  const rows=surface('Photovoltaic canopy · glass modules in open rows',modules,moduleFinish);
  rows.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); rows.castShadow=true;
  closeRowsFromAfar(surface,'Photovoltaic canopy · rows closed from afar',sheet);
  const span=(name,material,x,w,h,drop)=>{ const a=[x,at(canopyAt(canopy.north))-drop,canopy.north], b=[x,at(canopyAt(canopy.south))-drop,canopy.south]; bar(name,material,a,b,w,box).scale.z=h; };
  for (const x of [-102.4,-99.9,-97.4,-94.9,-92.4,-88.8]) span('Photovoltaic canopy · dark purlin',finish.dark,x,.1,.16,.12);
  for (const x of [-91.2,-100.1]) span('Photovoltaic canopy · white main beam',finish.white,x,.24,.34,.42);
  for (let z=-34.2;z<82;z+=9.4) {
    const y=beam(z)+.2;
    add('Photovoltaic canopy · white cross beam',box,finish.white,[(canopy.west+canopy.east)/2+.2,y,z],[13.2,.26,.2]);
    if (z>-29) for (const x of [-94.2,-100.1]) add('Photovoltaic canopy · roof post',round,finish.white,[x,(at(NORTH.roof)+y)/2,z],[.12,y-at(NORTH.roof),.12]);
  }

  // Terrace tables, magnolia hedge below the garden edge, planted island at the driveway
  for (const [x,z] of [[-95.2,-27.2],[-98,-31.6],[-94.3,-36.4],[-101.2,-26.4]]) {
    add('Terrace table',round,finish.dark,[x,deck+.72,z],[.45,.035,.45]); add('Terrace table leg',round,finish.dark,[x,deck+.36,z],[.035,.72,.035]);
    for (const a of [.5,2.6,4.7]) { const cx=x+.78*Math.cos(a), cz=z+.78*Math.sin(a); add('Terrace chair seat',box,finish.dark,[cx,deck+.44,cz],[.42,.035,.42]); add('Terrace chair back',box,finish.dark,[cx+.2*Math.cos(a),deck+.68,cz+.2*Math.sin(a)],[.035,.42,.42]).rotation.y=-a;
      add('Terrace chair base',round,finish.dark,[cx,deck+.22,cz],[.025,.43,.025]); }
  }
  const leaf=new THREE.IcosahedronGeometry(1,1), hedge=new THREE.MeshStandardMaterial({color:0x5d6b3c,roughness:.95}), crowns=[], trunks=[];
  for (const [x,h] of [[-126.5,2.3],[-123.2,2.5],[-119.8,2.4],[-116.3,2.6],[-112.6,2.7],[-109,2.4],[-105.4,2.6],[-101.6,2.5]]) {
    const y=ground(x,-41.75); trunks.push([x,y+.3,-41.75,.045,.75,.045]);
    for (let k=0;k<9;k++) { const t=k/8, r=.62-.28*Math.abs(t-.35); crowns.push([x+.3*Math.sin(k*2.4+x)*(1-t*.6),y+h*(.3+.62*t),-41.75+.3*Math.cos(k*2.4+x)*(1-t*.6),r*.85,h*.2,r*.8]); }
  }
  // Mulch bed for them, and the level concrete wall that holds the paving below the terrace
  const mulch=[];
  for (let x=-129;x<-92;x+=1) { const p=(a,z)=>[a,ground(a,z)+.05,z]; quad(mulch,p(x,-42.6),p(x+1,-42.6),p(x,x<-103?-40.2:-38.9),p(x+1,x<-103?-40.2:-38.9)); }
  const bed=surface('Magnolia bed · mulch',mulch,new THREE.MeshStandardMaterial({ color:0x6a543f, roughness:1, side:THREE.DoubleSide })); bed.castShadow=false; bed.userData.walkSurface=true;
  add('Low concrete wall below the terrace',box,finish.concrete,[-109.95,at(46.25),-40.12],[14.1,2.1,.3],'walkBlocker');
  add('Low concrete wall · return to the garage wall',box,finish.concrete,[-103.03,at(46.4),-39.45],[.3,2.4,1.64],'walkBlocker');
  many('Magnolia hedge below the garden edge',leaf,hedge,crowns); many('Magnolia hedge · stems',round,new THREE.MeshStandardMaterial({color:0x6a5a48}),trunks);
  // Low planted island beside the garage driveway: 2.2 by 3.2 m inside the kerb line, kerb 0.15 m high (B23 returns, aerial photo)
  const island={ x:-85.55, z:-39.5, a:1.1, b:1.6 }, on=(t,k,h)=>{ const x=island.x+island.a*k*Math.cos(t), z=island.z+island.b*k*Math.sin(t); return [x,ground(island.x,island.z)+h,z]; };
  const kerbRing=[], fill=[], tufts=[], pale=[];
  for (let i=0;i<32;i++) {
    const a=i/32*Math.PI*2, b=(i+1)/32*Math.PI*2;
    quad(kerbRing,on(b,1,-.15),on(a,1,-.15),on(b,1,.27),on(a,1,.27)); quad(kerbRing,on(b,1,.27),on(a,1,.27),on(b,.84,.27),on(a,.84,.27)); fill.push(...on(a,.85,.245),...[island.x,on(0,0,.31)[1],island.z],...on(b,.85,.245));
  }
  const soil=new THREE.MeshStandardMaterial({ color:0x6a543f, roughness:1, side:THREE.DoubleSide }), stone=finish.concrete.clone(); stone.side=THREE.DoubleSide;
  surface('Driveway island · kerb',kerbRing,stone).userData.walkBlocker=true; surface('Driveway island · mulch',fill,soil);
  for (let i=0;i<34;i++) { const k=.78*Math.sqrt((i+.5)/34), t=i*2.39996, [x,y,z]=on(t,k,.32), r=.11+.05*((i*7)%5)/4; (i%4?tufts:pale).push([x,y,z,r,r*1.25,r]); }
  many('Driveway island · low planting',leaf,new THREE.MeshStandardMaterial({color:0x7d8c50,roughness:.98}),tufts);
  many('Driveway island · low planting',leaf,new THREE.MeshStandardMaterial({color:0xa9a270,roughness:.98}),pale);
  return group;
}
