import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { addTrees } from './landscape.js?v=street-survey-2';

// SV-07/SV-08 establish the three open and solid levels. Setbacks and heights are schematic.
export const TERRACE_REFERENCE_HEIGHT = 10.8;
const terrace = {
  eastWall: -92.926,
  deckHeight: 3.22,
  upperFloor: 6.58,
  outerEdge: -90.65,
  northEdge: -37.1,
  southEdge: -4.8,
  lowerReturn: -9.6,
  upperReturn: -17.7,
  innerWall: -103.0,
};
const box = new THREE.BoxGeometry(1, 1, 1);
const roundColumn = new THREE.CylinderGeometry(1, 1, 1, 16);
const materials = Object.fromEntries(Object.entries({
  glass: 0x526f7a,
  glassLight: 0x6d8891,
  slab: 0xc7c7bd,
  fascia: 0xdee1de,
  rail: 0x687575,
  shade: 0x384e60,
}).map(([name, color]) => [name, new THREE.MeshStandardMaterial({ color, roughness: 0.76 })]));

export function lifeSciencesGeometry(feature, extrudeFootprint, foundation = 0) {
  const footprint = feature.footprint_xz_m;
  const corner = footprint.findIndex(([x, z]) => Math.abs(x - terrace.eastWall) < 0.2 && z < -28 && z > -30);
  if (corner < 1 || feature.height_m <= terrace.upperFloor) return null;
  const [x, north] = footprint[corner];
  const upperFloor = terrace.upperFloor * feature.height_m / TERRACE_REFERENCE_HEIGHT;
  const levels = [
    { floor: -foundation, top: upperFloor, inset: terrace.innerWall, front: terrace.lowerReturn },
    { floor: upperFloor, top: feature.height_m, inset: terrace.innerWall, front: terrace.upperReturn },
  ];
  const parts = levels.map(({ floor, top, inset, front }) => {
    const outline = [
      ...footprint.slice(0, corner),
      [x, front], [inset, front], [inset, north],
      ...footprint.slice(corner + 1),
    ];
    return extrudeFootprint(outline, [], top - floor).translate(0, floor, 0);
  });

  // Keep one pickable solid and one shared exterior material under the original OSM ID.
  return mergeBuildingSolids(parts);
}

export function lifeSciencesTerrace(modelHeight, terrain, base) {
  const height = TERRACE_REFERENCE_HEIGHT;
  const group = new THREE.Group();
  group.name = 'Life Sciences north terrace · SV-07 / SV-08';
  group.userData.featureId = 'way/703233794';
  group.scale.y = modelHeight / TERRACE_REFERENCE_HEIGHT;

  function add(name, material, size, position, geometry = box) {
    const mesh = new THREE.Mesh(geometry, materials[material]);
    mesh.name = name;
    mesh.scale.set(...size);
    mesh.receiveShadow = true;
    mesh.castShadow = size[1] > 0.12 && !material.startsWith('glass');
    mesh.position.set(...position);
    group.add(mesh);
    return mesh;
  }

  const { outerEdge, innerWall, northEdge, southEdge, deckHeight, lowerReturn, upperReturn, upperFloor, eastWall } = terrace;
  const centerZ = (northEdge + southEdge) / 2;
  const length = southEdge - northEdge;
  const deckMiddle = (outerEdge + innerWall) / 2;
  add('Terrace deck', 'slab', [outerEdge - innerWall, 0.26, length], [deckMiddle, deckHeight - 0.13, centerZ]).userData.walkSurface = true;
  add('Sloped terrace fascia', 'fascia', [0.7, 0.34, length], [outerEdge - 0.18, deckHeight - 0.03, centerZ]).rotation.z = 0.32;
  add('North terrace return', 'fascia', [outerEdge - innerWall, 0.28, 0.34], [deckMiddle, deckHeight - 0.02, northEdge]);
  add('East terrace top rail', 'rail', [0.046, 0.052, length - 1], [outerEdge - 0.2, deckHeight + 0.92, centerZ]);
  add('North terrace top rail', 'rail', [9.4, 0.052, 0.045], [outerEdge - 4.85, deckHeight + 0.92, northEdge + 0.4]);
  for (let z = northEdge + 0.55; z < southEdge - 0.2; z += 2.4) {
    add('Terrace guard post', 'rail', [0.037, 0.91, 0.037], [outerEdge - 0.2, deckHeight + 0.455, z]);
  }
  for (const x of [-98.5, -94.6]) {
    add('North terrace guard post', 'rail', [0.037, 0.91, 0.037], [x, deckHeight + 0.455, northEdge + 0.4]);
  }
  const groundAt = (x,z) => terrain ? (terrain.heightAt(x,z) - base) / group.scale.y : 0;
  function column(name, x, z, bottom, top, radius) {
    add(name, 'slab', [radius, top-bottom, radius], [x, (top+bottom)/2, z], roundColumn).userData.walkBlocker = true;
  }
  for (const z of [-34.3, -26.75, -18.75]) {
    const x = -91.25;
    column('Terrace concrete pier', x, z, groundAt(x,z)-.08, deckHeight-.23, .24);
  }
  for (const z of [-15.6, -12.8]) {
    add('Upper soffit column', 'slab', [0.39, upperFloor - deckHeight, 0.39], [eastWall - 2.3, (upperFloor + deckHeight) / 2, z]);
  }

  for (let x = eastWall - 0.62, i = 0; x >= innerWall + 0.35; x -= 1.02, i++) {
    add('Upper north glazing', i % 3 === 0 ? 'glassLight' : 'glass', [0.95, 2.93, 0.082], [x, upperFloor + 1.82, upperReturn - 0.045]);
    add('Recessed middle-level glazing', 'glassLight', [0.95, 2.34, 0.08], [x, deckHeight + 1.43, lowerReturn - 0.046]);
    add('Glass return mullion', 'rail', [0.048, 2.97, 0.10], [x - 0.49, upperFloor + 1.82, upperReturn - 0.065]);
  }
  add('Upper cantilever fascia', 'slab', [eastWall - innerWall, 0.22, 0.16], [(eastWall + innerWall) / 2, upperFloor + 0.24, upperReturn - 0.035]);
  // The north bay has two exposed columns seated on the level-two terrace.
  const shadeY = height + .31;
  const beamY = shadeY - .15;
  const rails = [-95.52,-92.99,-90.82];
  const spanStart = -34.2;
  const spanEnd = 79.55;
  for (const x of rails) {
    add('Photovoltaic canopy longitudinal beam', 'slab', [.17,.22,spanEnd-spanStart],
      [x,beamY,(spanStart+spanEnd)/2]);
  }
  for (const x of [-95.52,-93.40,-91.73,-90.82]) {
    add('Photovoltaic panel purlin', 'rail', [.077,.205,spanEnd-spanStart],
      [x,shadeY+.061,(spanStart+spanEnd)/2]);
  }
  for (const z of [-33.0,-23.72,-14.44,-5.16,4.12,13.4,22.68,31.96,41.24,50.52,59.8,69.08,78.36]) {
    add('Photovoltaic canopy crossbeam', 'slab', [5.18,.20,.17], [-93.16,beamY-.02,z]);
  }
  for (const x of [-95.52,-91.04]) {
    column('Photovoltaic column on north terrace', x, -33, deckHeight-.02, beamY+.03, .135);
    add('Photovoltaic terrace column base', 'fascia', [.37,.12,.37], [x,deckHeight+.047,-33]);
  }
  for (const z of [-14.44,-5.16,13.4,31.96,50.52,69.08]) {
    add('Photovoltaic roof support on building', 'slab', [.21,beamY-height+.16,.21],
      [-94.95,(height+beamY)/2-.06,z]);
  }
  const panelRows = 49;
  const panelColumns = 3;
  const panels = new THREE.InstancedMesh(box, materials.shade, panelRows * panelColumns);
  panels.name = 'Photovoltaic canopy panels · schematic bays';
  panels.castShadow = true;
  const transform = new THREE.Object3D();
  const shade = new THREE.Color();
  for (let row = 0; row < panelRows; row++) {
    for (let column = 0; column < panelColumns; column++) {
      const id = row * panelColumns + column;
      transform.scale.set(1.58, 0.071, 2.17);
      transform.position.set(-95.09 + column * 1.69, shadeY + 0.17, -33.03 + row * 2.32);
      transform.updateMatrix();
      panels.setMatrixAt(id, transform.matrix);
      panels.setColorAt(id, shade.setHex((row + column) % 5 === 0 ? 0xd0dce3 : 0xaab3bd));
    }
  }
  panels.instanceMatrix.needsUpdate = true;
  group.add(panels);

  // Maps satellite and tilted 3D show the array turning west along the south edge.
  for (const z of [76.94,79.25]) {
    add('South photovoltaic support · L return', 'slab', [41.0,.21,.15], [-115.65,beamY,z]);
    add('South photovoltaic panel purlin', 'rail', [41.0,.21,.08], [-115.65,shadeY+.055,z]);
  }
  for (const x of [-131.7,-122.34,-112.98,-103.62,-94.26]) {
    add('South photovoltaic return crossbeam', 'slab', [.16,.18,3.02], [x,beamY,78.12]);
    add('South photovoltaic roof support', 'slab', [.20,beamY-height+.16,.20],
      [x,(height+beamY)/2-.06,77.25]);
  }
  // The opposite end of the PV return is carried all the way to the planted grade.
  for (const x of [-132.3,-126.1]) {
    const z = 81.95;
    column('South photovoltaic column to grade', x, z, groundAt(x,z)-.08, beamY+.02, .16);
    add('South photovoltaic ground-column head frame', 'slab', [.21,.22,4.9], [x,beamY-.02,79.66]);
  }
  add('South photovoltaic edge beam', 'slab', [10.8,.24,.19], [-128.8,beamY-.02,81.95]);
  const returnPanels = new THREE.InstancedMesh(box, materials.shade, 34);
  returnPanels.name = 'South photovoltaic canopy return · schematic bays';
  returnPanels.castShadow = true;
  for (let panel = 0; panel < returnPanels.count; panel++) {
    transform.scale.set(2.18, 0.071, 1.44);
    transform.position.set(-135.25 + Math.floor(panel / 2) * 2.34, shadeY + 0.17, 77.45 + (panel % 2) * 1.57);
    transform.updateMatrix();
    returnPanels.setMatrixAt(panel, transform.matrix);
  }
  returnPanels.instanceMatrix.needsUpdate = true;
  group.add(returnPanels);
  return group;
}

export function lifeSciencesGreenRoof(terrain, base, buildingHeight = localRoofDatum(terrain, base)) {
  const group = new THREE.Group();
  group.name = 'Life Sciences · green roof, teaching terraces and mechanical roof';
  const green = new THREE.Group();
  green.name = 'Life Sciences · planted roof beds';
  group.add(green);
  const local = (elevation) => elevation - terrain.referenceElevation - base;
  const bedMaterial = groundMaterial('grass', 0x677448);
  const planted = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.99 });
  const deck = new THREE.MeshStandardMaterial({ color: 0xc7c5b7, roughness: 0.95 });
  const paving = groundMaterial('concrete', 0xcac8bc);
  const hardwood = new THREE.MeshStandardMaterial({ color: 0x8e7e68, roughness: 0.93 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9d99, roughness: 0.62 });
  const roofCap = new THREE.MeshStandardMaterial({ color: 0xd4d5ce, roughness: 0.81 });
  const roofEdge = new THREE.MeshStandardMaterial({ color:0xe1e2dc, roughness:.63, metalness:.13, side:THREE.DoubleSide });
  function mesh(name, shape, material, position, scale, parent = group) {
    const m = new THREE.Mesh(shape, material);
    m.name = name;
    m.position.set(...position);
    m.scale.set(...scale);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  // Registered orthophoto gives the footprint. Filtered USGS B23 returns give the deck and ramp profile.
  // West deck edge fitted to the B23 roof band. Fascia extends a further 0.66 m.
  const profile = [
    [-40.3, -133.85, -114.40, 55.52], [-36.2, -133.56, -114.62, 55.88],
    [-31.0, -133.17, -114.70, 55.92], [-25.2, -132.74, -114.74, 55.91],
    [-20.0, -132.26, -116.10, 55.57], [-15.0, -131.92, -120.05, 54.95],
    [-10.0, -131.63, -121.10, 54.12], [-5.0, -131.22, -121.35, 53.12],
    [0.0, -130.89, -121.55, 52.37], [4.0, -130.91, -121.67, 51.54],
    [9.0, -131.29, -122.0, 50.64], [15.0, -131.92, -123.95, 49.73],
    [21.0, -132.62, -124.12, 48.67], [27.0, -133.56, -124.38, 47.87],
    [34.1, -134.76, -126.15, 46.70],
  ];
  const roofProfileAt = (z,column) => {
    const i = profile.findIndex(([end]) => end >= z);
    if (i <= 0) return profile.at(i === 0 ? 0 : -1)[column];
    const left = profile[i-1], right = profile[i];
    const slope = (a,b) => (b[column]-a[column])/(b[0]-a[0]);
    const tangent = (a,b) => a*b>0 ? 2*a*b/(a+b) : 0;
    const interval = right[0]-left[0], secant = slope(left,right);
    const first = i>1 ? tangent(slope(profile[i-2],left),secant) : secant;
    const last = i<profile.length-1 ? tangent(secant,slope(right,profile[i+1])) : secant;
    const t=(z-left[0])/interval, t2=t*t, t3=t2*t;
    return (2*t3-3*t2+1)*left[column]+(t3-2*t2+t)*interval*first
      +(-2*t3+3*t2)*right[column]+(t3-t2)*interval*last;
  };
  const topAt = (z) => local(roofProfileAt(z,3));
  const roofPath = [
    [-131.9,-38.4], [-131.1,-33.4], [-128.1,-28.1], [-126.0,-22.1],
    [-124.4,-16.0], [-123.7,-10.2], [-123.6,-4.8], [-123.8,3.4],
  ];
  const deckCenter = [-124.9, -28.2], deckRadius = [5.75, 5.72];
  const pathBranches = [
    roofPath, [deckCenter,[-120.7,-33.2],[-119.0,-39.4]], [deckCenter,[-119.7,-25.8],[-115.6,-24.4],[-113.92,-24.4]],
    [[-126.0,-22.1],[-122.8,-20.9],[-119.2,-20.4],[-115.18,-20]],
  ];
  const pathWidths = [1.79,1.32,1.28,1.40];
  const pathClearance = (x,z) => pathBranches.some((path,i) => path.slice(1).some(([bx,bz],j) => {
    const [ax,az] = path[j], dx=bx-ax, dz=bz-az;
    const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-ax-t*dx,z-az-t*dz) < pathWidths[i]*.61;
  })) || Math.hypot((x-deckCenter[0])/deckRadius[0],(z-deckCenter[1])/deckRadius[1]) < 1.03;
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'Life Sciences · sloped green roof structure and stair';
  group.add(terrainGroup);
  const grassPositions = [], canopyLip = [], shell = [], meshGuard = [], skinJoints = [];
  const soffit = new THREE.MeshStandardMaterial({ color: 0xc7c6bd, roughness: .94, side: THREE.DoubleSide });
  const quad = (a,b,c,d) => shell.push(...a,...b,...c,...c,...b,...d);
  const foliage = [];
  const gravelGap = 0.31;
  const stepsOnRoof = (z,east) => {
    const turn = THREE.MathUtils.smoothstep(z, 0, 7.4);
    return THREE.MathUtils.lerp(east+1.07, Math.min(east+1.07,-125.76), turn);
  };
  const [north] = profile[0], [south] = profile.at(-1);
  const eave = (z) => {
    const west=roofProfileAt(z,1), east=roofProfileAt(z,2), top=topAt(z);
    const end=stepsOnRoof(z,east)+1.09;
    const fall=THREE.MathUtils.lerp(.64,1.02,THREE.MathUtils.smoothstep(top-local(46.7),0,4.2));
    return {
      westTop:[west,top-.064,z], eastTop:[Math.max(east,end),top-.064,z],
      underWest:[west+.55,top-.42,z], underEast:[Math.max(east,end),top-.42,z],
      lip:[west-.66,top-fall,z],
      plantedWest:[west+gravelGap,top,z], plantedEast:[east-gravelGap,top,z],
    };
  };
  const panels=Math.ceil((south-north)/.82);
  for(let i=0;i<panels;i++) {
    const left=eave(THREE.MathUtils.lerp(north,south,i/panels)), right=eave(THREE.MathUtils.lerp(north,south,(i+1)/panels));
    quad(left.westTop,right.westTop,left.eastTop,right.eastTop);
    quad(left.underWest,left.underEast,right.underWest,right.underEast);
    quad(left.westTop,left.underWest,right.westTop,right.underWest);
    quad(left.eastTop,right.eastTop,left.underEast,right.underEast);
    if (i===0) quad(left.westTop,left.eastTop,left.underWest,left.underEast);
    if (i===panels-1) quad(right.westTop,right.underWest,right.eastTop,right.underEast);
    grassPositions.push(...left.plantedWest,...right.plantedWest,...left.plantedEast,
      ...left.plantedEast,...right.plantedWest,...right.plantedEast);
    // The standing-seam fascia folds back to meet the opaque soffit.
    canopyLip.push(...left.westTop,...right.westTop,...left.lip,...left.lip,...right.westTop,...right.lip,
      ...left.lip,...right.lip,...left.underWest,...left.underWest,...right.lip,...right.underWest);
    if(i>0) skinJoints.push(left.westTop[0]-.009,left.westTop[1],left.westTop[2],
      left.lip[0]-.009,left.lip[1],left.lip[2]);
    const a=left.plantedWest, b=right.plantedWest;
    connect('West planted edge coping',deck,a,b,.115);
    for (const [lift,diameter] of [[1.03,.038],[.13,.028]]) {
      connect('West mesh guardrail rail',steel,[a[0],a[1]+lift,a[2]],[b[0],b[1]+lift,b[2]],diameter);
    }
  }
  for (const [i, [z1, west1, east1, top1]] of profile.slice(0, -1).entries()) {
    const [z2, west2, east2, top2] = profile[i + 1];
    const y1 = local(top1), y2 = local(top2);
    const a = [west1 + gravelGap, y1, z1], c = [west2 + gravelGap, y2, z2];
    const b = [east1 - gravelGap, y1, z1], d = [east2 - gravelGap, y2, z2];
    for (let row = z1 + .32; row < z2 - .16; row += .51) {
      const t = (row - z1) / (z2 - z1);
      const west = THREE.MathUtils.lerp(west1, west2, t), east = THREE.MathUtils.lerp(east1, east2, t);
      for (let x = west + .62; x < east - .51; x += .53) {
        const px=x+.19*Math.sin(row*7+x*10), pz=row+.17*Math.cos(x*4);
        if (!pathClearance(px,pz)) foliage.push([px,topAt(pz),pz]);
      }
    }
    connect('Concrete stair edge',deck,b,d,.15);
    const wirePoint=(t,h)=>{
      const z=THREE.MathUtils.lerp(a[2],c[2],t);
      return [roofProfileAt(z,1)+gravelGap,topAt(z)+h,z];
    };
    const cover=z2-z1;
    for(let dz=.15;dz<cover-.14;dz+=.145){
      for(const direction of [-1,1]){
        const t1=dz/cover, t2=THREE.MathUtils.clamp((dz+direction*.83)/cover,0,1);
        const height=.15+Math.abs(t2-t1)*cover;
        meshGuard.push(...wirePoint(t1,.15),...wirePoint(t2,height));
      }
    }
    for (let z=z1; z<z2-.08; z+=2.05) {
      const x=roofProfileAt(z,1)+gravelGap;
      const y=topAt(z);
      mesh('West roof edge guard post',box,steel,[x,y+.52,z],[.043,1.04,.043],terrainGroup);
    }
    const stairX = (t) => stepsOnRoof(THREE.MathUtils.lerp(z1,z2,t), THREE.MathUtils.lerp(east1,east2,t));
    const steps = Math.max(1,Math.round((y1-y2)/.148));
    const stepDepth = (z2-z1)/steps;
    for (let j=0; j<steps; j++) {
      const y=THREE.MathUtils.lerp(y1,y2,j/steps);
      mesh(steps===1 ? 'Roof stair landing' : 'Exterior concrete stair tread',box,deck,
        [stairX((j+.5)/steps),y-.118,z1+(j+.5)*stepDepth],[2.12,.24,stepDepth+.032],terrainGroup).userData.walkSurface = true;
    }
    for (const offset of [-.88,.88]) {
      const bays=Math.max(1,Math.round((z2-z1)/1.21));
      for(let j=0;j<bays;j++){
        const t=j/bays, end=(j+1)/bays, mid=(t+end)/2;
        const anchor=[stairX(t)+offset,THREE.MathUtils.lerp(y1,y2,t),THREE.MathUtils.lerp(z1,z2,t)];
        const peak=[stairX(mid)+offset,THREE.MathUtils.lerp(y1,y2,mid)+1.05,THREE.MathUtils.lerp(z1,z2,mid)];
        const post=[anchor[0],anchor[1]+.84,anchor[2]];
        const next=[stairX(end)+offset,THREE.MathUtils.lerp(y1,y2,end)+.84,THREE.MathUtils.lerp(z1,z2,end)];
        mesh('Roof stair stainless steel post',box,steel,[anchor[0],anchor[1]+.44,anchor[2]],[.035,.89,.035],terrainGroup);
        connect('Zigzag stainless steel stair rail',steel,post,peak,.034);
        connect('Zigzag stainless steel stair rail',steel,peak,next,.034);
      }
    }
  }
  const structuralGeometry = new THREE.BufferGeometry();
  structuralGeometry.setAttribute('position', new THREE.Float32BufferAttribute(shell,3));
  structuralGeometry.computeVertexNormals();
  mesh('Life Sciences · continuous opaque roof slab and stair soffit',
    structuralGeometry,soffit,[0,0,0],[1,1,1],terrainGroup).userData.walkSolid = true;
  surface('Life Sciences · folded zinc west fascia', canopyLip, roofEdge, terrainGroup);
  const seams=new THREE.BufferGeometry();
  seams.setAttribute('position',new THREE.Float32BufferAttribute(skinJoints,3));
  const joints=new THREE.LineSegments(seams,new THREE.LineBasicMaterial({color:0x9faaa9,transparent:true,opacity:.56}));
  joints.name='Folded west zinc fascia · standing seams';
  terrainGroup.add(joints);
  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute('position',new THREE.Float32BufferAttribute(meshGuard,3));
  const fencing = new THREE.LineSegments(wireGeometry,new THREE.LineBasicMaterial({color:0x818b85,transparent:true,opacity:.31}));
  fencing.name = 'West guardrail diagonal wire infill';
  terrainGroup.add(fencing);
  surface('California meadow substrate', grassPositions, bedMaterial, green);
  const pavingVertices = (points,offset) => points.map(([x,z]) => [x,topAt(z)+.026+offset,z]);
  for (const [i, points] of pathBranches.entries()) {
    const ribbon=points.map(([x,z],j) => {
      const a=points[Math.max(0,j-1)], b=points[Math.min(points.length-1,j+1)];
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const dx=(b[1]-a[1])*pathWidths[i]/(2*length), dz=(a[0]-b[0])*pathWidths[i]/(2*length);
      return pavingVertices([[x+dx,z+dz],[x-dx,z-dz]],i*.005);
    });
    const vertices=[];
    for(let j=1;j<ribbon.length;j++){
      const [a,b]=ribbon[j-1], [c,d]=ribbon[j];
      vertices.push(...a,...c,...b,...b,...c,...d);
    }
    surface(i===0?'Curved pale roof walk':'Short lookout connector',vertices,paving,terrainGroup).userData.walkSurface = true;
  }
  const roundDeck = new THREE.CylinderGeometry(1,1,1,48);
  const deckY=local(55.94);
  mesh('Circular lookout drainage and fascia band',roundDeck,roofCap,
    [deckCenter[0],deckY-.083,deckCenter[1]],[deckRadius[0]+.114,.125,deckRadius[1]+.114],terrainGroup);
  mesh('Level circular third-floor lookout',roundDeck,hardwood,
    [deckCenter[0],deckY-.006,deckCenter[1]],[deckRadius[0],.14,deckRadius[1]],terrainGroup).userData.walkSurface = true;
  const stairFoot = stepsOnRoof(34.1,-126.15);
  const upperLanding = topAt(34.1);
  const apronEnd = 38.9;
  const apronY = terrain.heightAt(stairFoot,apronEnd)-base+.10;
  surface('Roof stair south approach · connected paving', [
    stairFoot-1.14,upperLanding,34.02, stairFoot-1.14,apronY,apronEnd, stairFoot+1.14,upperLanding,34.02,
    stairFoot+1.14,upperLanding,34.02, stairFoot-1.14,apronY,apronEnd, stairFoot+1.14,apronY,apronEnd,
  ],paving,terrainGroup).userData.walkSurface = true;
  for (const [x,z,length] of [[-132.04,31.45,3.58],[-131.47,28.68,4.23],[-130.38,26.40,3.78]]) {
    const y=topAt(z)-.18;
    mesh('West green-roof base · broad concrete seating riser',box,deck,[x,y-.10,z],[length,.35,.55],terrainGroup);
  }
  for (const [x,z] of [[-128.48,-26.98],[-122.41,-31.85],[-121.7,-26.7],[-126.3,-32.4]]) {
    mesh('Lookout outdoor table',roundDeck,deck,[x,deckY+.76,z],[.34,.06,.34],terrainGroup);
    mesh('Lookout table pedestal',roundDeck,steel,[x,deckY+.40,z],[.039,.72,.039],terrainGroup);
    for (const angle of [.24,2.35,4.54]) {
      const cx=x+.68*Math.cos(angle), cz=z+.68*Math.sin(angle);
      mesh('Lookout metal chair seat',box,steel,[cx,deckY+.43,cz],[.35,.046,.35],terrainGroup);
      for(const dx of [-.132,.132]) for(const dz of [-.132,.132]){
        mesh('Lookout chair leg',box,steel,[cx+dx,deckY+.23,cz+dz],[.024,.42,.024],terrainGroup);
      }
      const back=mesh('Lookout chair back',box,steel,[cx+.15*Math.cos(angle),deckY+.61,cz+.15*Math.sin(angle)],[.04,.31,.33],terrainGroup);
      back.rotation.y=-angle;
    }
  }

  function surface(name,vertices,material,parent) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    if (material.map) setGroundUV(geometry);
    return mesh(name,geometry,material,[0,0,0],[1,1,1],parent);
  }

  function connect(name,material,start,end,size) {
    const a=new THREE.Vector3(...start), b=new THREE.Vector3(...end);
    const delta=b.clone().sub(a);
    const part=mesh(name,box,material,a.lerp(b,.5).toArray(),[size,size,delta.length()],terrainGroup);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());
  }

  const sample = new THREE.Object3D(), color = new THREE.Color();
  const low = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),planted,foliage.length);
  low.name='Low California meadow groundcover';
  const bunches=[], flowers=[];
  const meadowHues=[0x667e42,0x7a884a,0x576b38,0x718047,0x8a8855,0x66906b];
  foliage.forEach(([x,y,z],i)=>{
    const f=(Math.sin(i*4.382)+1)/2;
    sample.position.set(x,y+.026+f*.052,z);
    sample.rotation.y=i*2.393;
    sample.scale.set(.21+f*.11,.064+f*.062,.23+(1-f)*.12);
    sample.updateMatrix();
    low.setMatrixAt(i,sample.matrix);
    low.setColorAt(i,color.setHex(meadowHues[(i+Math.floor(i/17))%meadowHues.length]));
    const drift=Math.sin(x*.6+z*.31)*Math.cos(z*.27);
    if (f>.83 && drift>.13) bunches.push([x,y,z,f,drift]);
    if (f<.21 && drift>.24) flowers.push([x,y,z,f,drift]);
  });
  green.add(low);
  const blades=[];
  for(let i=0;i<19;i++){
    const a=i*2.39996, radius=.36+.61*(i%7)/6, height=.52+.47*(i%5)/4;
    const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
    const tx=Math.sin(a)*.042,tz=-Math.cos(a)*.042;
    blades.push(0,0,0,x*.41+tx,height*.7,z*.41+tz,x*.41-tx,height*.7,z*.41-tz,
      x*.41-tx,height*.7,z*.41-tz,x*.41+tx,height*.7,z*.41+tz,x,height,z);
  }
  const bladesGeometry=new THREE.BufferGeometry();
  bladesGeometry.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
  bladesGeometry.computeVertexNormals();
  const tuftMaterial=new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:.99});
  const grass=new THREE.InstancedMesh(bladesGeometry,tuftMaterial,bunches.length);
  grass.name='Muhlenbergia bunchgrass drifts';
  bunches.forEach(([x,y,z,f,drift],i)=>{
    sample.position.set(x,y+.044,z);
    sample.rotation.y=i*2.39996;
    sample.scale.set(.39+drift*.19,.46+(f-.83)*2.1,.39+drift*.17);
    sample.updateMatrix();
    grass.setMatrixAt(i,sample.matrix);
    grass.setColorAt(i,color.setHex(i%5===0?0xa3986b:0x859166));
  });
  green.add(grass);
  const blooms=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),planted,flowers.length*3);
  blooms.name='Seasonal cream and golden wildflower patches';
  flowers.forEach(([x,y,z,f,drift],i)=>{
    for(let j=0;j<3;j++){
      sample.position.set(x+.13*Math.sin(j*2),y+.115+f*.35+j*.027,z+.13*Math.cos(j*2));
      sample.scale.set(.044,.030,.044);
      sample.updateMatrix();
      const idx=i*3+j;
      blooms.setMatrixAt(idx,sample.matrix);
      blooms.setColorAt(idx,color.setHex(drift>.59?0xd9a346:0xd7d6bb));
    }
  });
  green.add(blooms);
  // Two small trees sit on the lower end of the planted slope in the architect’s site plan.
  const foliageMaterial=new THREE.MeshStandardMaterial({color:0x607c49,roughness:.93});
  const slopeTrees=[[-127.2,26.55,3.12,1.27],[-131.18,31.02,3.78,1.53]];
  addTrees(green,slopeTrees.map(([x,z,height,radius])=>({
    xz_m:[x,z],ground_m:topAt(z),height_m:height,radius_m:radius,form:'broadleaf',
  })),foliageMaterial);

  // The second-floor working beds sit in the recessed rectangle immediately east of the roof stair.
  const teachingY=local(51.40);
  mesh('Second-floor teaching terrace paving',box,deck,[-116.22,teachingY-.12,-3.53],[6.22,.24,17.49]).userData.walkSurface = true;
  mesh('Roof stair to teaching terrace threshold',box,deck,[-120.74,teachingY-.10,4.30],[3.02,.24,2.21]).userData.walkSurface = true;
  const teachingSoil=new THREE.MeshStandardMaterial({color:0x646e48,roughness:.97});
  for (const [x,z,length] of [[-117.35,-3.05,10.85],[-115.54,-2.25,8.16],[-114.2,-4.16,6.7]]) {
    mesh('Teaching terrace linear raised planter',box,roofCap,[x,teachingY+.16,z],[.78,.32,length]);
    mesh('Second-floor research planting strip',box,teachingSoil,[x,teachingY+.33,z],[.69,.075,length-.12],green);
  }
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  // The northern roof plan shows a cantilever cutout at this bay, not a stack over the open terrace.
  for (const [x, z, radius, elevation] of [[-99.3, -15, 0.55, 64.45],
    [-99.1, -6.1, 0.74, 64.52], [-99.4, 41.2, 0.8, 64.22], [-98.7, 48.2, 1.05, 64.89],
    [-98.8, 52.5, 0.86, 65.18], [-99.0, 56.5, 0.74, 64.75], [-98.6, 64.5, 0.69, 63.76]]) {
    const lower = buildingHeight-.03, h = Math.max(.3,local(elevation) - lower);
    mesh('LSB rooftop exhaust stack', cylinder, steel, [x, lower + h / 2, z], [radius, h, radius]);
    mesh('LSB exhaust stack cap', cylinder, roofCap, [x, lower + h, z], [radius + 0.1, 0.12, radius + 0.1]);
  }
  for (const [x, z, w, d, elevation] of [[-99.4, 3.2, 3.5, 6.3, 63.19], [-99.5, 22.2, 3.6, 7.3, 64.21],
    [-115.1, 73.8, 17.6, 5.46, 63.64]]) {
    const lower = buildingHeight-.03, h = Math.max(.3,local(elevation) - lower);
    mesh('LSB rooftop mechanical enclosure', box, steel, [x, lower + h / 2, z], [w, h, d]);
    mesh('LSB rooftop mechanical cap', box, roofCap, [x, lower + h + 0.049, z], [w + 0.27, 0.10, d + 0.28]);
  }
  return { group, green, top: local(65.24) };
}

function localRoofDatum(terrain, base) {
  return 60.83-terrain.referenceElevation-base;
}
