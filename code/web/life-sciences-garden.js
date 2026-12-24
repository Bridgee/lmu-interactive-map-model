import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { addTrees } from './landscape.js?v=quality';

// Roof garden of the Life Sciences Building. Plan read against the 2026 satellite view, heights from USGS B23 lidar
// (NAVD88 metres), rails and planting from the published photographs. Doors, tables and rails on the north edge are estimated.
const knots = {
  west: [[-40.3,-133.85],[-36.2,-133.56],[-31,-133.17],[-25.2,-132.74],[-20,-132.26],[-15,-131.92],[-10,-131.63],[-5,-131.22],
    [0,-130.89],[4,-130.91],[9,-131.29],[15,-131.92],[21,-132.62],[27,-133.56],[34.1,-134.76]],
  // bed height at the west edge, and beside the path and stair
  outer: [[-40.3,55.8],[-22,55.75],[-18,55.3],[-14,54.8],[-10,54.15],[-6,53.35],[-2,52.5],[2,51.8],[6,51.1],[10,50.35],[14,49.65],[18,48.9],
    [22,48.3],[26,47.8],[30,47.2],[34.1,46.7]],
  inner: [[-40.3,55.9],[-21,55.88],[-20,55.79],[-18,55.47],[-16,55.25],[-14,55],[-12,54.8],[-10,54.47],[-8,54.08],[-6,53.66],[-4,53.28],
    [-2,52.87],[0,52.5],[2,52.2],[4,51.84],[6,51.5],[8,51.15],[10,50.82],[12.4,50.3],[15.4,49.75],[18.4,49.2],[21.4,48.68],[24,48.35],
    [26,48.15],[28,47.85],[30,47.42],[32,47.05],[34.1,46.8]],
  // strip between the upper stair and the terrace, and the concrete path itself
  beside: [[-40.3,55.9],[-21,55.95],[-19.5,55.86],[-18,55.72],[-16,55.48],[-14,55.26],[-12,55.02],[-10,54.66],[-8,54.32],[-6,53.92],
    [-4,53.5],[-2,53.15],[0,52.79],[2,52.4],[3.47,52.15]],
  level: [[-40.3,55.9],[-19,55.9],[-15.2,55.83],[-14.9,55.83]],
  path: [[-39.6,-129],[-34,-127.2],[-30.2,-125.2],[-25.5,-123.9],[-20.6,-122.95],[-16,-122.3],[-13,-121.85],[-10.4,-121.6],[-7.65,-121.4],
    [-5,-121.35],[4.4,-121.35]],
};
const eastEdge = [[-40.3,-116],[-36.5,-116],[-36.45,-112.6],[-34,-111.7],[-31,-111.2],[-29.05,-110.8],[-29,-110.6],[-17,-111],[-16.4,-113.5],[-15.6,-116],[-14.4,-117.7],[-12.6,-118.5],[-10,-118.75],[3.5,-118.8]];
const north = -40.3, south = 34.1, walkEnd = 3.47;
const PATH = 1.8, FLUSH = .03, GRAVEL = .31;
// Eighteen short flights with landings between them, read from the lidar returns on the treads: middle of the flight,
// level above it, risers. Three to four risers each, as on the photographs.
const stair = { west:-122.95, east:-120.56, base:46.80, going:.38 };
const flights = [[-14.55,55.86,3],[-11.85,55.37,3],[-9,54.90,3],[-6.7,54.41,3],[-4.3,53.92,3],[-1.8,53.44,3],[.87,52.98,3],[3.75,52.49,4],
  [7.9,51.88,4],[10.5,51.24,3],[12.95,50.79,3],[15.35,50.30,3],[17.9,49.82,3],[20.35,49.34,4],
  [23.65,48.72,3],[26.25,48.25,3],[29.1,47.78,3],[31.6,47.31,3]].map(([mid,top,risers],i,all)=>({ top, risers,
    from:mid-(risers-1)/2*stair.going, to:mid+(risers-1)/2*stair.going, bottom:all[i+1]?.[1] ?? stair.base, upper:mid<4 }));
// The four lowest flights widen towards the lawn; a concrete seat closes the west end of each landing.
const wide = [[-123.3,-122.95],[-123.75,-125.7],[-125.2,-126.5],[-127,-128.1]];
const seats = [[-125.7,-123.3,22.75,24.05,48.72],[-126.5,-123.75,25.65,26.7,48.25],[-128.1,-125.2,28.2,29.3,47.78],
  [-130.1,-127,30.65,31.75,47.31],[-131.6,-128.2,33.75,34.5,47.22]];
const lawnEdge = [[22.75,-125.7],[25.65,-126.5],[28.2,-128.1],[30.65,-130.05]];   // west limit of the paving from here southwards
const terrace = { level:51.40, east:-110.6, south:6.4 };
const lookout = { x:-122.7, z:-28.1, radius:5.9 };
const branches = [
  { width:1.9, points:[[-117.6,-25.35],[-114,-24.75],[-110.6,-24.3]] },
  { width:1.6, points:[[-119.5,-31.5],[-118.75,-34.4],[-118.2,-36.4],[-117.3,-37.5],[-115.85,-37.75]] },
];

function curve(table) {
  const slope = table.slice(1).map(([z,v],i) => (v-table[i][1])/(z-table[i][0]));
  const tangent = table.map((_,i) => i===0 ? slope[0] : i===slope.length ? slope[i-1]
    : slope[i-1]*slope[i]>0 ? 2*slope[i-1]*slope[i]/(slope[i-1]+slope[i]) : 0);
  return (z) => {
    if (z<=table[0][0]) return table[0][1];
    const i = table.findIndex(([end]) => end>=z);
    if (i<0) return table.at(-1)[1];
    const [a,va]=table[i-1], [b,vb]=table[i], h=b-a, t=(z-a)/h, t2=t*t, t3=t2*t;
    return (2*t3-3*t2+1)*va+(t3-2*t2+t)*h*tangent[i-1]+(-2*t3+3*t2)*vb+(t3-t2)*h*tangent[i];
  };
}
function straight(table) {
  return (z) => {
    const i = table.findIndex(([end]) => end>=z);
    if (i<=0) return i===0 ? table[0][1] : table.at(-1)[1];
    const [a,va]=table[i-1], [b,vb]=table[i];
    return THREE.MathUtils.lerp(va,vb,(z-a)/(b-a));
  };
}
const westAt = curve(knots.west), outerAt = curve(knots.outer), innerAt = curve(knots.inner), pathAt = curve(knots.path), eastAt = straight(eastEdge);
const besideAt = curve(knots.beside), levelAt = curve(knots.level), pathFoot = flights[0].from, stairHead = flights[7].to;
const bedEnd = (z) => z<=stairHead ? pathAt(z)-PATH/2 : lawnEdge.findLast(([from])=>z>=from)?.[1] ?? stair.west;
const elevationAt = (x,z) => z<walkEnd && x>pathAt(z) ? besideAt(z) : THREE.MathUtils.lerp(outerAt(z),innerAt(z),
  THREE.MathUtils.clamp((x-westAt(z))/((z<=stairHead?pathAt(z)-PATH/2:stair.west)-westAt(z)),0,1));
// Underside of the roof slab, for whatever stands below it
export const gardenWest = westAt;
export const gardenSoffit = (x,z) => elevationAt(Math.min(x,-122.4),z)-(z<=walkEnd?.42:.84);

function clearOfPaving(x,z) {
  if (Math.hypot(x-lookout.x,z-lookout.z)<lookout.radius+.32) return false;
  if (z<stairHead && Math.abs(x-pathAt(z))<PATH/2+(x<pathAt(z)&&z>pathFoot?.62:.27)) return false;
  if (seats.some(([x1,x2,z1,z2])=>x>x1-.3 && x<x2+.3 && z>z1-.3 && z<z2+.3)) return false;
  return !branches.some(({width,points}) => points.slice(1).some(([bx,bz],i) => {
    const [ax,az]=points[i], dx=bx-ax, dz=bz-az, t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-ax-t*dx,z-az-t*dz)<width/2+.27;
  }));
}

export function buildLifeSciencesGarden(group, green, terrain, base) {
  const local = (elevation) => elevation-terrain.referenceElevation-base;
  const top = (x,z) => local(elevationAt(x,z));
  const garden = new THREE.Group();
  garden.name = 'Life Sciences · sloped green roof structure and stair';
  group.add(garden);
  const box = new THREE.BoxGeometry(1,1,1), round = new THREE.CylinderGeometry(1,1,1,48), tube = new THREE.CylinderGeometry(1,1,1,8);
  const meadow = groundMaterial('grass',0x74824f), paving = groundMaterial('concrete',0xcac8bc);
  const concrete = new THREE.MeshStandardMaterial({color:0xc7c5b7,roughness:.95});
  const curbing = new THREE.MeshStandardMaterial({color:0xdedcd2,roughness:.88});
  const gravel = new THREE.MeshStandardMaterial({color:0xa9a294,roughness:1});
  const boards = new THREE.MeshStandardMaterial({color:0x9a866c,roughness:.92});
  const steel = new THREE.MeshStandardMaterial({color:0xa3a7a5,roughness:.5,metalness:.18});
  const soffit = new THREE.MeshStandardMaterial({color:0xdedcd5,emissive:0x55534e,roughness:.94,side:THREE.DoubleSide}); // white plaster lit from the paving
  const zinc = new THREE.MeshStandardMaterial({color:0xe1e2dc,roughness:.63,metalness:.13,side:THREE.DoubleSide});
  const glass = new THREE.MeshStandardMaterial({color:0x55707a,roughness:.3,metalness:.14});
  const growing = new THREE.MeshStandardMaterial({color:0x5f5a42,roughness:.98});

  const mesh = (name,shape,material,position=[0,0,0],scale=[1,1,1],parent=garden) => {
    const object=new THREE.Mesh(shape,material);
    object.name=name;
    object.position.set(...position);
    object.scale.set(...scale);
    object.castShadow=object.receiveShadow=true;
    parent.add(object);
    return object;
  };
  const surface = (name,vertices,material,parent=garden) => {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    if (material.map) setGroundUV(geometry);
    return mesh(name,geometry,material,undefined,undefined,parent);
  };
  const bar = (name,material,start,end,radius,shape=tube) => {
    const a=new THREE.Vector3(...start), delta=new THREE.Vector3(...end).sub(a), length=delta.length();
    const flat=shape===box, part=mesh(name,shape,material,a.addScaledVector(delta,.5).toArray(),flat?[radius,length,radius]:[radius,length,radius]);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    return part;
  };
  // a..b is the near row and c..d the far row, seen from above
  const quad = (list,a,b,c,d) => list.push(...a,...c,...b,...b,...c,...d);

  const rows=[...new Set([...Array.from({length:Math.ceil((south-north)/.4)+1},(_,i)=>Math.min(south,north+i*.4)),
    ...eastEdge.map(([z])=>z),walkEnd,pathFoot,...[stairHead,...lawnEdge.map(([z])=>z)].flatMap(z=>[z-.02,z])])].sort((a,b)=>a-b).filter((z,i,all)=>i===0||z-all[i-1]>.015);
  const shell=[], lip=[], seams=[], bed=[], strip=[], walk=[], wall=[], kerb=[];
  const outline = (z) => {
    const west=westAt(z), inner=bedEnd(z), garden=z<=walkEnd, east=garden?eastAt(z):stair.east;
    const y=(x)=>top(x,z), edge=y(west), low=garden?0:.42;
    const fall=THREE.MathUtils.lerp(.64,1.02,THREE.MathUtils.smoothstep(edge-local(46.7),0,4.2));
    return { z, west, inner, east, edge, mid:garden?pathAt(z)+PATH/2:inner, next:garden?local(besideAt(z)):y(inner), side:y(inner), low, lip:[west-.66,edge-fall,z] };
  };
  for (let i=1;i<rows.length;i++) {
    const a=outline(rows[i-1]), b=outline(rows[i]);
    if (rows[i-1]>=walkEnd) { a.east=stair.east; a.low=.42; }
    const p=(row,x,y)=>[x,y,row.z];
    quad(shell,p(a,a.west,a.edge-.06),p(a,a.inner,a.side-.06),p(b,b.west,b.edge-.06),p(b,b.inner,b.side-.06));
    quad(shell,p(a,a.inner,a.side-.06-a.low),p(a,a.east,a.side-.06-a.low),p(b,b.inner,b.side-.06-b.low),p(b,b.east,b.side-.06-b.low));
    if (a.low) quad(shell,p(a,a.inner,a.side-.06),p(a,a.inner,a.side-.48),p(b,b.inner,b.side-.06),p(b,b.inner,b.side-.48));
    // Hidden inside the fascia: a slab without an underside here reads as a building around whoever walks below
    quad(shell,p(a,a.west,a.edge-.3),p(b,b.west,b.edge-.3),p(a,a.west+.55,a.edge-.42),p(b,b.west+.55,b.edge-.42));
    quad(shell,p(a,a.west+.55,a.edge-.42),p(b,b.west+.55,b.edge-.42),p(a,a.inner,a.side-.42-a.low),p(b,b.inner,b.side-.42-b.low));
    quad(shell,p(a,a.inner,a.side-.42-a.low),p(b,b.inner,b.side-.42-b.low),p(a,a.east,a.side-.42-a.low),p(b,b.east,b.side-.42-b.low));
    quad(shell,p(a,a.east,a.side-.06-a.low),p(a,a.east,a.side-.42-a.low),p(b,b.east,b.side-.06-b.low),p(b,b.east,b.side-.42-b.low));
    for (const [row,on] of [[a,i===1],[b,i===rows.length-1]]) if (on) {
      quad(shell,p(row,row.west,row.edge-.06),p(row,row.inner,row.side-.06),p(row,row.west+.55,row.edge-.42),p(row,row.inner,row.side-.42-row.low));
      quad(shell,p(row,row.inner,row.side-.06-row.low),p(row,row.east,row.side-.06-row.low),p(row,row.inner,row.side-.42-row.low),p(row,row.east,row.side-.42-row.low));
    }
    quad(lip,p(a,a.west,a.edge),p(b,b.west,b.edge),a.lip,b.lip);
    quad(lip,a.lip,b.lip,p(a,a.west+.55,a.edge-.42),p(b,b.west+.55,b.edge-.42));
    if (i%2) seams.push(a.west-.009,a.edge,a.z,a.lip[0]-.009,a.lip[1],a.z);
    quad(strip,p(a,a.west,a.edge),p(a,a.west+GRAVEL,top(a.west+GRAVEL,a.z)),p(b,b.west,b.edge),p(b,b.west+GRAVEL,top(b.west+GRAVEL,b.z)));
    quad(bed,p(a,a.west+GRAVEL,top(a.west+GRAVEL,a.z)),p(a,a.inner,a.side),p(b,b.west+GRAVEL,top(b.west+GRAVEL,b.z)),p(b,b.inner,b.side));
    if (rows[i]<=walkEnd) {
      quad(bed,p(a,a.inner,a.side),p(a,a.mid,a.next),p(b,b.inner,b.side),p(b,b.mid,b.next));
      quad(bed,p(a,a.mid,a.next),p(a,a.east,a.next),p(b,b.mid,b.next),p(b,b.east,b.next));
      if (rows[i-1]>=-39.7 && rows[i]<=pathFoot+.001) {
        const up=(row)=>local(levelAt(row.z))+FLUSH+.012, l=(row,drop=0)=>p(row,pathAt(row.z)-PATH/2,up(row)-drop), r=(row,drop=0)=>p(row,pathAt(row.z)+PATH/2,up(row)-drop);
        quad(walk,l(a),r(a),l(b),r(b));
        quad(kerb,l(a,.8),l(a),l(b,.8),l(b)); quad(kerb,r(a),r(a,.8),r(b),r(b,.8));
      }
      if (rows[i-1]>=-17.01) quad(wall,p(a,a.east,a.next),p(b,b.east,b.next),p(a,a.east,local(terrace.level)-.24),p(b,b.east,local(terrace.level)-.24));
      if (rows[i]<=-29.04 || rows[i-1]>=-17.01) bar('Roof garden · white edge curb',curbing,p(a,a.east-.09,a.next+.06),p(b,b.east-.09,b.next+.06),.2,box);
    }
  }
  surface('Life Sciences · continuous opaque roof slab and stair soffit',shell,soffit).userData.walkSolid=true;
  surface('Life Sciences · folded zinc west fascia',lip,zinc);
  const seamLines=new THREE.BufferGeometry();
  seamLines.setAttribute('position',new THREE.Float32BufferAttribute(seams,3));
  const joints=new THREE.LineSegments(seamLines,new THREE.LineBasicMaterial({color:0x9faaa9,transparent:true,opacity:.56}));
  joints.name='Folded west zinc fascia · standing seams';
  garden.add(joints);
  surface('Roof garden · gravel strip at the edge',strip,gravel);
  surface('California meadow substrate',bed,meadow,green);
  surface('Roof garden · continuous concrete path',walk,paving).userData.walkSurface=true;
  const sides=concrete.clone(); sides.side=THREE.DoubleSide;
  surface('Roof garden · edge of the concrete path',kerb,sides);
  const retaining=curbing.clone(); retaining.side=THREE.DoubleSide;
  surface('Teaching terrace · curved retaining wall',wall,retaining).userData.walkBlocker=true;
  const northY=local(innerAt(north));
  bar('Roof garden · white edge curb',curbing,[westAt(north),top(westAt(north),north)+.06,north+.09],[eastAt(north),northY+.06,north+.09],.2,box);

  // Branches and the timber lookout lie level with the path.
  const deckY=northY+FLUSH;
  for (const {width,points} of branches) {
    const vertices=[], edge=points.map(([x,z],j)=>{
      const a=points[Math.max(0,j-1)], b=points[Math.min(points.length-1,j+1)], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const dx=-(b[1]-a[1])*width/(2*length), dz=(b[0]-a[0])*width/(2*length);
      return [[x+dx,deckY+.008,z+dz],[x-dx,deckY+.008,z-dz]];
    });
    for (let j=1;j<edge.length;j++) quad(vertices,...edge[j-1],...edge[j]);
    const paved=paving.clone(); paved.side=THREE.DoubleSide;
    surface('Roof garden · side path',vertices,paved).userData.walkSurface=true;
  }
  mesh('Lookout · deck edge band',round,curbing,[lookout.x,deckY-.085,lookout.z],[lookout.radius+.1,.14,lookout.radius+.1]);
  mesh('Level circular third-floor lookout',round,boards,[lookout.x,deckY-.078,lookout.z],[lookout.radius,.14,lookout.radius]).userData.walkSurface=true;
  const gaps=[];
  for (let x=-lookout.radius+.19;x<lookout.radius;x+=.19) {
    const half=Math.sqrt(lookout.radius**2-x*x);
    gaps.push(lookout.x+x,deckY-.004,lookout.z-half,lookout.x+x,deckY-.004,lookout.z+half);
  }
  const gapGeometry=new THREE.BufferGeometry();
  gapGeometry.setAttribute('position',new THREE.Float32BufferAttribute(gaps,3));
  const boardGaps=new THREE.LineSegments(gapGeometry,new THREE.LineBasicMaterial({color:0x6e5f4b,transparent:true,opacity:.5}));
  boardGaps.name='Lookout · timber board joints';
  garden.add(boardGaps);
  for (const [x,z] of [[-120.3,-24.9],[-119.4,-28.7],[-121.4,-31.9],[-127,-27]]) {
    mesh('Lookout outdoor table',round,concrete,[x,deckY+.74,z],[.34,.05,.34]);
    mesh('Lookout table pedestal',round,steel,[x,deckY+.37,z],[.039,.72,.039]);
    for (const angle of [.24,2.35,4.54]) {
      const cx=x+.68*Math.cos(angle), cz=z+.68*Math.sin(angle);
      mesh('Lookout metal chair seat',box,steel,[cx,deckY+.43,cz],[.35,.046,.35]);
      for (const dx of [-.132,.132]) for (const dz of [-.132,.132]) mesh('Lookout chair leg',box,steel,[cx+dx,deckY+.21,cz+dz],[.024,.42,.024]);
      mesh('Lookout chair back',box,steel,[cx+.15*Math.cos(angle),deckY+.61,cz+.15*Math.sin(angle)],[.04,.31,.33]).rotation.y=-angle;
    }
  }
  const [doorX,doorZ]=branches[0].points.at(-1);
  mesh('Roof garden door · glazing',box,glass,[doorX+.06,deckY+1.1,doorZ],[.08,2.2,1.8]);
  for (const side of [-.92,0,.92]) mesh('Roof garden door · frame',box,steel,[doorX+.03,deckY+1.1,doorZ+side],[.1,2.24,.06]);
  mesh('Roof garden door · head',box,steel,[doorX+.03,deckY+2.24,doorZ],[.1,.08,1.92]);

  // Guard: posts, steel mesh and one smooth top rail along the open west and north edges.
  const wires=[];
  const guard = (at,length) => {
    const count=Math.round(length/1.55);
    for (let i=0;i<=count;i++) {
      const [x,y,z]=at(i/count*length);
      mesh('Roof edge guard post',box,steel,[x,y+.53,z],[.04,1.06,.04]);
      if (i) {
        const [u,v,w]=at((i-1)/count*length);
        bar('Roof edge guard · smooth top rail',steel,[u,v+1.06,w],[x,y+1.06,z],.022);
        bar('Roof edge guard · lower mesh frame',steel,[u,v+.12,w],[x,y+.12,z],.011);
      }
    }
    const lift=(s,h)=>{ const [x,y,z]=at(THREE.MathUtils.clamp(s,0,length)); return [x,y+h,z]; };
    for (let s=0;s<length;s+=.16) for (const direction of [-1,1]) {
      const end=THREE.MathUtils.clamp(s+direction*.88,0,length);
      wires.push(...lift(s,.13),...lift(end,.13+Math.abs(end-s)));
    }
  };
  guard((s)=>[westAt(north+s)+.16,top(westAt(north+s),north+s),north+s],south-north);
  guard((s)=>{ const x=westAt(north)+.16+s; return [x,top(x,north),north+.16]; },eastAt(north)-westAt(north)-.3);
  guard((s)=>[-115.85+s,northY,-36.33],3.1);
  guard((s)=>[eastAt(-36.33+s)-.12,northY,-36.33+s],7.2);
  const wireGeometry=new THREE.BufferGeometry();
  wireGeometry.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
  const mesh2=new THREE.LineSegments(wireGeometry,new THREE.LineBasicMaterial({color:0x818b85,transparent:true,opacity:.3}));
  mesh2.name='Roof edge guard · diagonal steel mesh';
  garden.add(mesh2);

  // Stair from the forecourt to the garden path, a landing beside the teaching terrace on the way.
  const step=(name,x1,x2,z1,z2,y,h=z2<=walkEnd+.6?.36:.7)=>{ const tread=mesh(name,box,concrete,[(x1+x2)/2,local(y)-h/2,(z1+z2)/2],[x2-x1,h,z2-z1]); tread.userData.walkSurface=tread.userData.walkStair=true; return tread; };
  const cheek=[], rise=({top,bottom,risers})=>(top-bottom)/risers;
  flights.forEach((f,i)=>{
    const [flightWest,landingWest]=f.upper ? [0,0] : wide[i-14] ?? [stair.west,stair.west], before=flights[i-1];
    const span=(z,west)=>f.upper ? [pathAt(z)-PATH/2,pathAt(z)+PATH/2] : [west,stair.east];
    if (before) {
      const z=(before.to+f.from)/2, [x1,x2]=span(z,landingWest);
      if (before.upper && !f.upper) step('Roof stair landing',x1,-118.7,before.to,f.from,f.top);
      else step('Roof stair landing',x1,x2,before.to,f.from,f.top);
    }
    for (let k=1;k<f.risers;k++) {
      const z1=f.from+(k-1)*stair.going, [x1,x2]=span(z1+stair.going/2,flightWest);
      step('Exterior concrete stair tread',x1,x2,z1,z1+stair.going+.012,f.top-k*rise(f));
    }
  });
  step('Roof stair landing',-130,stair.east,flights.at(-1).to,33.6,stair.base);
  step('Roof stair landing',pathAt(4)+PATH/2,-118.7,walkEnd+.02,stairHead+.02,flights[8].top);
  mesh('Roof garden · curb above the landing',box,curbing,[(pathAt(4)+PATH/2-118.7)/2,local(51.95),walkEnd],[-118.7-pathAt(4)-PATH/2,.62,.16]);
  for (const [x1,x2,z1,z2,y] of seats) {
    const seat=mesh('Roof garden stair · concrete seat wall',box,concrete,[(x1+x2)/2,local(y)-.6,(z1+z2)/2],[x2-x1,1.2,z2-z1]);
    seat.userData.walkSurface=seat.userData.walkSeat=true;
  }
  for (const i of [1,2]) mesh('Teaching terrace · entrance step',box,concrete,[-118.7+(i-.5)*.36,local(flights[8].top-i*(flights[8].top-terrace.level)/3)-.15,5.35],[.37,.3,2.1])
    .userData.walkSurface=true;
  for (let z=pathFoot;z<22.7;z+=.5) {                        // sloping concrete band between the treads and the planting
    const at=(v)=>{ const x=v<=stairHead?pathAt(v)-PATH/2:stair.west, y=local(innerAt(v))+.13; return [[x-.32,y-.45,v],[x-.32,y,v],[x+.01,y,v]]; };
    const a=at(z), b=at(Math.min(z+.5,22.7)); quad(cheek,a[0],a[1],b[0],b[1]); quad(cheek,a[1],a[2],b[1],b[2]);
  }
  surface('Roof stair · sloping concrete band beside the treads',cheek,sides);

  // Handrails: level grip above each landing, sloping over each flight, a post at both ends
  const railing=(xAt,first,last,joined)=>{
    let previous;
    for (const f of flights.slice(first,last+1)) {
      const high=local(f.top)+.9, low=local(f.bottom+rise(f))+.9, z1=f.from-.12, z2=f.to-.1, p=(z,y)=>[xAt(z),y,z];
      if (previous && joined) {
        bar('Roof stair · level handrail',steel,p(previous,high),p(z1,high),.021);
        if (z1-previous>1.9) bar('Roof stair · handrail post',steel,p((z1+previous)/2,high-.9),p((z1+previous)/2,high),.019);
      } else bar('Roof stair · level handrail',steel,p(z1-.3,high),p(z1,high),.021);
      bar('Roof stair · sloping handrail',steel,p(z1,high),p(z2,low),.021);
      bar('Roof stair · handrail post',steel,p(z1,high-.9),p(z1,high),.019);
      bar('Roof stair · handrail post',steel,p(z2,low-.9),p(z2,low),.019);
      const end=z2+(joined?.2:.3), foot=local(f.bottom)+.9;
      bar('Roof stair · sloping handrail',steel,p(z2,low),p(end,foot),.021);
      if (!joined) bar('Roof stair · handrail post',steel,p(end,foot-.9),p(end,foot),.019);
      previous=end;
    }
  };
  railing((z)=>pathAt(z)-PATH/2+.08,0,7,true);
  railing((z)=>pathAt(z)+PATH/2-.08,0,7,true);
  railing(()=>stair.west+.09,8,13,true);
  railing(()=>stair.east-.3,8,17,true);

  // Second-floor teaching terrace between the curved wall and the laboratory wing.
  const teachingY=local(terrace.level);
  const floor=new THREE.Shape(rows.filter(z=>z>=-17 && z<=walkEnd).map(z=>new THREE.Vector2(eastAt(z),-z))
    .concat([[-118.75,terrace.south],[terrace.east,terrace.south],[terrace.east,-17]].map(([x,z])=>new THREE.Vector2(x,-z))));
  mesh('Second-floor teaching terrace paving',new THREE.ExtrudeGeometry(floor,{depth:.24,bevelEnabled:false}).rotateX(-Math.PI/2),
    concrete,[0,teachingY-.24,0]).userData.walkSurface=true;
  const crops=[];
  for (const [x,from,to] of [[-116.7,-8.9,4],[-114.8,-10.9,4],[-113.2,-10.9,4],[-111.4,-10.9,4]]) {
    mesh('Teaching terrace linear raised planter',box,curbing,[x,teachingY+.2,(from+to)/2],[.78,.4,to-from]).userData.walkBlocker=true;
    mesh('Second-floor research planting strip',box,growing,[x,teachingY+.405,(from+to)/2],[.66,.03,to-from-.12],green);
    for (let z=from+.3;z<to-.2;z+=.42) crops.push([x+.12*Math.sin(z*9),teachingY+.41,z]);
  }

  // Low mixed groundcover, clumps of tall grass and a few poppies.
  const plants=[];
  for (let z=north+.5;z<south-.3;z+=.47) for (let x=westAt(z)+.6;x<(z<walkEnd?eastAt(z)-.4:bedEnd(z)-(z<22.7?.6:.3));x+=.5) {
    const px=x+.2*Math.sin(z*7+x*10), pz=z+.18*Math.cos(x*4);
    if (clearOfPaving(px,pz) && px<(pz<walkEnd?eastAt(pz)-.35:bedEnd(pz)-(pz<22.7?.6:.3)) && px>westAt(pz)+.5) plants.push([px,top(px,pz),pz]);
  }
  const dome=new THREE.IcosahedronGeometry(1,0);
  dome.setAttribute('normal',dome.getAttribute('position').clone());     // rounded shading on few faces
  const leaf=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.99}), place=new THREE.Object3D(), color=new THREE.Color();
  const instances=(name,shape,material,list,set)=>{
    const batch=new THREE.InstancedMesh(shape,material,list.length);
    batch.name=name;
    list.forEach((item,i)=>{ set(item,i); place.updateMatrix(); batch.setMatrixAt(i,place.matrix); batch.setColorAt(i,color); });
    batch.receiveShadow=true;
    green.add(batch);
  };
  const hues=[0x718448,0x76884c,0x6b7e45,0x738549,0x7d8850,0x6e854c], bunches=[], flowers=[];
  instances('Low California meadow groundcover',dome,leaf,[...plants,...crops],([x,y,z],i)=>{
    const f=(Math.sin(i*4.382)+1)/2, drift=Math.sin(x*.6+z*.31)*Math.cos(z*.27);
    place.position.set(x,y+.01,z); place.rotation.set(0,i*2.393,0); place.scale.set(.27+f*.13,.045+f*.05,.28+(1-f)*.13);
    color.setHex(hues[(i+Math.floor(i/17))%hues.length]);
    if (i<plants.length && f>.80 && drift>.05) bunches.push([x,y,z,f,drift]);
    if (i<plants.length && f<.17 && drift>.2) flowers.push([x,y,z,f,drift]);
  });
  const blades=[];
  for (let i=0;i<19;i++) {
    const a=i*2.39996, radius=.36+.61*(i%7)/6, height=.52+.47*(i%5)/4, x=Math.cos(a)*radius, z=Math.sin(a)*radius;
    const tx=Math.sin(a)*.042, tz=-Math.cos(a)*.042;
    blades.push(0,0,0,x*.41+tx,height*.7,z*.41+tz,x*.41-tx,height*.7,z*.41-tz,x*.41-tx,height*.7,z*.41-tz,x*.41+tx,height*.7,z*.41+tz,x,height,z);
  }
  const tuft=new THREE.BufferGeometry();
  tuft.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
  tuft.setAttribute('normal',new THREE.Float32BufferAttribute(blades.map((_,i)=>i%3===1?1:0),3));
  instances('Muhlenbergia bunchgrass drifts',tuft,new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:.99}),bunches,([x,y,z,f,drift],i)=>{
    place.position.set(x,y+.02,z); place.rotation.set(0,i*2.39996,0); place.scale.set(.42+drift*.2,.55+(f-.8)*2,.42+drift*.18);
    color.setHex(i%4===0?0xb0a274:0x8c9a68);
  });
  instances('California poppies',dome,leaf,flowers.flatMap(p=>[0,1,2].map(j=>[...p,j])),([x,y,z,f,,j])=>{
    place.position.set(x+.13*Math.sin(j*2),y+.15+f*.3+j*.02,z+.13*Math.cos(j*2)); place.rotation.set(0,0,0); place.scale.set(.036,.028,.036);
    color.setHex(j===2?0xd9c95e:0xe08a35);
  });
  // Two trees by the lower landings, crowns as in the 2023 lidar returns.
  addTrees(green,[[-130.1,28.4,5.2,1.9],[-124.8,32.75,5.6,2]].map(([x,z,height,radius])=>({
    xz_m:[x,z],ground_m:x>-126?local(stair.base)-.02:top(x,z),height_m:height,radius_m:radius,form:'broadleaf'})),new THREE.MeshStandardMaterial({color:0x607c49,roughness:.93}));
}
