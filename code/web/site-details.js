import { buildingShift } from './building-geometry.js';
import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapeDetail, drapedStrip } from './campus-terrain.js?v=b7a';

// Simple modeling materials. The imagery is used to recognize features, not as a texture or a survey.
const materials = Object.fromEntries(Object.entries({
  asphalt: 0x777c7c,
  concrete: 0xb4b1a8,
  glazing: 0x758a99,
  door: 0x455463,
  metalDoor: 0xbabbaf,
  openingPanel: 0x4b4944,
  metal: 0xe2e1d9,
  vent: 0x656961,
  sash: 0xaeb6b6,
  pole: 0xb5ad8f,
  trim: 0xd6d4cb,
  wallJoint: 0xc9cbc0,
  rail: 0x3b4445,
  buffer: 0xd8c57f,
  stripe: 0xefede1,
  curb: 0xd0cbbd,
  planting: 0xb5c29d,
  sign: 0xf5f3ec,
}).map(([key, color]) => [key, new THREE.MeshStandardMaterial({ color, roughness: 0.93 })]));

materials.glazing.emissive.setHex(0xc89f68);
materials.glazing.userData.nightGlow = 'evening';

const unitBox = new THREE.BoxGeometry(1, 1, 1);

function box(group, material, [width, height, depth], [x, y, z]) {
  const mesh = new THREE.Mesh(unitBox, materials[material]);
  mesh.scale.set(width, height, depth);
  mesh.receiveShadow = true;
  mesh.castShadow = height > 0.3 && material !== 'glazing';
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

export function addDoolanStairApproaches(data, access) {
  if (!access || data.highways.some(({id})=>id==='lmu/path/doolan-north-stair')) return;
  for (const [side,layout] of Object.entries(access.stairs)) {
    const link=layout.walk;
    if (!link) continue;
    const adjacent=data.highways.find(({pedestrian_candidate,osm_node_ids})=>pedestrian_candidate&&osm_node_ids.includes(link.anchor));
    const start=adjacent?.centerline_xz_m[adjacent.osm_node_ids.indexOf(link.anchor)];
    if (!start) continue;
    data.highways.push({id:`lmu/path/doolan-${side}-stair`,highway:'footway',pedestrian_candidate:true,
      vehicle_candidate:false,centerline_xz_m:[start,...link.points_xz_m],osm_node_ids:[link.anchor,...link.nodes],
      width:'1.33',surface:'concrete',authored_pavement:true,reference_alignment:access.source_ids});
    data.route_endpoints.walk.push(link.endpoint);
  }
}

function addDoolanStair(parent, name, spec, floorAt, upperY, landingY) {
  const group = new THREE.Group();
  group.name = `Doolan Hall · ${name} second-floor stair`;
  parent.add(group);
  const { foot_x_m: foot, head_x_m: head, center_z_m: z, width_m: width,
    tread_count: steps, lower_landing_m: lowRun, upper_landing_m: highRun, outer_side: side } = spec;
  const baseY = landingY ?? floorAt(foot, z) + spec.lower_landing_lift_m;
  const bottom = Math.min(baseY, floorAt(head, z), floorAt(foot + lowRun, z)) - .29;
  const tread = (foot - head) / steps;
  const rise = upperY - baseY;
  const placed = (label, finish, dimensions, xyz) => {
    const part = box(group, finish, dimensions, xyz);
    part.name = `Doolan ${name} stair · ${label}`;
    return part;
  };
  function slab(label, a, b, top) {
    placed(label, 'concrete', [Math.abs(a-b) + .012, top-bottom, width],
      [(a+b)/2, (top+bottom)/2, z]).userData.walkSurface = true;
  }
  slab('lower landing', foot, foot + lowRun, baseY);
  if (spec.lower_apron_m) {
    const start = foot+lowRun;
    const exteriorGround = floorAt(start+spec.lower_apron_m,z)+.19;
    const cut = spec.lower_apron_m/2;
    for(let i=0;i<2;i++) {
      const treadY = THREE.MathUtils.lerp(baseY,exteriorGround,(i+1)/3);
      slab('ground approach step',start+i*cut,start+(i+1)*cut,treadY);
      placed('approach tread nosing','trim',[.047,.026,width],[start+(i+1)*cut-.022,treadY-.019,z]);
    }
  }
  for (let i = 0; i < steps; i++) {
    const start = foot-i*tread;
    const y = baseY + rise * (i + 1) / steps;
    slab('concrete tread and riser', start, start - tread, y);
    placed('tread nosing', 'trim', [.052, .029, width], [start-.018, y-.016, z]);
  }
  slab('upper landing', head, head - highRun, upperY);
  const jambX = head-highRun/2, doorZ = z-side*(width/2+.17);
  placed('upper landing door frame','trim',[1.09,2.31,.095],[jambX,upperY+1.145,doorZ]);
  placed('upper landing door leaf','door',[.91,2.16,.100],[jambX,upperY+1.08,doorZ+side*.025]);
  placed('upper landing door lite','glazing',[.36,.85,.034],[jambX,upperY+1.57,doorZ+side*.083]);
  placed('upper landing door pull','sash',[.046,.25,.06],[jambX+.32,upperY+1.04,doorZ+side*.09]);
  const railingZ = z + side * (width / 2 - .06);
  if (spec.outer_parapet) {
    const shape = new THREE.Shape().moveTo(foot, bottom).lineTo(head - highRun, bottom)
      .lineTo(head - highRun, upperY + .45).lineTo(head, upperY + .45).lineTo(foot, baseY + .45).closePath();
    const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .14, bevelEnabled: false }), materials.concrete);
    wall.name = 'Doolan south stair outer parapet';
    wall.position.z = railingZ - .07;
    wall.castShadow = wall.receiveShadow = true;
    wall.userData.walkBlocker = true;
    group.add(wall);
  }
  for (const rz of [railingZ, z - side * (width/2 - .06)]) {
    const height = spec.outer_parapet && rz === railingZ ? .77 : .92;
    const beam = (label, x, a, nx, b) => {
      const segment = placed(label, 'rail', [Math.hypot(nx-x,b-a), .046, .046],
        [(x+nx)/2, (a+b)/2, rz]);
      segment.rotation.z = Math.atan2(b-a,nx-x);
    };
    beam('sloped handrail', foot, baseY + height, head, upperY + height);
    beam('landing guardrail', head, upperY + height, head - highRun + .08, upperY + height);
    if (!spec.outer_parapet || rz !== railingZ) beam('intermediate rail', foot, baseY + .44, head, upperY + .44);
    for (const k of [0, .25, .5, .75, 1]) {
      const y = baseY + rise * k;
      const start = spec.outer_parapet && rz === railingZ ? .38 : 0;
      placed('guardrail post', 'rail', [.045, height - start, .045],
        [foot + (head - foot) * k, y + (height + start)/2, rz]);
    }
    placed('upper landing guard post', 'rail', [.05, height, .05], [head - highRun + .11, upperY + height/2, rz]);
  }
  return group;
}

export function doolanEastPlatformProfile(terrain, layout) {
  const [west, north, east, south] = layout.bounds_xz_m;
  const top = layout.elevation_m - terrain.referenceElevation;
  const apronWidth = 1.62;
  const apronX = layout.apron_open_east_m - apronWidth / 2;
  const apronEnd = south + 1.65;
  return {
    apronWidth, apronX, apronEnd,
    heightAt(x, z) {
      if (z >= north && z <= south && x >= west && x <= east) return top;
      const ground = terrain.heightAt(x, z);
      if (z < south || z > apronEnd || Math.abs(x - apronX) > apronWidth / 2 + .001) return ground;
      return THREE.MathUtils.lerp(top, ground + .162, (z - south) / (apronEnd - south));
    },
  };
}

function addDoolanEastPlatform(group, terrain, base, layout) {
  const [west,north,east,south]=layout.bounds_xz_m;
  const top=layout.elevation_m-terrain.referenceElevation-base;
  const bottom=layout.retaining_to_m-terrain.referenceElevation-base;
  const centerX=(west+east)/2, centerZ=(north+south)/2;
  const deck=box(group,'concrete',[east-west,.16,south-north],[centerX,top-.08,centerZ]);
  deck.name='Doolan east platform · continuous concrete landing';
  deck.material=groundMaterial('concrete', 0xc9c2b5);
  deck.userData.walkSurface=true;
  // The opening at the south end joins the raised platform to the aisle.
  const { apronWidth, apronX, apronEnd, heightAt } = doolanEastPlatformProfile(terrain, layout);
  const apronPositions = [];
  drapedStrip(apronPositions, [apronX, south - .015], [apronX, apronEnd], apronWidth, {
    heightAt: (x, z) => heightAt(x, z) - base,
  }, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(apronPositions, 3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const apron = new THREE.Mesh(geometry, deck.material);
  apron.name = 'Doolan east platform · graded south apron';
  apron.userData.walkSurface = true;
  apron.receiveShadow = true;
  group.add(apron);
  for(const [x,z,w,d] of [[east-.12,centerZ,.24,south-north],
    [(layout.apron_open_east_m+east)/2,south-.12,east-layout.apron_open_east_m,.24]]){
    const retaining=box(group,'concrete',[w,top-bottom,d],[x,(top+bottom)/2,z]);
    retaining.name='Doolan east platform · parking-side retaining face';
    retaining.userData.walkBlocker=true;
  }
  const [guardStart,guardEnd]=layout.guard_run_z_m;
  for(const y of [.43,.92]){
    box(group,'rail',[.044,.044,guardEnd-guardStart],[east-.12,top+y,(guardStart+guardEnd)/2]);
    box(group,'rail',[east-layout.apron_open_east_m,.044,.044],
      [(east+layout.apron_open_east_m)/2,top+y,south-.12]);
  }
  const sections=Math.ceil((guardEnd-guardStart)/2.6);
  for(let i=0;i<=sections;i++){
    const z=THREE.MathUtils.lerp(guardStart,guardEnd,i/sections);
    box(group,'rail',[.042,.92,.042],[east-.12,top+.46,z]);
  }
  box(group,'rail',[.042,.92,.042],[layout.apron_open_east_m+.03,top+.46,south-.12]);
  const drainGeometry=new THREE.CircleGeometry(.067,12);
  for(const x of [east-.37,east-.61]){
    const drain = new THREE.Mesh(drainGeometry,materials.door);
    drain.name='Doolan east platform · round drain outlet';
    drain.position.set(x,bottom+.135,south+.009);
    group.add(drain);
  }
  return top;
}

function addDoolanAisleMarking(group,terrain,layout) {
  const [[x,z],[endX,endZ]]=layout.centerline_xz_m;
  const length=Math.hypot(endX-x,endZ-z);
  const dx=(endX-x)/length,dz=(endZ-z)/length;
  const point=(t,n)=>[x+dx*t-dz*n,z+dz*t+dx*n];
  const positions=[], edge=layout.width_m/2;
  for(const side of [-edge,edge]){
    drapedStrip(positions,point(0,side),point(length,side),.092,terrain,.229);
  }
  for(let t=.22;t+.95<length;t+=1.98){
    drapedStrip(positions,point(t,-edge),point(t+.95,edge),.089,terrain,.233);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const marking=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x3b66a5,roughness:.95,side:THREE.DoubleSide}));
  marking.name='Doolan south · blue pedestrian access aisle';
  marking.receiveShadow=true;
  group.add(marking);
}

export function buildSiteDetails(buildings, terrain, doolanAccess) {
  const group = new THREE.Group();
  group.name = 'Doolan Hall exterior stairs and aisle details';

  const doolan = new THREE.Group();
  doolan.name = 'Doolan Hall · aisle elevation and exterior stairs';
  doolan.userData.featureId = 'way/420829697';
  const eastPlatform = terrain && doolanAccess?.east_platform;
  // Windows and doors stand on the walls, which were moved to their measured place
  const walls = new THREE.Group();
  const [wallX, wallZ] = buildingShift(buildings?.get(doolan.userData.featureId)?.feature);
  walls.position.set(wallX, 0, wallZ);
  doolan.add(walls);
  const base = buildings?.get(doolan.userData.featureId)?.mesh.position.y ?? 0;
  const deckTop = eastPlatform ? addDoolanEastPlatform(doolan,terrain,base,eastPlatform) : .48;
  if (!eastPlatform) {
    box(doolan, 'concrete', [1.22, 0.48, 18.3], [8.49, 0.24, 33.13]).userData.walkSurface = true;
    for (const z of [24.45, 28.65, 32.85, 37.05, 41.65, 43.22]) {
      box(doolan, 'rail', [.058, 1.02, .058], [9.04, .99, z]);
    }
    for (const y of [.96, 1.48]) {
      box(doolan, 'rail', [.055, .052, 17.2], [9.04, y, 33.05]);
    }
    box(doolan, 'rail', [.054, .05, 1.62], [9.04, 1.45, 42.46]);
    box(doolan, 'rail', [.92, .051, .052], [8.58, 1.45, 43.22]);
  }
  if (!doolanAccess || !terrain) {
    addDoolanStair(doolan, 'south', {
      foot_x_m: 7.91, head_x_m: 2.17, center_z_m: 43.17, width_m: 1.42, tread_count: 18,
      lower_landing_m: 1.08, upper_landing_m: 1.55, lower_landing_lift_m: .48, outer_side: 1, outer_parapet: true,
    }, () => 0, 3.43);
  }
  if (doolanAccess && terrain) {
    const floor = (x, z) => terrain.heightAt(x, z) - base;
    const level = doolanAccess.upper_landing_elevation_m - terrain.referenceElevation - base;
    for (const [name, stair] of Object.entries(doolanAccess.stairs)) {
      addDoolanStair(doolan, name, stair, floor, level,name === 'south' && eastPlatform ? deckTop : undefined);
    }
    // The north landing rises beside the front planting strip, outside the parking aisle.
    const north = doolanAccess.stairs.north;
    const approach = box(doolan, 'concrete', [3.07, .10, 1.85],
      [north.foot_x_m + 2.19, floor(north.foot_x_m + 2.19, north.center_z_m), north.center_z_m]);
    approach.name = 'Doolan north stair · sidewalk apron';
    approach.userData.walkSurface = true;
    approach.position.y = -base + .04;
    drapeDetail(approach, terrain, .025);
    for (const [z, facing, left, right, width] of [[.354,-1,-6.8,8.06,1.24],[42.35,1,-.37,7.9,1.47]]) {
      for (let x = left + 1.48; x < right - .52; x += 3.06) {
        if (z < 1 && x > 0 && x < 4.35) continue;
        if (z > 40 && x > 5.20) continue;
        const y = floor(x,z) + 1.58;
        box(walls, 'trim', [width+.14,.94,.12],[x,y,z+facing*.05]);
        box(walls, 'glazing', [width,.77,.052],[x,y,z+facing*.129]);
        box(walls, 'rail', [.04,.77,.042],[x,y,z+facing*.16]);
      }
    }
  }

  box(walls, 'trim', [2.08, 0.81, 0.10], [6.38, 2.18, 42.35]);
  box(walls, 'glazing', [1.94, 0.66, 0.04], [6.38, 2.18, 42.41]);
  for (const x of [5.93, 6.38, 6.83]) {
    box(walls, 'sash', [0.034, 0.66, 0.033], [x, 2.18, 42.44]);
  }
  // DH-E1: one upper window band on this stretch, with an adjacent pair near the middle.
  // All frame sizes and positions are schematic. The archived building height supplies the massing.
  const windowY = 4.46;
  for (const [z, width] of [[26.55, 1.95], [32.55, 1.74], [34.43, 1.74], [39.55, 1.60]]) {
    box(walls, 'trim', [0.105, 1.07, width], [7.98, windowY, z]);
    box(walls, 'glazing', [0.052, 0.94, width - 0.12], [8.047, windowY, z]);
    for (const offset of [-0.24, 0, 0.24]) {
      box(walls, 'sash', [0.034, 0.94, 0.026], [8.082, windowY, z + width * offset]);
    }
    box(walls, 'sash', [0.034, 0.027, width - 0.12], [8.082, windowY - 0.08, z]);
  }
  for (const [z, width] of [[24.94,1.02],[27.7, 0.96], [34.1, 1.72], [39.25, 1.65]]) {
    box(walls, 'trim', [.15,2.28,width+.18],[8.02,deckTop+1.14,z]).name='Doolan east approach · shallow door reveal';
    box(walls, 'door', [0.1, 2.13, width], [8.105, deckTop+1.065, z]).name='Doolan east approach · entry leaf';
    box(walls, 'door', [0.096, 0.29, width], [7.986, deckTop+2.31, z]);
    box(walls, 'glazing', [0.038, 0.18, width - 0.13], [8.05, deckTop+2.31, z]);
    const panes = width > 1.3 ? [-width / 4, width / 4] : [0];
    for (const pane of panes) {
      box(walls, 'glazing', [0.035, 0.68, panes.length > 1 ? width * 0.30 : width * 0.54], [8.164, deckTop+1.38, z + pane]);
    }
    box(walls,'sash',[.052,.25,.033],[8.188,deckTop+1.06,z+width*.27]).name='Doolan east approach · pull handle';
    box(walls,'concrete',[.42,.075,width+.19],[8.21,deckTop+.01,z]).userData.walkSurface = true;
  }
  doolan.position.y = buildings?.get(doolan.userData.featureId)?.mesh.position.y ?? 0;
  group.add(doolan);

  const lot = new THREE.Group();
  lot.name = 'Parking aisle and E marker · provisional';
  lot.userData.featureId = 'way/173488484';
  const aisle = box(lot, 'asphalt', [16, 0.018, 67], [18.03, 0.009, 35.25]);
  aisle.material = aisle.material.clone();
  aisle.material.color.setHex(0x78756b);
  if (!eastPlatform) box(lot, 'concrete', [1.32, 0.024, 20.44], [9.67, 0.012, 36.63]);
  box(lot, 'concrete', [19.5, 0.026, 1.1], [-0.4, 0.013, 46.38]);
  // Rows of Lot E are listed in data/registry/road_markings.json. The aisle takes the color of the asphalt around it.
  // EH-W1: the E tag is high on a pale pole, left of the low canopy in the reference view.
  const poleZ = 41.45;
  const tagY = 3.32;
  box(lot, 'pole', [0.105, 5.5, 0.105], [24.9, 2.75, poleZ]);
  box(lot, 'sign', [0.04, 0.45, 0.42], [24.82, tagY, poleZ]);
  box(lot, 'rail', [0.024, 0.25, 0.029], [24.785, tagY, poleZ - 0.05]);
  for (const y of [tagY - 0.105, tagY, tagY + 0.105]) {
    box(lot, 'rail', [0.024, 0.028, 0.163], [24.785, y, poleZ + 0.024]);
  }
  box(lot, 'planting', [5.5, 0.034, 14.4], [-10.8, 0.017, 34.2]);
  if (terrain) {
    for (const item of lot.children) {
      if (item.scale.y < 0.04) drapeDetail(item, terrain);
      else item.position.y += terrain.heightAt(item.position.x, item.position.z) + 0.18;
    }
  }
  if (eastPlatform) addDoolanAisleMarking(lot,terrain,eastPlatform.blue_crossing);
  group.add(lot);
  return group;
}
