import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

const box = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(1,1,1,24);
const concrete = groundMaterial('concrete',0xc2beb3);
const soffit = new THREE.MeshStandardMaterial({color:0xd5d3cb,roughness:.76});
const columnFinish = new THREE.MeshStandardMaterial({color:0xb4afa4,roughness:.89});
const zinc = new THREE.MeshStandardMaterial({color:0x9ba4aa,roughness:.51,metalness:.27});
const zincEdge = new THREE.MeshStandardMaterial({color:0xc1c7c6,roughness:.53,metalness:.21});
const frame = new THREE.MeshStandardMaterial({color:0x404b52,roughness:.52,metalness:.27});
const steel = new THREE.MeshStandardMaterial({color:0xa2a8a7,roughness:.46,metalness:.26});
const baffle = new THREE.MeshStandardMaterial({color:0x354758,roughness:.54,metalness:.20,emissive:0x152839,emissiveIntensity:0});
baffle.userData.nightGlow = 'evening';
baffle.userData.glowStrength = .13;
const casework = new THREE.MeshStandardMaterial({color:0x936d4e,roughness:.72});
const glass = new THREE.MeshStandardMaterial({color:0x6a8990,roughness:.24,metalness:.11,
  opacity:.52,transparent:true,depthWrite:false,side:THREE.DoubleSide});
const solidGlass = new THREE.MeshStandardMaterial({color:0x668087,roughness:.33,metalness:.13,
  emissive:0x5e4936,emissiveIntensity:0});
solidGlass.userData.nightGlow='evening';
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

// Outer wall behind the green roof overhang. The prefunction elevation rounds
// into the approach walls, as shown by plan keys 4 and 6 and the underside photograph.
function volume(inset) {
  return new THREE.Shape().moveTo(-132.48+inset,36.9-inset)
    .lineTo(-124.5-inset,36.9-inset)
    .quadraticCurveTo(-121.2-inset,36.9-inset,-120.0-inset,33.5)
    .quadraticCurveTo(-118.26-inset,29.0,-118.45-inset,25.68)
    .quadraticCurveTo(-117.97-inset,22.76,-120.15-inset,19.76)
    .quadraticCurveTo(-121.3-inset,17.42+inset,-124.2-inset,17.42+inset)
    .lineTo(-132.48+inset,17.42+inset).closePath();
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
  const curve=upper.getPoints(10).slice(1,-2).map(({x,y})=>[x,-y]);
  for (const [i,[x,z]] of curve.entries()) {
    if (x < -125.1) continue;
    const [u,v] = curve[Math.min(i+1,curve.length-1)];
    const outward=new THREE.Vector3(v-z,0,x-u).normalize();
    if (i<curve.length-1) {
      const xp=x+outward.x*.033, zp=z+outward.z*.033;
      const up=u+outward.x*.033, vp=v+outward.z*.033;
      member(group,'Curved auditorium · recessed light strip',light,[xp,at(54.305),zp],[up,at(54.305),vp],.064);
      member(group,'Curved auditorium · warm concealed light channel',nightLight,
        [xp,at(54.345),zp],[up,at(54.345),vp],.088);
      part(group,'Curved auditorium · vertical blue panel seam',frame,[xp,(bridgeY-.34+at(54.28))/2,zp],[.038,at(54.28)-bridgeY+.34,.038]);
    }
  }

  // The glass wraps the west face under the white edge of the planted roof.
  curtain(group,'Auditorium west wrap',-132.64,-36.65,-17.65,ground+.35,at(54.72));
  for(const z of [-34.9,-30.25,-25.6,-21.0]) {
    part(group,'Auditorium · warm baffle behind west glazing',casework,[-132.52,at(49.67),z],[.15,7.57,.62]);
  }
  for (const z of [-35.75,-18.30]) {
    const head=at(55.14), floor=terrain.heightAt(-133.24,z);
    part(group,'Auditorium · western round concrete column',columnFinish,
      [-133.24,(head+floor)/2,z],[.23,head-floor,.23],cylinder).userData.walkBlocker=true;
  }

  // The bridge has its own deck and support. The tiled outdoor passage remains below.
  const west=-118.65, east=-113.06, z=-26.02, depth=2.48;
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
    [-118.42,-26.02,bridgeY,1.82],[-113.29,-26.02,bridgeY,1.95]]) {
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
  part(group,'Prefunction · exposed concrete canopy soffit',soffit,[-115.76,cover+.13,-26.1],[5.63,.26,14.23]);
  for(let z=-32.89;z<-19.31;z+=1.51) {
    part(group,'Prefunction · narrow soffit joint',frame,[-115.78,cover-.004,z],[5.48,.011,.012]);
  }
  for(const z of [-22.33,-27.68,-32.33]) {
    part(group,'Prefunction · transverse downstand beam',soffit,[-115.76,cover-.083,z],[5.49,.224,.249]);
  }
  for(const [x,z,radius] of [[-115.54,-23.05,.36],[-115.54,-31.92,.34],[-116.32,-18.72,.23]]) {
    const base=terrain.heightAt(x,z)-.045;
    part(group,'Prefunction · round concrete support from paving to soffit',columnFinish,
      [x,(base+cover)/2,z],[radius,cover-base,radius],cylinder).userData.walkBlocker=true;
  }
  const pavers=[];
  for(let z=-34.75;z<-17.3;z+=.65) {
    const quad=[[-121.2,z],[-121.2,z+.65],[-113.12,z],[-113.12,z+.65]]
      .map(([x,z])=>[x,terrain.heightAt(x,z)+.071,z]);
    for (const i of [0,1,2,2,1,3]) pavers.push(...quad[i]);
  }
  const paving = new THREE.BufferGeometry();
  paving.setAttribute('position',new THREE.Float32BufferAttribute(pavers,3));
  paving.computeVertexNormals();
  setGroundUV(paving);
  const outdoor=part(group,'Prefunction · scored paving under bridge',concrete,[0,0,0],[1,1,1],paving);
  outdoor.userData.walkSurface=true;
  for(const x of [-119.8,-117.55,-115.5]) part(group,'Prefunction · soffit downlight',light,[x,cover-.026,-23.55],[.12,.052,.12],cylinder);

  // Separate the screen from the glass on the west laboratory elevations.
  screen(group,'West upper glazed stair hall zinc screen',-113.39,-17.1,-4.42,at(51.10),screenHead-.49);
  zincPanel(group,-124.57,6.88,33.69,at(46.72),screenHead,terrain);
  curtain(group,'West screen return glazing',-113.35,-4.21,5.8,at(50.13),screenHead-.5);
  for (const z of [-3.8,0.1,3.93]) part(group,'West glazed return · floor break',frame,
    [-113.50,at(52.1),z],[.39,.09,2.94]);
  return group;
}
