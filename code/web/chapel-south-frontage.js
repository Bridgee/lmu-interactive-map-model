import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial,setGroundUV } from './campus-ground-material.js';

const cube = new THREE.BoxGeometry();
const finish = (color,roughness=.9) => new THREE.MeshStandardMaterial({ color,roughness });
const stucco = finish(0xefece4);
const plaster = finish(0xd3ccbf);
const limestone = finish(0xd5c8b1);
const shadowStone = finish(0xa89a82);
const timber = finish(0x583921);
const frame = finish(0x7b573a);
const bronze = finish(0x806846,.7);
const iron = finish(0x383833,.72);
const clayTile = finish(0x854c39);
const tileCrown = finish(0xa2654b);
const glass = finish(0x293638,.52);
const roseTeal = finish(0x3a5054,.48);
const apron = groundMaterial('concrete',0xb9ac98);

function place(group,name,geometry,material,x,y,z) {
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = name;
  mesh.position.set(x,y,z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function box(group,name,material,x,y,z,width,height,depth) {
  const mesh = place(group,name,cube,material,x,y,z);
  mesh.scale.set(width,height,depth);
  return mesh;
}

function openArch(shape,center,width,spring,rise,reverse=false) {
  const half = width/2;
  const direction = reverse ? -1 : 1;
  const a = center+half*direction, b = center-half*direction;
  shape.lineTo(a,0).lineTo(a,spring)
    .quadraticCurveTo(a,spring+rise*.53,center,spring+rise)
    .quadraticCurveTo(b,spring+rise*.53,b,spring).lineTo(b,0);
  return shape;
}

export function chapelArchScreen(width,height,openings,depth) {
  const half = width/2;
  const shape = new THREE.Shape().moveTo(-half,0).lineTo(-half,height).lineTo(half,height).lineTo(half,0);
  for (const { center,width,spring,rise } of openings) openArch(shape,center,width,spring,rise);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:15});
}

export function chapelShellFootprint(footprint,frontage) {
  if (!frontage) return footprint;
  const { center_x_m:x, wall_z_m:z, door_wall_z_m:back, recess_width_m:width } = frontage;
  const east=x+width/2, west=x-width/2;
  return footprint.flatMap((point,i)=>{
    const next=footprint[i+1];
    if (!next || Math.abs(point[1]-z)>.12 || Math.abs(next[1]-z)>.12 || point[0]<east || next[0]>west) return [point];
    const at=(u)=>THREE.MathUtils.lerp(point[1],next[1],(point[0]-u)/(point[0]-next[0]));
    return [point,[east,at(east)],[east,back],[west,back],[west,at(west)]];
  });
}

function stoneArch(group,x,y,z,opening) {
  const { width,spring,rise }=opening;
  const profile=new THREE.Shape();
  profile.moveTo(-width/2-.13,0);
  openArch(profile,0,width+.26,spring,rise+.16,true);
  openArch(profile,0,width,spring,rise);
  profile.closePath();
  place(group,'Sacred Heart Chapel · carved stone archivolt',
    new THREE.ExtrudeGeometry(profile,{depth:.28,bevelEnabled:false,curveSegments:18}),limestone,x,y,z);
  for (const side of [-1,1]) {
    const curve=new THREE.QuadraticBezierCurve(
      new THREE.Vector2(side*width/2,spring),new THREE.Vector2(side*width/2,spring+rise*.53),
      new THREE.Vector2(0,spring+rise));
    const points=curve.getPoints(18).map(({x:u,y:v})=>new THREE.Vector3(x+u,y+v,z+.289));
    place(group,'Sacred Heart Chapel · archivolt beaded edge',
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),18,.041,6,false),shadowStone,0,0,0);
    for (let i=1;i<10;i++) {
      const tip=curve.getPoint(i/10);
      place(group,'Sacred Heart Chapel · carved cusp',new THREE.SphereGeometry(.068,6,5),limestone,
        x+tip.x-side*.034,y+tip.y-.042,z+.263).scale.set(.57,1.10,.60);
    }
  }
}

function door(group,x,y,z) {
  box(group,'Sacred Heart Chapel · recessed timber frame',iron,x,y+1.55,z,2.71,3.12,.13);
  for (const side of [-1,1]) {
    const leaf=x+side*.644;
    box(group,'Sacred Heart Chapel · carved timber door',timber,leaf,y+1.523,z+.077,1.258,3.03,.098);
    for(let row=0;row<5;row++) for(const offset of [-.298,.298]) {
      const at=y+.34+row*.585;
      box(group,'Sacred Heart Chapel · timber panel trim',frame,leaf+offset,at,z+.138,.51,.51,.031);
      box(group,'Sacred Heart Chapel · sunken timber panel',timber,leaf+offset,at,z+.155,.415,.402,.019);
      const relief=box(group,'Sacred Heart Chapel · timber panel diamond',frame,
        leaf+offset,at,z+.168,.14,.14,.024);
      relief.rotation.z=Math.PI/4;
    }
    box(group,'Sacred Heart Chapel · door pull',bronze,x+side*.153,y+1.40,z+.181,.055,.243,.087);
  }
}

function roseWindow(group,x,y,z) {
  for (const [radius,tube,offset,mat] of [[1.66,.103,.10,stucco],[1.52,.117,.176,limestone],[1.37,.045,.159,shadowStone]]) {
    place(group,'Sacred Heart Chapel · oculus stone molding',new THREE.TorusGeometry(radius,tube,9,44),mat,x,y,z+offset);
  }
  place(group,'Sacred Heart Chapel · shaded rose window',new THREE.CircleGeometry(1.39,44),glass,x,y,z+.07);
  place(group,'Sacred Heart Chapel · subdued rose leadwork',new THREE.TorusGeometry(.90,.020,6,36),roseTeal,x,y,z+.091);
  for (const offset of [-.88,-.45,0,.45,.88]) {
    const span=2*Math.sqrt(1.36**2-offset**2);
    box(group,'Sacred Heart Chapel · leaded glass division',roseTeal,x+offset,y,z+.096,.021,span,.018);
    box(group,'Sacred Heart Chapel · leaded glass division',roseTeal,x,y+offset,z+.096,span,.021,.018);
  }
}

function lancetLantern(group,x,y,z) {
  box(group,'Sacred Heart Chapel · lantern bracket',iron,x,y+.26,z,.043,.40,.062);
  place(group,'Sacred Heart Chapel · portico lantern',
    new THREE.CylinderGeometry(.110,.073,.31,6),bronze,x,y,z+.026);
  place(group,'Sacred Heart Chapel · lantern crown',
    new THREE.ConeGeometry(.12,.15,6),iron,x,y+.223,z+.026);
}

function wings(group,x,y,z,wings,datum) {
  for (const { x_span_m:[inner,outer], eaves_elevation_m, ridge_elevation_m, back_z_m } of wings) {
    const eave=eaves_elevation_m-datum, peak=ridge_elevation_m-datum;
    const length=outer-inner, zSpan=z-back_z_m;
    for (const side of [-1,1]) {
      const u=x+side*(inner+outer)/2;
      box(group,'Sacred Heart Chapel · stepped south aisle masonry',stucco,
        u,(eave+y-.35)/2,(z+back_z_m)/2,length,eave-y+.35,zSpan);
      box(group,'Sacred Heart Chapel · stepped aisle cornice',limestone,u,eave-.062,z-.043,length+.09,.17,.33);
      const slope=Math.atan2(peak-eave,zSpan);
      const clay = box(group,'Sacred Heart Chapel · stepped aisle clay roof',clayTile,
        u,(eave+peak)/2+.062,(z+back_z_m)/2,length+.19,.135,Math.hypot(zSpan,peak-eave)+.18);
      clay.rotation.x=slope;
      for(let offset=-length/2+.08;offset<length/2;offset+=.165) {
        const tile=box(group,'Sacred Heart Chapel · rolled clay tile course',tileCrown,
          u+offset,(eave+peak)/2+.141,(z+back_z_m)/2,.052,.040,Math.hypot(zSpan,peak-eave)+.135);
        tile.rotation.x=slope;
      }
      const windowHeight=length<3.4 ? 1.38 : .97;
      const sill=y+(eave-y)*.46;
      box(group,'Sacred Heart Chapel · aisle grille surround',limestone,u,sill,z+.026,.88,windowHeight,.105);
      box(group,'Sacred Heart Chapel · aisle grille recess',iron,u,sill,z+.096,.72,windowHeight-.14,.047);
      for (const gap of [-.24,-.08,.08,.24]) box(group,'Sacred Heart Chapel · aisle grille mullion',shadowStone,
        u+gap,sill,z+.126,.030,windowHeight-.15,.039);
      for(let gap=-windowHeight/2+.22;gap<windowHeight/2-.11;gap+=.165) {
        box(group,'Sacred Heart Chapel · aisle grille crossbar',shadowStone,u,sill+gap,z+.126,.72,.030,.039);
      }
    }
  }
}

export function buildChapelSouthFrontage(layout,datum) {
  const group=new THREE.Group();
  group.name='Sacred Heart Chapel · recessed south portico and stepped aisles';
  const { center_x_m:x, wall_z_m:z, door_wall_z_m:back, floor_elevation_m,
    cornice_elevation_m, recess_width_m:recess, face_width_m:width } = layout;
  const y=floor_elevation_m-datum, top=cornice_elevation_m-datum;
  const openings=[3.52,0,-3.52].map(center=>({center,width:3.08,spring:3.12,rise:2.38}));
  const screen=place(group,'Sacred Heart Chapel · three open pointed portals',
    chapelArchScreen(width,top-y,openings,.46),stucco,x,y,z-.39);
  screen.userData.walkBlocker=screen.userData.walkSolid=true;
  screen.userData.buildingPickable = true;
  const depth=z-back;
  const deck=new THREE.PlaneGeometry(recess,depth+.47).rotateX(-Math.PI/2);
  deck.translate(x,y+.006,(z+back+.47)/2);
  setGroundUV(deck);
  const floor=place(group,'Sacred Heart Chapel · sheltered stone portico floor',deck,apron,0,0,0);
  floor.userData.walkSurface=true;
  floor.castShadow=false;
  box(group,'Sacred Heart Chapel · shaded porch soffit',plaster,x,y+5.72,(z+back)/2,recess,.30,depth);
  box(group,'Sacred Heart Chapel · porch rear plaster',plaster,x,y+2.74,back+.016,recess,5.48,.052);
  for (const opening of openings) {
    const bay=x+opening.center;
    stoneArch(group,bay,y,z+.049,opening);
    door(group,bay,y,back+.082);
    if (opening.center) lancetLantern(group,bay,y+3.85,back+.19);
  }
  for (const offset of [-5.26,-1.76,1.76,5.26]) {
    for(const [w,h,v] of [[.42,.34,.17],[.35,.19,.435],[.34,.22,3.02]]) {
      box(group,'Sacred Heart Chapel · portal pier capital and foot',limestone,x+offset,y+v,z+.16,w,h,.46);
    }
    const pier=place(group,'Sacred Heart Chapel · engaged stone arch pier',
      new THREE.CylinderGeometry(.145,.162,2.49,10),limestone,x+offset,y+1.765,z+.16);
    pier.userData.walkBlocker=true;
  }
  roseWindow(group,x,y+7.78,z+.07);
  box(group,'Sacred Heart Chapel · parapet backing',stucco,x,top-.48,z-.17,width+.29,.96,.81);
  for (const [vertical,thickness,projection] of [[-.04,.16,.49],[-.24,.10,.45],[-.91,.10,.48],[-1.13,.14,.47]]) {
    box(group,'Sacred Heart Chapel · layered cornice',limestone,x,top+vertical,z+.12,width+.37,thickness,projection);
  }
  for(let i=0;i<31;i++) {
    const u=x+(i-15)*.407;
    place(group,'Sacred Heart Chapel · cornice tracery',new THREE.TorusGeometry(.123,.032,5,9),limestone,
      u,top-.54,z+.37).scale.set(.79,1.24,1);
    box(group,'Sacred Heart Chapel · cornice dentil',shadowStone,u,top-1.035,z+.35,.123,.12,.15).rotation.z=-.24;
    place(group,'Sacred Heart Chapel · parapet crest',new THREE.ConeGeometry(.118,.22,5),limestone,u,top+.133,z+.23);
  }
  for (const side of [-1,1]) {
    const u=x+side*(width/2-.16);
    const capitalTop=top+.22;
    const shaft=top-y-1.06;
    const column=place(group,'Sacred Heart Chapel · engaged round buttress',
      new THREE.CylinderGeometry(.42,.51,shaft,18),stucco,u,y+shaft/2+.30,z+.076);
    column.userData.walkBlocker=true;
    for (const [h,r,offset] of [[.22,.56,.26],[.20,.59,-.65],[.22,.60,-.33],[.16,.67,.01]]) {
      const at=offset>0 ? y+offset : capitalTop+offset;
      place(group,'Sacred Heart Chapel · buttress base and capital',
        new THREE.CylinderGeometry(r+.045,r,h,18),limestone,u,at,z+.083);
    }
    place(group,'Sacred Heart Chapel · slender finial core',
      new THREE.ConeGeometry(.27,2.41,10),shadowStone,u,capitalTop+1.19,z+.083);
    for (let i=0;i<7;i++) {
      const radius=.285-i*.033;
      place(group,'Sacred Heart Chapel · finial ring',
        new THREE.CylinderGeometry(radius*.81,radius,.148,10),limestone,u,capitalTop+.14+i*.27,z+.083);
    }
  }
  wings(group,x,y,z,layout.aisle_shoulders,datum);
  return group;
}
