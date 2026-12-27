import * as THREE from './vendor/three/three.module.min.js';
import { signLettering } from './campus-sign-lettering.js';
import { box, round, finish, partsFor } from './life-sciences-parts.js?v=b5m';
import { canopyAt, closeRowsFromAfar, moduleMaterial } from './life-sciences-north.js?v=b8a';

// Courtyard, south and west faces of the Life Sciences Building. Wall lines, stair, balcony, canopy and roof enclosure are
// read from USGS B23 lidar, the look from photographs of 2015 to 2022. Mullion rhythm and panel joints are schematic.
export const SOUTH = {
  floors:[46.80,51.35,56.00], roof:60.80,
  court:-108, screen:-111, north:33.84, podium:57.3, wing:60.9, west:-134, podiumWest:-137.4, end:-133.5, face:81.69,
  canopy:{ west:-149.8, north:67.3, south:84.2 },
};
const tones = [0x4f6f70,0x5d7f7f,0x6b908d,0x3f5b5e,0x799b98].map((color,i)=>{
  const material=new THREE.MeshStandardMaterial({ color, roughness:.28, metalness:.12, emissive:0xf0c48e, emissiveIntensity:0 });
  material.userData.nightGlow='evening'; material.userData.glowStrength=[.3,.42,.55,.24,.62][i];
  return material;
});
const spandrel = new THREE.MeshStandardMaterial({ color:0x35504f, roughness:.4, metalness:.1 });
const frame = new THREE.MeshStandardMaterial({ color:0x4a5353, roughness:.55, metalness:.25 });
const zinc = new THREE.MeshStandardMaterial({ color:0x9ba4aa, roughness:.5, metalness:.27 });
const pale = finish.panel, planting = new THREE.MeshStandardMaterial({ color:0x77804f, roughness:.98 });

export function buildLifeSciencesSouth(terrain) {
  const group=new THREE.Group();
  group.name='Life Sciences · courtyard, south front, west stair and canopy';
  group.userData.featureId='way/703233794';
  const at=(elevation)=>elevation-terrain.referenceElevation, ground=(x,z)=>terrain.heightAt(x,z);
  const { add,bar,surface,lines,quad,many,guard,flight,meshPanels }=partsFor(group);
  const batches=new Map(), put=(name,material,item)=>{
    const key=name+material.uuid; if (!batches.has(key)) batches.set(key,{name,material,items:[]}); batches.get(key).items.push(item);
  };
  const levels=[...SOUTH.floors,SOUTH.roof];

  // Curtain wall: each storey has a dark band at the slab, a tall clear row and a pale upper row, on mullions of uneven spacing
  const widths=[1.45,.62,1.45,1.05,1.45,.62,1.2];
  const curtain=(name,along,wall,from,to,out,storeys,{door}={})=>{
    const place=(label,material,s,y,span,h,depth,off)=>put(name+' · '+label,material,along==='x'
      ? [s,y,wall+out*off,span,h,depth] : [wall+out*off,y,s,depth,h,span]);
    storeys.forEach(([low,high],tier)=>{
      const a=at(low), b=at(high), sill=a+.86, head=b-1.02;
      let s=from, i=tier*2;
      while (s<to-.05) {
        let w=widths[i%widths.length]; if (to-s-w<.45) w=to-s;
        const c=s+w/2, entry=door && tier===0 && c>door[0] && c<door[1];
        place(entry?'lobby glazing':'slab band',entry?tones[4]:spandrel,c,(a+sill)/2,w,sill-a,.08,.05);
        place('clear glazing',tones[(i*3+tier)%5],c,(sill+head)/2,w,head-sill,.08,.05);
        place('upper glazing',tones[(i*2+tier+1)%5],c,(head+b)/2,w,b-head,.08,.05);
        place('mullion',frame,s,(a+b)/2,.065,b-a,.15,.1);
        if (i%3===0) place('mullion',frame,c,(a+sill)/2,.045,sill-a,.12,.1);
        s+=w; i++;
      }
      place('mullion',frame,to,(a+b)/2,.065,b-a,.15,.1);
      for (const y of [a,sill,head,b]) place('frame rail',frame,(from+to)/2,y,to-from,.075,.14,.1);
    });
  };
  const storeys=[[levels[0],levels[1]-.3],[levels[1],levels[2]],[levels[2],levels[3]-.12]];
  const visor=(name,x1,x2,z,out,y,depth)=>{
    put(name,zinc,[(x1+x2)/2,at(y),z+out*(depth/2+.1),x2-x1,.07,depth]);
    for (let x=x1+.4;x<x2;x+=1.45) put(name+' · arm',frame,[x,at(y)-.07,z+out*(depth/2+.1),.06,.09,depth]);
  };
  const { court,screen,north,podium,wing,west,podiumWest,end,face }=SOUTH;
  curtain('Atrium','z',court,north+.1,podium-.05,-1,storeys,{door:[45,50]});
  curtain('Atrium above the podium','z',court,podium,wing-.05,-1,storeys.slice(1));
  curtain('North wing','x',north,-120.44,court,1,storeys);
  for (const y of [54.35,58.9]) visor('North wing · zinc sun visor',-120.3,-114.2,north,1,y,1.05);
  curtain('South wing ground floor','x',podium,podiumWest+.1,court,-1,storeys.slice(0,1));
  curtain('South wing','x',wing,west+.06,court,-1,storeys.slice(1));
  curtain('South front','x',face,end+1.02,-92.86,1,[[47.0,51.35],[51.35,56],[56,59.95]]);
  for (const y of [51.55,56.15]) visor('South front · projecting shade',-131.6,-93.2,face,1,y,.95);
  for (let y=47.1;y<59.9;y+=.17) put('South front · dark corner louvre',finish.dark,[end+.52,at(y),face+.09,.96,.09,.16]);
  const footing=Math.min(ground(-130,face+.5),ground(-95,face+.5));
  for (const [a,b] of [[end,-122.75],[-119.8,-92.86]])      // open at the south doors of life-sciences-access.js
    add('South front · concrete plinth',box,finish.concrete,[(a+b)/2,(footing-.3+at(47))/2,face+.1],[b-a,at(47)-footing+.3,.24]);
  for (const [name,x,z] of [['Atrium entry doors',court-.12,47.35]]) for (const s of [-.9,0,.9]) {
    put(name+' · leaf',tones[4],[x,at(46.8)+1.2,z+s,.06,2.36,.84]);
    for (const e of [-.43,.43]) put(name+' · stile',finish.steel,[x-.02,at(46.8)+1.2,z+s+e,.08,2.4,.05]);
    put(name+' · pull handle',finish.steel,[x-.09,at(46.8)+1.1,z+s+.3,.035,.6,.035]);
  }

  // Hung screen of vertical zinc blades in front of the atrium, open below so that people walk under it
  const low=at(51.0), high=at(61.45);
  for (let z=38.05;z<=55.1;z+=.128) { const k=Math.round(z*61)%5; put('Atrium screen · vertical zinc blades',zinc,[screen,(low+high)/2,z,[.2,.12,.24,.15,.22][k],high-low,.026]); }
  for (const y of [low+.05,at(54.4),at(57.9),high-.05]) put('Atrium screen · rail',frame,[screen+.14,y,46.55,.09,.09,17.1]);
  for (const z of [38.1,43.75,49.4,55.05]) {
    const base=at(46.7);
    add('Atrium screen · steel column',box,frame,[screen+.24,(base+high)/2,z],[.2,high-base,.2],'walkBlocker');
    for (const y of [at(51.35),at(56),at(60.7)]) put('Atrium screen · tie to the building',frame,[(screen+court)/2+.12,y,z,court-screen-.2,.1,.08]);
  }

  // Planted podium roof with its dark edge
  put('Podium · dark metal edge',finish.band,[(podiumWest+court)/2,at(51.22),podium-.09,court-podiumWest+.2,.42,.2]);
  put('Podium · dark metal edge',finish.band,[podiumWest-.02,at(51.22),(podium+61.1)/2,.2,.42,61.1-podium]);
  add('Podium · sedum roof',box,planting,[(podiumWest+court)/2,at(51.33),(podium+wing)/2],[court-podiumWest-.3,.1,wing-podium-.15]);
  const tufts=[]; for (let i=0;i<150;i++) { const s=(i*.618)%1, t=(i*.4142)%1; tufts.push([podiumWest+.5+s*(court-podiumWest-1),at(51.4),podium+.35+t*(wing-podium-.8),.24+.12*t,.11+.07*s,.22+.1*s]); }
  many('Podium · low sedum',new THREE.IcosahedronGeometry(1,0),planting,tufts);

  // Pale panels on the west end: joints, entrance recess, roof parapet
  const seam=[], wallJoints=(x,z1,z2,y1,y2)=>{
    let n=0; for (let z=z1;z<z2-.05;z+=1.24,n++) {
      const next=Math.min(z2,z+1.24); if (n) seam.push(x,at(y1),z,x,at(y2),z);
      for (let y=y1+[1.3,3.1,2.2,.7][n%4];y<y2;y+=3.7) seam.push(x,at(y),z,x,at(y),next);
    }
    for (const y of [y1,y2]) seam.push(x,at(y),z1,x,at(y),z2);
  };
  wallJoints(end-.015,73.6,81.6,46.4,60.8); wallJoints(west-.015,61,66.6,51.4,60.8); wallJoints(podiumWest-.015,57.4,66.6,46.4,51);
  lines('West end · panel joints',seam,0x8d9293,.75);
  add('West end · panel skin',box,pale,[end+.01,at(53.5),77.6],[.04,14.6,8.1]);
  for (const [y1,y2,z1,z2] of [[46.5,49.3,68.4,72.6],[51.45,54.6,67.2,72.8],[56.05,59.6,67.2,72.8]])
    curtain('West recess '+y1,'z',end,z1,z2,-1,[[y1,y2]]);
  const name=signLettering('BRUCE FEATHERSTON',2.3,.3); // three lines, flush right as on the building
  [name,signLettering('LIFE SCIENCES',1.75,.3),signLettering('BUILDING',1.1,.3)].forEach((sign,i)=>{
    sign.position.set(end-.05,at(52.3)-i*.42,80.9-[2.3,1.75,1.1][i]/2); sign.rotation.y=-Math.PI/2; group.add(sign);
  });

  // West stair: ground to the podium, on to the upper landing, back up to the third-floor balcony
  const foot=ground(-138.2,56.4)+.06, mid=at(49.05), second=at(51.35), landing=at(54.10), third=at(56.0), x1=-139.05, x2=-137.42;
  const run=(label,a,b,top,bottom,n,l=x1,r=x2)=>{
    flight(label,a,b,l,r,top,bottom,n,'z');
    for (const x of [l-.03,r+.03]) {
      const t=(z,y)=>[x,y,z]; const way=new THREE.Vector3(...t(b,bottom-.1)).sub(new THREE.Vector3(...t(a,top-.1)));
      const beam=add(label+' · white stringer',box,finish.white,[x,(top+bottom)/2-.14,(a+b)/2],[.09,.36,way.length()]); beam.rotation.x=Math.atan2(-(bottom-top),b-a);
    }
  };
  const plate=(label,l,r,z1,z2,y)=>{ const deck=add(label,box,finish.white,[(l+r)/2,y-.13,(z1+z2)/2],[r-l,.26,z2-z1],'walkSurface'); deck.userData.walkSolid=true; };
  run('West stair · first flight',61.6,57.0,mid,foot,16);
  plate('West stair · half landing',x1,x2,61.59,62.91,mid);
  run('West stair · second flight',66.7,62.9,second,mid,13);
  plate('West stair · second-floor landing',x1,x2,66.69,70.61,second);
  plate('Second floor · terrace',x2,end,66.6,73.55,second);
  plate('Second floor · podium terrace',podiumWest+.02,west,61.05,66.62,second);
  run('West stair · third flight',75.6,70.6,landing,second,16);
  plate('West stair · upper landing',x1,end,75.59,78.1,landing);
  run('West stair · fourth flight',72.65,75.6,third,landing,11,-137.2,-135.75);
  const balcony={ west:-137.3, north:67.0, south:72.66 };
  plate('Third floor · balcony',balcony.west,end,balcony.north,balcony.south,third);
  for (const [cx,cz,w,d] of [[balcony.west,(balcony.north+balcony.south)/2,.1,balcony.south-balcony.north],[(balcony.west+end)/2,balcony.north,end-balcony.west,.1]])
    add('Third floor balcony · dark metal fascia',box,finish.band,[cx,third-.5,cz],[w,1.16,d]);
  const edge=.06;
  guard([[x1+edge,second,66.7],[x1+edge,second,70.6]]);
  guard([[x1+edge,landing,75.6],[x1+edge,landing,78.04],[end-.05,landing,78.04]]);
  guard([[-135.72,landing,75.65],[end-.05,landing,75.65]]);
  guard([[x1+edge,mid,61.6],[x1+edge,mid,62.9]]);
  guard([[x2+.1,second,70.7],[x2+.1,second,73.45],[end-.05,second,73.45]]);
  guard([[podiumWest+.1,second,66.5],[podiumWest+.1,second,61.12],[west-.05,second,61.12]]);
  guard([[-137.24,third,72.6],[balcony.west+.07,third,balcony.north+.07],[end-.05,third,balcony.north+.07]],{glass:true});
  guard([[-135.72,third,72.6],[end-.05,third,72.6]]);
  meshPanels('West stair guard · steel mesh');
  for (const z of [68.6,77]) add('West stair · slim steel post',round,frame,[-138.9,(ground(-138.9,z)+(z<70?second:landing)-.2)/2,z],[.07,(z<70?second:landing)-.2-ground(-138.9,z),.07],'walkBlocker');

  // Canopy over the south-west corner and along the south front, on two tapered white columns
  const top=at(62.24), modules=[], uv=[], { west:w,north:n,south:s }=SOUTH.canopy;
  const row=(xa,xb,z,d)=>{ const r=(xb-xa)/d; modules.push(xa,top,z,xa,top,z+d,xb,top,z,xb,top,z,xa,top,z+d,xb,top,z+d); uv.push(0,1,0,0,r,1,r,1,0,0,r,0); };
  for (let z=n;z<79.3;z+=1.62) row(w,-132.2,z,1.18);
  for (const z of [81.75,83.0]) row(w,-88.6,z,1.16);
  const panels=surface('South canopy · glass photovoltaic modules',modules,moduleMaterial());
  const y=top-.02, sheet=(xa,xb,za,zb)=>[xa,y,za,xa,y,zb,xb,y,za,xb,y,za,xa,y,zb,xb,y,zb];
  closeRowsFromAfar(surface,'South canopy · rows closed from afar',[...sheet(w,-132.2,n,79.3),...sheet(w,-88.6,81.75,84.16)]);
  panels.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); panels.castShadow=true;
  for (let z=80.35;z<81.6;z+=.2) put('South canopy · open metal grating',frame,[(w-88.6)/2,top-.05,z,-88.6-w,.05,.07]);
  for (let x=w+.6;x<-89;x+=3.02) put('South canopy · dark purlin',finish.dark,x<-132.5 ? [x,top-.13,(n+s)/2,.1,.18,s-n] : [x,top-.13,82.1,.1,.18,4.2]);
  for (const z of [n,s]) put('South canopy · dark edge',finish.dark,[z===n?(w-132.2)/2:(w-88.6)/2,top-.08,z,z===n?-132.2-w:-88.6-w,.16,.08]);
  put('South canopy · dark edge',finish.dark,[w,top-.08,(n+s)/2,.08,.16,s-n]);
  for (const z of [70.6,79.9]) put('South canopy · white main beam',finish.white,[(-149.3+end)/2,top-.52,z,end+149.3,.55,.3]);
  for (const x of [-142,-136.2]) put('South canopy · white cross beam',finish.white,[x,top-.52,75.25,.28,.5,9]);
  for (const [a,b] of [[[-149,70.6],[-142,79.9]],[[-149,79.9],[-142,70.6]]]) bar('South canopy · wind brace',finish.dark,[a[0],top-.3,a[1]],[b[0],top-.3,b[1]],.05);
  const column=new THREE.CylinderGeometry(.62,.8,1,20);
  for (const z of [70.75,79.85]) { const y=ground(-142,z)-.1; add('South canopy · tapered white column',column,finish.white,[-142,(y+top-.75)/2,z],[.3,top-.75-y,.3],'walkBlocker'); }

  // White roof enclosure around the machinery
  const wallTop=at(64.72), ring=[[-131.6,71.1],[-122.3,71.1],[-122.3,68.2],[-104.4,68.2],[-104.4,80.7],[-131.6,80.7],[-131.6,71.1]];
  ring.slice(1).forEach((b,i)=>{ const a=ring[i], length=Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]), across=a[1]===b[1];
    add('Roof · white equipment enclosure',box,pale,[(a[0]+b[0])/2,(at(60.7)+wallTop)/2,(a[1]+b[1])/2],across?[length+.16,wallTop-at(60.7),.16]:[.16,wallTop-at(60.7),length+.16]); });

  // Grasses around the canopy columns and gravel below the stair
  const tuft=[], gravel=add('West stair · gravel bed',box,finish.concrete,[-138.3,ground(-138.3,69)+.02,69.5],[1.7,.1,12.5]); gravel.castShadow=false;
  for (let i=0;i<130;i++) { const a=(i*.618)%1, b=(i*.4142)%1, x=-143.6+a*4.2, z=71.6+b*10.6; if (Math.hypot(x+142,z-79.85)>.6) tuft.push([x,ground(x,z)+.22,z,.34+.2*b,.36+.3*a,.36]); }
  many('Canopy columns · grasses and low shrubs',new THREE.IcosahedronGeometry(1,1),planting,tuft);
  for (const { name:label,material,items } of batches.values()) { const batch=many(label,box,material,items); if (/glazing|mullion|rail|band/.test(label)) batch.castShadow=false; }
  return group;
}
