import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { gardenSoffit } from './life-sciences-garden.js?v=b5m';
import { partsFor } from './life-sciences-parts.js?v=b5m';

const box = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(1,1,1,24);
const concrete = groundMaterial('concrete',0xc2beb3);
const soffit = new THREE.MeshStandardMaterial({color:0xd5d3cb,roughness:.76});
const columnFinish = new THREE.MeshStandardMaterial({color:0xb4afa4,roughness:.89});
const zinc = new THREE.MeshStandardMaterial({color:0x9ba4aa,roughness:.51,metalness:.27});
const zincEdge = new THREE.MeshStandardMaterial({color:0xc1c7c6,roughness:.53,metalness:.21});
const frame = new THREE.MeshStandardMaterial({color:0x404b52,roughness:.52,metalness:.27});
const steel = new THREE.MeshStandardMaterial({color:0xa2a8a7,roughness:.46,metalness:.26});
const baffle = new THREE.MeshStandardMaterial({color:0x4a6688,roughness:.5,metalness:.20,emissive:0x152839,emissiveIntensity:0});
baffle.userData.nightGlow = 'evening';
baffle.userData.glowStrength = .13;
const casework = new THREE.MeshStandardMaterial({color:0x936d4e,roughness:.72});
const glass = new THREE.MeshStandardMaterial({color:0x6a8990,roughness:.24,metalness:.11,
  opacity:.52,transparent:true,depthWrite:false,side:THREE.DoubleSide});
const solidGlass = new THREE.MeshStandardMaterial({color:0x668087,roughness:.33,metalness:.13,
  emissive:0x5e4936,emissiveIntensity:0});
solidGlass.userData.nightGlow='evening';
const jointLine = new THREE.MeshStandardMaterial({color:0xc4d0d0,roughness:.4});
const lobbyWhite = new THREE.MeshStandardMaterial({color:0xe3e2dc,roughness:.7});
const labGlass = solidGlass.clone(); labGlass.color.setHex(0x5a7480); labGlass.side = THREE.DoubleSide; labGlass.userData.nightGlow='evening';
const guard = new THREE.MeshStandardMaterial({color:0xb2cfd0,roughness:.24,opacity:.26,
  transparent:true,depthWrite:false,side:THREE.DoubleSide});
const light = new THREE.MeshStandardMaterial({color:0xffdbab,emissive:0xffa953,emissiveIntensity:0,roughness:.53});
light.userData.nightGlow='evening';
const nightLight = light.clone();
nightLight.color.setHex(0xb99773);
nightLight.opacity = 0;
nightLight.transparent=true;
nightLight.depthWrite=false;
nightLight.userData.nightOpacity=.88;

function part(group,name,material,[x,y,z],size,geometry=box) {
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(...size);
  mesh.receiveShadow=true;
  mesh.castShadow=!material.transparent;
  group.add(mesh);
  return mesh;
}

function member(group,name,material,[x,y,z],[u,v,w],width,depth=width) {
  const axis=new THREE.Vector3(u-x,v-y,w-z);
  const mesh=part(group,name,material,[(x+u)/2,(y+v)/2,(z+w)/2],[width,depth,axis.length()]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis.normalize());
  return mesh;
}

// Blue auditorium core. It shows on the east and south sides; to the north and west a glazed lobby wraps around it.
// Outline read from published photographs and the architect's plan, the east and south lines as before.
function volume(inset) {
  return new THREE.Shape().moveTo(-125.5,34.2-inset)
    .lineTo(-122.6-inset,34.2-inset)
    .quadraticCurveTo(-120.4-inset,34.2-inset,-119.6-inset,32.2)
    .quadraticCurveTo(-118.26-inset,29.0,-118.45-inset,25.68)
    .quadraticCurveTo(-117.97-inset,22.76,-120.15-inset,19.76)
    .quadraticCurveTo(-121.3-inset,17.42+inset,-124.2-inset,17.42+inset)
    .lineTo(-128.1,17.42+inset)
    .quadraticCurveTo(-129.4+inset,17.42+inset,-129.6+inset,18.9)
    .lineTo(-130.1+inset,27.6)
    .quadraticCurveTo(-130.1+inset,34.2-inset,-125.5,34.2-inset).closePath();
}

function shell(group,name,shape,bottom,top,material) {
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:top-bottom,bevelEnabled:false,curveSegments:10})
    .rotateX(-Math.PI/2).translate(0,bottom,0);
  const mesh=part(group,name,material,[0,0,0],[1,1,1],geometry);
  mesh.userData.walkSolid=true;
  mesh.userData.walkBlocker=true;
  return mesh;
}

function curtain(group,name,x,start,end,bottom,top) {
  const bays=Math.ceil((end-start)/1.37), paneWidth=(end-start)/bays;
  for (let i=0;i<bays;i++) {
    const z=start+(i+.5)*paneWidth;
    part(group,name+' · glass',glass,[x,(bottom+top)/2,z],[.042,top-bottom,paneWidth-.043]);
    part(group,name+' · mullion',frame,[x,(bottom+top)/2,z-paneWidth/2],[.103,top-bottom,.048]);
  }
  for (const y of [bottom,bottom+2.63,bottom+5.16,top]) {
    if (y<=top) part(group,name+' · transom',frame,[x,y,(start+end)/2],[.10,.056,end-start]);
  }
}

function screen(group,label,x,start,end,bottom,top,clearance=.31) {
  curtain(group,label+' backing curtain wall',x,start,end,bottom,top);
  const screenX=x-clearance, rows=Math.round((end-start)/.142);
  const blades=new THREE.InstancedMesh(box,zinc,rows);
  const matrix = new THREE.Matrix4();
  const step=(end-start)/rows;
  for (let i=0;i<rows;i++) {
    matrix.makeScale(.109,top-bottom,.080+(i%4===0?.011:0));
    matrix.setPosition(screenX,(bottom+top)/2,start+(i+.5)*step);
    blades.setMatrixAt(i,matrix);
  }
  blades.name=label+' · closely spaced vertical zinc ribs';
  blades.castShadow=blades.receiveShadow=true;
  group.add(blades);
  for (const y of [bottom,bottom+(top-bottom)*.35,bottom+(top-bottom)*.70,top]) {
    part(group,label+' · slim horizontal seams and suspension rails',zincEdge,
      [screenX+.014,y,(start+end)/2],[.13,.025,end-start]);
  }
  for (const z of [start,end]) part(group,label+' · end frame',zincEdge,[screenX,(bottom+top)/2,z],[.14,top-bottom,.071]);
}

function zincPanel(group, x, start, end, base, top, terrain) {
  const width = end-start;
  const grade = Math.min(terrain.heightAt(x,start+.25),terrain.heightAt(x,end-.24),base);
  const darkZinc = new THREE.MeshStandardMaterial({ color:0x9aa4ad,roughness:.58,metalness:.29 });
  part(group,'West laboratory · continuous blue-grey zinc cladding',darkZinc,
    [x,(grade+top)/2,(start+end)/2],[.133,top-grade,width]);
  const seamCount = Math.ceil(width/.157);
  const seams = new THREE.InstancedMesh(box,zincEdge,seamCount);
  const transform = new THREE.Matrix4();
  for(let i=0;i<seamCount;i++) {
    transform.makeScale(.071,top-grade-.104,.021+(i%5===0?.017:0));
    transform.setPosition(x-.078,(grade+top)/2,start+(i+.5)*width/seamCount);
    seams.setMatrixAt(i,transform);
  }
  seams.name = 'West laboratory · vertical zinc standing seams';
  seams.receiveShadow = true;
  group.add(seams);
  for(const height of [top-.095,grade+.29,atFraction(.43),atFraction(.73)]) {
    part(group,'West laboratory · narrow cladding panel joint',frame,[x-.111,height,(start+end)/2],[.021,.021,width]);
  }
  function atFraction(value) { return THREE.MathUtils.lerp(grade,top,value); }
}

export function buildLifeSciencesPrefunction(terrain,buildingBase,buildingHeight) {
  const group = new THREE.Group();
  group.name = 'Life Sciences · auditorium, covered prefunction, bridge and west zinc screen';
  const at = (elevation) => elevation - terrain.referenceElevation;
  const ground=at(44.76), bridgeY=at(49.55), screenHead=buildingBase+buildingHeight-.17;
  const lower=volume(.25), upper=volume(-.17);
  shell(group,'Auditorium · recessed lower blue wall',lower,ground-.35,bridgeY-.60,baffle);
  shell(group,'Auditorium · continuous cantilevered soffit',upper,bridgeY-.60,bridgeY-.34,soffit);
  shell(group,'Auditorium · curved upper blue acoustic enclosure',upper,bridgeY-.34,at(54.28),baffle);
  const curve=upper.getSpacedPoints(52).map(({x,y})=>[x,-y]);
  for (const [i,[x,z]] of curve.entries()) {
    const [u,v] = curve[Math.min(i+1,curve.length-1)];
    const outward=new THREE.Vector3(z-v,0,u-x).normalize();
    if (i<curve.length-1) {
      const xp=x+outward.x*.033, zp=z+outward.z*.033;
      const up=u+outward.x*.033, vp=v+outward.z*.033;
      member(group,'Curved auditorium · recessed light strip',light,[xp,at(54.305),zp],[up,at(54.305),vp],.064);
      member(group,'Curved auditorium · warm concealed light channel',nightLight,
        [xp,at(54.345),zp],[up,at(54.345),vp],.088);
      part(group,'Curved auditorium · vertical blue panel seam',frame,[xp,(bridgeY-.34+at(54.28))/2,zp],[.038,at(54.28)-bridgeY+.34,.038]);
    }
  }

  // Structural glass lobby on the north, west and south-west sides: panes on point fixings, white columns inside
  const box3={ west:-132.64, north:-36.65, south:-17.55, east:-120.7, door:-129.5 }, floor=at(46.8), levels=[1.62,3.24,4.86,6.48];
  const headAt=(x,z)=>Math.min(at(55.1),at(gardenSoffit(x,z))+.05);
  const facade=(label,from,to,bays,foot,inward)=>{
    const p=(t)=>[THREE.MathUtils.lerp(from[0],to[0],t),THREE.MathUtils.lerp(from[1],to[1],t)];
    for (let i=0;i<bays;i++) {
      const a=p(i/bays), b=p((i+1)/bays), low=foot(a,b), panes=[];
      for (const [x,z] of [a,b]) panes.push([x,low,z],[x,headAt(x,z),z]);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,2,1,1,2,3].flatMap(k=>panes[k]),3)); geometry.computeVertexNormals();
      part(group,label+' · structural glass',glass,[0,0,0],[1,1,1],geometry).userData.walkBlocker=true;
      member(group,label+' · dark head channel',frame,[a[0],headAt(...a)-.07,a[1]],[b[0],headAt(...b)-.07,b[1]],.13);
      const joints=[floor-.02,...levels.map(h=>floor+h)];
      for (const y of joints) if (y<Math.min(headAt(...a),headAt(...b))-.2) member(group,label+' · glass joint',jointLine,[a[0],y,a[1]],[b[0],y,b[1]],.022);
      member(group,label+' · glass joint',jointLine,[b[0],low,b[1]],[b[0],headAt(...b),b[1]],.022);
    }
    for (let i=0;i<=bays;i++) {
      const [x,z]=p(THREE.MathUtils.clamp(i/bays,.022,.978)), cx=x+inward[0]*.42, cz=z+inward[1]*.42, top=headAt(x,z), low=foot([x,z],[x,z]);
      part(group,label+' · white steel column',lobbyWhite,[cx,(low+top)/2,cz],[.17,top-low,.17],cylinder);
      for (const h of levels) if (floor+h<top-.2) for (const d of [-.09,.09])
        part(group,label+' · point fixing',frame,[x+inward[0]*.14,floor+h+d,z+inward[1]*.14],[inward[0]?.26:.2,.035,inward[1]?.26:.2]);
    }
  };
  const paved=(x,z)=>terrain.heightAt(x,z)+.09;
  const onGround=(a,b)=>Math.min(paved(...a),paved(...b));
  facade('Auditorium lobby north',[box3.west,box3.north],[box3.east,box3.north],5,(a,b)=>Math.max(a[0],b[0])<-129.9?onGround(a,b):floor,[0,1]);
  facade('Auditorium lobby west',[box3.west,box3.north],[box3.west,box3.south],8,onGround,[1,0]);
  facade('Auditorium lobby south-west',[box3.west,box3.south],[box3.door,box3.south],1,onGround,[0,-1]);
  facade('Auditorium lobby north-east',[box3.east,box3.north],[box3.east,-33.4],1,()=>floor,[-1,0]);
  // Concrete base below the north glass; the lobby floor steps down to the walk level at the north-west corner
  const baseFoot=at(44.7);
  part(group,'Auditorium lobby · concrete base',concrete,[(-130.25+box3.east)/2,(baseFoot+floor)/2-.02,box3.north+.02],[box3.east+130.25,floor-baseFoot-.03,.3]).userData.walkBlocker=true;
  part(group,'Auditorium lobby · concrete base return',concrete,[-130.2,(baseFoot+floor)/2-.02,(box3.north-20)/2],[.22,floor-baseFoot-.03,-20-box3.north]);
  part(group,'Auditorium lobby · floor',soffit,[(-130.2+box3.east)/2,floor-.1,-35.1],[box3.east+130.2,.18,3.2]);
  const entry=[];
  for (let z=box3.north;z<box3.south-.05;z+=1.06) for (const k of [0,1,2,2,1,3]) {
    const x=k<2?box3.west:-129.6, v=k%2?z+1.06:z; entry.push(x,paved(x,Math.min(v,box3.south)),Math.min(v,box3.south));
  }
  const entryGeometry=new THREE.BufferGeometry(); entryGeometry.setAttribute('position',new THREE.Float32BufferAttribute(entry,3));
  entryGeometry.computeVertexNormals(); setGroundUV(entryGeometry);
  part(group,'Auditorium lobby · lower floor',concrete,[0,0,0],[1,1,1],entryGeometry);
  for (let i=0;i<11;i++) {
    const low=paved(-131.3,-34.6), y=low+(i+1)*(floor-low)/12;
    part(group,'Auditorium lobby · timber stair',casework,[-131.25,y-.14,-34.4+i*.3],[1.3,.28,.31]);
  }
  for (let i=0;i<7;i++) part(group,'Auditorium lobby · timber baffle',casework,[-129.6+i*.5,at(50.6),-34.95],[.09,7.2,.3]);
  for (let i=0;i<4;i++) part(group,'Auditorium lobby · white fin',lobbyWhite,[-131.9,at(49.6),-33.5+i*.75],[.5,8.4,.07]);
  // Doors: a leaf at the north-west corner, a pair in the south-west glass
  for (const [x,z,wide,leaves] of [[-131.5,box3.north-.03,1.15,1],[-130.95,box3.south+.03,1.95,2]]) {
    const y=paved(x,z);
    for (const u of leaves>1?[-wide/2,0,wide/2]:[-wide/2,wide/2]) part(group,'Auditorium lobby · door frame',frame,[x+u,y+1.15,z],[.06,2.3,.09]);
    part(group,'Auditorium lobby · door head',frame,[x,y+2.32,z],[wide+.06,.09,.11]);
    part(group,'Auditorium lobby · glass doors',solidGlass,[x,y+1.15,z],[wide,2.26,.03]).userData.walkBlocker=true;
    for (const u of leaves>1?[-.12,.12]:[wide/2-.16]) part(group,'Auditorium lobby · pull handle',steel,[x+u,y+1.05,z+Math.sign(z+27)*.07],[.03,.6,.05]);
  }

  // Raised glass volume of the laboratories above the open parking level
  const lab={ west:-128.3, north:-11.2, south:12.6, back:-121.6, low:at(46.3), sill:at(46.85) };
  const labRows=Math.round((lab.south-lab.north)/1.37);
  part(group,'West laboratories · concrete floor edge',lobbyWhite,[(lab.west+lab.back)/2-.05,(lab.low+lab.sill)/2,(lab.north+lab.south)/2],[lab.back-lab.west+.1,lab.sill-lab.low,lab.south-lab.north]).userData.walkBlocker=true;
  for (let i=0;i<labRows;i++) {
    const z1=lab.north+i*(lab.south-lab.north)/labRows, z2=lab.north+(i+1)*(lab.south-lab.north)/labRows, zm=(z1+z2)/2;
    const t1=at(gardenSoffit(lab.west,z1))+.05, t2=at(gardenSoffit(lab.west,z2))+.05, pane=new THREE.BufferGeometry();
    pane.setAttribute('position',new THREE.Float32BufferAttribute(
      [[z1,lab.sill],[z2,lab.sill],[z1,t1],[z1,t1],[z2,lab.sill],[z2,t2]].flatMap(([z,y])=>[lab.west,y,z]),3)); pane.computeVertexNormals();
    part(group,'West laboratories · glass',labGlass,[0,0,0],[1,1,1],pane).userData.walkBlocker=true;
    part(group,'West laboratories · mullion',frame,[lab.west-.03,(lab.sill+t1)/2,z1],[.12,t1-lab.sill,.055]);
    part(group,'West laboratories · transom',frame,[lab.west-.03,lab.sill+2.55,zm],[.1,.055,z2-z1]);
    member(group,'West laboratories · head channel',frame,[lab.west-.02,t1-.09,z1],[lab.west-.02,t2-.09,z2],.12);
  }
  for (const [z,name] of [[lab.north,'north'],[lab.south,'south']]) for (let i=0;i<5;i++) {
    const w=(lab.back-lab.west)/5, x=lab.west+(i+.5)*w, top=Math.min(at(gardenSoffit(x-w/2,z)),at(gardenSoffit(x+w/2,z)))+.1;
    part(group,'West laboratories · '+name+' end wall',lobbyWhite,[x,(at(45.3)+top)/2,z],[w+.01,top-at(45.3),.2]).userData.walkBlocker=true;
  }

  part(group,'West laboratories · concrete wall below the south end',concrete,[lab.west+.1,(at(45.2)+lab.low)/2,(9+lab.south)/2],[.2,lab.low-at(45.2),lab.south-9]).userData.walkBlocker=true;
  // Low concrete wall with a steel mesh guard; behind it the walk rises gently along the glass
  const parts=partsFor(group), wallTop=(z)=>at(THREE.MathUtils.mapLinear(z,-36.2,-18.7,46.1,45.92));
  for (let z=-36.2;z<-18.75;z+=1.75) {
    const y=wallTop(z), low=at(44.6);
    part(group,'Low concrete wall beside the ramp',concrete,[-134.65,(low+y)/2,z+.875],[.3,y-low,1.755]).userData.walkBlocker=true;
  }
  parts.guard([[-134.65,wallTop(-36.1)-.28,-36.1],[-134.65,wallTop(-18.8)-.28,-18.8]]); parts.meshPanels('Ramp guard · steel mesh');

  // The bridge has its own deck and support. The tiled outdoor passage remains below.
  const west=-118.65, east=-110.36, z=-26.02, depth=2.48;
  const width=east-west, mid=(east+west)/2;
  const deck=part(group,'Prefunction · first-floor exterior bridge deck',steel,[mid,bridgeY-.16,z],[width,.31,depth]);
  deck.userData.walkSurface=true;
  for(const edge of [z-depth/2-.014,z+depth/2+.014]) {
    part(group,'Bridge · exposed edge beam',steel,[mid,bridgeY-.215,edge],[width,.265,.094]);
    part(group,'Bridge · glass balustrade',guard,[mid,bridgeY+.50,edge],[width,.87,.035]).userData.walkBlocker=true;
    part(group,'Bridge · stainless cap',frame,[mid,bridgeY+1.02,edge],[width,.041,.064]);
    for(let x=west+.16;x<east;x+=1.02) {
      part(group,'Bridge · exposed fascia fastener',frame,[x,bridgeY-.187,edge],[.035,.035,.107]);
      part(group,'Bridge · glass support shoe',steel,[x,bridgeY+.087,edge],[.086,.13,.102]);
    }
  }
  for(let x=west+.30;x<east;x+=.47) part(group,'Bridge · narrow deck plank',
    soffit,[x,bridgeY,z],[.46,.024,depth-.10]);

  // The panels around both sets of recessed doors are held in separate frames.
  for (const [x,z,sill,width] of [[-120.42,-20.1,terrain.heightAt(-120.42,-20.1)+.085,1.82],
    [-118.42,-26.02,bridgeY,1.82],[-110.59,-26.02,bridgeY,1.95]]) {
    part(group,'Prefunction · glazed double doors',solidGlass,[x,sill+1.17,z],[.105,2.34,width]).userData.walkBlocker=true;
    for (const u of [-width/2,0,width/2]) {
      part(group,'Prefunction · door jamb and central stile',frame,[x+(x>-115?-.063:.063),sill+1.18,z+u],[.067,2.36,.045]);
    }
    part(group,'Prefunction · glass door head',frame,[x,sill+2.37,z],[.15,.067,width+.075]);
    for (const u of [-.16,.16]) part(group,'Prefunction · pull handle',steel,
      [x+(x>-115?-.103:.103),sill+1.055,z+u],[.078,.32,.029]);
    part(group,'Prefunction · recessed door lintel',light,[x,sill+2.44,z],[.33,.045,width+.23]);
  }

  for(const [x,z] of [[-120.60,-20.1],[-118.54,-26.02]]) {
    const floor=z<-23?bridgeY:terrain.heightAt(x,z)+.077;
    part(group,'Prefunction · dark recessed frame top',frame,[x,floor+2.58,z],[.21,.135,2.10]);
    part(group,'Prefunction · concrete door threshold',soffit,[x,floor-.035,z],[.31,.08,2.15]).userData.walkSurface=true;
  }
  const cover=at(54.66);
  part(group,'Prefunction · exposed concrete canopy soffit',soffit,[-114.41,cover+.13,-26.1],[8.33,.26,14.23]);
  for(let z=-32.89;z<-19.31;z+=1.51) {
    part(group,'Prefunction · narrow soffit joint',frame,[-114.43,cover-.004,z],[8.18,.011,.012]);
  }
  for(const z of [-22.33,-27.68,-32.33]) {
    part(group,'Prefunction · transverse downstand beam',soffit,[-114.41,cover-.083,z],[8.19,.224,.249]);
  }
  for(const [x,z,radius] of [[-115.54,-23.05,.36],[-115.54,-31.92,.34],[-116.32,-18.72,.23]]) {
    const base=terrain.heightAt(x,z)-.045;
    part(group,'Prefunction · round concrete support from paving to soffit',columnFinish,
      [x,(base+cover)/2,z],[radius,cover-base,radius],cylinder).userData.walkBlocker=true;
  }
  for(const x of [-119.8,-117.55,-115.5]) part(group,'Prefunction · soffit downlight',light,[x,cover-.026,-23.55],[.12,.052,.12],cylinder);

  // Separate the screen from the glass on the west laboratory elevations.
  screen(group,'West upper glazed stair hall zinc screen',-110.69,-17.1,-4.42,at(51.10),screenHead-.49);
  zincPanel(group,-120.64,6.88,33.69,at(46.72),screenHead,terrain);
  curtain(group,'West screen return glazing',-110.65,-4.21,5.8,at(50.13),screenHead-.5);
  for (const z of [-3.8,0.1,3.93]) part(group,'West glazed return · floor break',frame,
    [-110.80,at(52.1),z],[.39,.09,2.94]);
  return group;
}
