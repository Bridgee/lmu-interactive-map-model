import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { signLettering } from './campus-sign-lettering.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';

export function buildLawtonSeating(terrain, seating) {
  const group = new THREE.Group();
  group.name = 'Lawton Plaza terraced seating';
  const concrete = groundMaterial('stone',0xd7d1c4);
  const paving = groundMaterial('concrete',0xb4ae9e);
  const { inner_edge_xz_m, outer_edge_xz_m, inner_edge_navd88_m, outer_edge_navd88_m,
    terrace_count: rows, seat_depth_m: seatDepth } = seating;
  const heights = [...inner_edge_navd88_m, ...outer_edge_navd88_m]
    .map((elevation) => elevation - terrain.referenceElevation);
  const inner = new THREE.CatmullRomCurve3(inner_edge_xz_m.map(([x, z], i) => new THREE.Vector3(x, heights[i], z)));
  const outer = new THREE.CatmullRomCurve3(outer_edge_xz_m.map(([x, z], i) =>
    new THREE.Vector3(x, heights[inner_edge_xz_m.length + i], z)));
  const fronts = [], treads = [];
  const samples = 80;
  function quad(target, a, b, c, d) {
    target.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  for (let row = 0; row < rows; row++) {
    const edge = row / rows;
    const next = (row + 1) / rows;
    const vertices = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const low = inner.getPoint(t), high = outer.getPoint(t);
      const horizontalRun = Math.hypot(high.x - low.x, high.z - low.z);
      const back = edge + Math.min((next - edge) * 0.42, seatDepth / horizontalRun);
      const rise = (high.y - low.y) / rows;
      const level = low.y + row * rise + 0.07;
      const point = (fraction, y) => [
        THREE.MathUtils.lerp(low.x, high.x, fraction), y, THREE.MathUtils.lerp(low.z, high.z, fraction),
      ];
      vertices.push([point(edge, level - (row ? 0.04 : 0.10)), point(edge, level + rise + 0.10),
        point(back, level + rise + 0.10), point(back, level + rise),
        point(next, level + rise)]);
    }
    for (let i = 1; i < vertices.length; i++) {
      const [a0, a1, a2, a3, a4] = vertices[i - 1];
      const [b0, b1, b2, b3, b4] = vertices[i];
      quad(fronts, a0, b0, a1, b1);
      quad(fronts, a1, b1, a2, b2);
      quad(fronts, a2, b2, a3, b3);
      quad(treads, a3, b3, a4, b4);
    }
  }
  for (const [name, positions, material] of [['Concrete risers and seat caps', fronts, concrete], ['Paved treads', treads, paving]]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function stageFrame(footprint, stage, reference, base) {
  const [[ax,az],[bx,bz],[cx,cz],[dx,dz]] = footprint;
  const origin=stage.roof_plane.origin_xz_m;
  const [slopeX,slopeZ]=stage.roof_plane.slope_xz;
  const roofAt=(x,z)=>stage.roof_plane.elevation_m-reference-base + (x-origin[0])*slopeX + (z-origin[1])*slopeZ;
  function at(u,v) {
    const mix=THREE.MathUtils.lerp;
    return [mix(mix(ax,dx,u),mix(bx,cx,u),v),mix(mix(az,dz,u),mix(bz,cz,u),v)];
  }
  return { at, roofAt, deck:stage.deck_elevation_m-reference-base };
}

function positionsGeometry(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  return geometry;
}

function quad(target,a,b,c,d) {
  target.push(...a,...b,...c,...c,...b,...d);
}

function ringAt(frame, inset, offset) {
  return [[inset,inset],[inset,1-inset],[1-inset,1-inset],[1-inset,inset]].map(([u,v])=>{
    const [x,z]=frame.at(u,v);
    return [x,frame.roofAt(x,z)-offset,z];
  });
}

export function lawtonStageRoofGeometry(footprint, stage, reference, base) {
  const frame=stageFrame(footprint,stage,reference,base);
  const roof=ringAt(frame,0,0);
  const lip=ringAt(frame,0,.076);
  const inside=ringAt(frame,stage.frame_inset_fraction,stage.roof_depth_m);
  const positions=[];
  quad(positions,roof[0],roof[1],roof[3],roof[2]);
  for (let i=0;i<4;i++) {
    const j=(i+1)%4;
    quad(positions,roof[j],roof[i],lip[j],lip[i]);
    quad(positions,lip[j],lip[i],inside[j],inside[i]);
  }
  // Close the collision shell just above the visible black liner. Its
  // down-facing underside distinguishes the covered stage from a solid roof.
  const soffit=ringAt(frame,stage.frame_inset_fraction,.11);
  for (let i=0;i<4;i++) {
    const j=(i+1)%4;
    quad(positions,inside[i],inside[j],soffit[i],soffit[j]);
  }
  quad(positions,soffit[1],soffit[0],soffit[2],soffit[3]);
  return positionsGeometry(positions);
}

export function lawtonStageDeckFootprint(footprint,stage,reference,base) {
  const ring=ringAt(stageFrame(footprint,stage,reference,base),stage.deck_inset_fraction,0).map(([x,,z])=>[x,z]);
  return [...ring,ring[0]];
}

function perforatedBeam(a,b,frame,depth) {
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const shape=new THREE.Shape();
  shape.moveTo(0,0).lineTo(length,0).lineTo(length,depth).lineTo(0,depth).closePath();
  const cells=Math.floor(length/.68);
  for (let i=0;i<cells;i++) {
    const hole=new THREE.Path();
    hole.absellipse(length*(i+.5)/cells,depth*.48,.166,.139,0,Math.PI*2,true);
    shape.holes.push(hole);
  }
  const web=new THREE.ExtrudeGeometry(shape,{depth:.043,bevelEnabled:false,curveSegments:7});
  const flange=new THREE.BoxGeometry(length,.042,.137).translate(length/2,0,.022);
  const heading=-Math.atan2(b[1]-a[1],b[0]-a[0]);
  for (const geometry of [web,flange]) {
    geometry.rotateY(heading).translate(a[0],0,a[1]);
    const vertices=geometry.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      const x=vertices.getX(i),z=vertices.getZ(i);
      vertices.setY(i,vertices.getY(i)+frame.roofAt(x,z)-.57);
    }
    geometry.computeVertexNormals();
  }
  return [web,flange];
}

export function buildLawtonStage(footprint, stage, deckGeometry, terrain, base) {
  const group=new THREE.Group();
  group.name='Drollinger Family Stage · raised deck and perforated steel roof';
  const frame=stageFrame(footprint,stage,terrain.referenceElevation,base);
  const steel=new THREE.MeshStandardMaterial({color:0x858582,roughness:.6,metalness:.39});
  const gray=new THREE.MeshStandardMaterial({color:0xb9b4a9,roughness:.92});
  const black=new THREE.MeshStandardMaterial({color:0x404044,roughness:.81,side:THREE.DoubleSide});
  const fixture=new THREE.MeshStandardMaterial({color:0xc2bbb1,roughness:.58,emissive:0xffe4c4,emissiveIntensity:0});
  fixture.userData.nightGlow='evening';
  function add(geometry, finish, name) {
    const mesh=new THREE.Mesh(geometry,finish);
    mesh.name=name;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  const deck = add(deckGeometry,gray,'Raised concrete stage deck');
  deck.userData.walkSolid = deck.userData.walkSurface = true;
  const under=ringAt(frame,stage.frame_inset_fraction,.121);
  const lining=[];
  quad(lining,under[1],under[0],under[2],under[3]);
  add(positionsGeometry(lining),black,'Dark roof liner above the exposed steel ceiling');

  const inset=stage.frame_inset_fraction, max=1-inset;
  // Sixteen round HSS posts are around the open deck perimeter.
  for (let u=0;u<5;u++) {
    for (let v=0;v<5;v++) {
      if (u && v && u<4 && v<4) continue;
      const [x,z]=frame.at(THREE.MathUtils.lerp(inset,max,u/4),THREE.MathUtils.lerp(inset,max,v/4));
      const top=frame.roofAt(x,z)-.57;
      add(new THREE.CylinderGeometry(stage.column_diameter_m/2,stage.column_diameter_m/2,top-frame.deck,14)
        .translate(x,(top+frame.deck)/2,z),steel,'Round HSS stage column').userData.walkBlocker=true;
    }
  }
  const beams=[];
  for (let i=0;i<=9;i++) {
    const t=THREE.MathUtils.lerp(inset,max,i/9);
    beams.push(...perforatedBeam(frame.at(t,inset),frame.at(t,max),frame,.38));
  }
  for (let i=0;i<=9;i++) {
    const t=THREE.MathUtils.lerp(inset,max,i/9);
    beams.push(...perforatedBeam(frame.at(inset,t),frame.at(max,t),frame,.37));
  }
  add(mergeBuildingSolids(beams),steel,'Crossed cellular steel beams with circular web openings');

  const lampMeshes=[];
  for (const u of [.24,.42,.59,.76]) {
    for (const v of [.25,.41,.59,.75]) {
      const [x,z]=frame.at(u,v);
      lampMeshes.push(new THREE.CylinderGeometry(.063,.087,.094,10).translate(x,frame.roofAt(x,z)-.53,z));
    }
  }
  add(mergeBuildingSolids(lampMeshes),fixture,'Recessed stage luminaires');

  // The open south flank reaches the deck by two shallow treads, visible in
  // the built-stage photos. Local axes also follow the surveyed slight skew.
  const [innerX,innerZ]=frame.at(.31,1-stage.deck_inset_fraction);
  const [outerX,outerZ]=frame.at(.31,.985);
  const distance=Math.hypot(outerX-innerX,outerZ-innerZ);
  const along=[(outerX-innerX)/distance,(outerZ-innerZ)/distance];
  const across=[along[1],-along[0]];
  const angle=Math.atan2(along[0],along[1]);
  const approach=[innerX+along[0]*1.22,innerZ+along[1]*1.22];
  const ground=terrain.heightAt(...approach)-base;
  const toe=Math.min(ground+.045,frame.deck-.19);
  function shapeAt(off,side,y) {
    return [innerX+along[0]*off+across[0]*side,y,innerZ+along[1]*off+across[1]*side];
  }
  const parts=[
    {from:.62,to:1.32,width:3.46,y:toe},
    {from:.34,to:.89,width:3.04,y:THREE.MathUtils.lerp(toe,frame.deck,1/3)},
    {from:-.04,to:.48,width:3.04,y:THREE.MathUtils.lerp(toe,frame.deck,2/3)},
  ];
  for (const {from,to,width,y} of parts) {
    const size=y-ground+.19;
    const step = add(new THREE.BoxGeometry(width,size,to-from).rotateY(angle)
      .translate(...shapeAt((from+to)/2,0,y-size/2)),gray,'Drollinger Stage · south concrete tread');
    step.userData.walkSolid = step.userData.walkSurface = true;
  }
  const litStrip=new THREE.MeshStandardMaterial({color:0xb8ae99,emissive:0xffdeb1,emissiveIntensity:0});
  litStrip.userData.nightGlow='evening';
  for (const {to,y} of parts.slice(1)) {
    add(new THREE.BoxGeometry(2.69,.024,.026).rotateY(angle)
      .translate(...shapeAt(to-.005,0,y-.027)),litStrip,'Drollinger Stage · integrated stair-edge light');
  }
  const roundRail=(a,b,diameter,name)=>{
    const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b);
    const axis=to.clone().sub(from);
    const mesh=new THREE.CylinderGeometry(diameter/2,diameter/2,axis.length(),10)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()))
      .translate(...from.lerp(to,.5).toArray());
    add(mesh,steel,name);
  };
  for (const side of [-1,1]) {
    const transverse=side*1.37;
    const low=shapeAt(1.05,transverse,toe+.87);
    const high=shapeAt(-.32,transverse,frame.deck+.87);
    roundRail(low,high,.048,'Drollinger Stage · south sloped handrail');
    roundRail(shapeAt(1.05,transverse,toe),low,.042,'Drollinger Stage · lower handrail post');
    roundRail(shapeAt(-.32,transverse,frame.deck),high,.042,'Drollinger Stage · upper handrail post');
  }
  const insetDeck=stage.deck_inset_fraction;
  for (let i=0;i<14;i++) {
    const [px,pz]=frame.at(insetDeck-.001,THREE.MathUtils.lerp(.17,.83,(i+.5)/14));
    add(new THREE.BoxGeometry(.022,.029,.45).translate(px,frame.deck-.062,pz),
      litStrip,'Drollinger Stage · west edge marker lights');
  }

  if (typeof document!=='undefined') {
    const [lx,lz]=frame.at(.062,.24);
    const letters=signLettering('DROLLINGER FAMILY STAGE',3.85,.16,{color:'#5a554e',luminous:true});
    const insetRoof=stage.frame_inset_fraction;
    const drop=.076+(stage.roof_depth_m-.076)*.062/insetRoof;
    letters.position.set(lx,frame.roofAt(lx,lz)-drop-.019,lz);
    const along=new THREE.Vector3(0,0,-1);
    const normal=new THREE.Vector3(-.32,-.947,0).normalize();
    const up=normal.clone().cross(along);
    letters.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along,up,normal));
    group.add(letters);
  }
  return group;
}
