import * as THREE from './vendor/three/three.module.min.js';
import { groundMaterial,setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { tintRing } from './campus-fields.js?v=b8a';
import { buildChapelSouthFrontage, chapelArchScreen } from './chapel-south-frontage.js?v=chapel-portico';

// Proportions from the chapel street views and Earth oblique view.
export const chapelBaseHeight = 8.2;
const referenceNaveHeight = 16.98;

export function applyChapelSurvey(data, layout) {
  if (!layout) return;
  const chapel = data.buildings.find(({ id }) => id === 'way/420830503');
  if (chapel) chapel.footprint_xz_m = layout.footprint_xz_m;
}

export function addChapelWestEndpoint(data, entry) {
  const path = entry?.walk_link;
  if (!path || data.route_endpoints.walk.some(({id}) => id === path.endpoint.id)) return;
  if (!data.highways.some(({osm_node_ids,pedestrian_candidate}) => pedestrian_candidate && osm_node_ids.includes(path.nodes[0]))) return;
  data.highways.push({ id:path.id,highway:'footway',pedestrian_candidate:true,vehicle_candidate:false,
    centerline_xz_m:entry.ramp_xz_m,osm_node_ids:path.nodes,width:String(entry.ramp_width_m),surface:'concrete',
    authored_pavement:true,reference_alignment:entry.source_ids });
  data.route_endpoints.walk.push(path.endpoint);
}

export function chapelWestRampProfile(terrain, entry) {
  if (!entry) return null;
  const [[x0],[x1]] = entry.ramp_xz_m;
  const start = terrain.heightAt(...entry.ramp_xz_m[0])+.17;
  const sill = entry.sill_elevation_m-terrain.referenceElevation;
  const top = x1-entry.landing_length_m;
  return {
    width:entry.ramp_width_m,
    heightAt(x) { return THREE.MathUtils.lerp(start,sill,THREE.MathUtils.clamp((x-x0)/(top-x0),0,1)); },
  };
}

export function buildChapelWestRamp(terrain, entry) {
  const group = new THREE.Group();
  group.name = 'Sacred Heart Chapel · west approach and landing';
  const profile = chapelWestRampProfile(terrain,entry);
  if (!profile) return group;
  const [[x0,z0],[x1,z1]] = entry.ramp_xz_m;
  const dist = Math.hypot(x1-x0,z1-z0);
  const forward = [(x1-x0)/dist,(z1-z0)/dist];
  const cross = [forward[1],-forward[0]];
  const half = profile.width/2;
  const positions = [];
  const tile = groundMaterial('concrete',0xbfb5a4);
  function strip(name,from,to,width,level,material) {
    positions.length = 0;
    drapedStrip(positions,from,to,width,level,()=>0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  strip('West doors · sloped concrete',entry.ramp_xz_m[0],entry.ramp_xz_m[1],profile.width,profile,tile)
    .userData.walkSurface = true;
  const door = [entry.door_xz_m[0]-.12,entry.door_xz_m[1]];
  const landing = { heightAt:()=>profile.heightAt(x1)+.004 };
  strip('West doors · concrete threshold platform',[x1,z1],door,profile.width,landing,tile).userData.walkSurface = true;
  const stone = new THREE.MeshStandardMaterial({ color:0xb3a48b,roughness:.93 });
  const metal = new THREE.MeshStandardMaterial({ color:0x55534a,roughness:.66,metalness:.25 });
  const up = new THREE.Vector3(0,1,0);
  function support(name,material,geometry,a,b) {
    const span = b.clone().sub(a);
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = name;
    mesh.position.copy(a).lerp(b,.5);
    mesh.quaternion.setFromUnitVectors(up,span.clone().normalize());
    mesh.scale.y = span.length();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const post = new THREE.CylinderGeometry(.027,.036,1,8);
  const rail = new THREE.CylinderGeometry(.029,.029,1,8);
  const curb = new THREE.BoxGeometry(.15,1,.14);
  for (const side of [-1,1]) {
    let previous;
    for (const fraction of [.10,.35,.60,.82,1.04]) {
      const x = x0+forward[0]*dist*fraction+cross[0]*(half-.08)*side;
      const z = z0+forward[1]*dist*fraction+cross[1]*(half-.08)*side;
      const top = profile.heightAt(x,z), base = new THREE.Vector3(x,top-.02,z);
      const bar = base.clone().add(new THREE.Vector3(0,.86,0));
      support('West ramp · dark metal post',metal,post,base,bar);
      if (previous) {
        support('West ramp · continuous handrail',metal,rail,previous.bar,bar).userData.walkBlocker = true;
        support('West ramp · edge upstand',stone,curb,previous.base,base);
      }
      previous = {bar,base};
    }
  }
  const mulch = groundMaterial('soil',0x86775d);
  for (const ring of entry.planting_beds_xz_m) {
    const bed = tintRing(ring,[],terrain,.065,mulch,'Chapel west · foundation planting bed');
    setGroundUV(bed.geometry);
    group.add(bed);
  }
  const greens = [0x577044,0x5b6a44,0x64774b].map(color=>new THREE.MeshStandardMaterial({color,roughness:.97}));
  const leaves = new THREE.IcosahedronGeometry(1,2);
  for (const [i,[x,z,width,height]] of entry.shrubs_xz_m.entries()) {
    for (let j=0;j<3;j++) {
      const u = x+(j-1)*width*.29, v = z+Math.sin(i+j)*width*.18;
      const shrub = new THREE.Mesh(leaves,greens[(i+j)%greens.length]);
      shrub.name = 'Chapel west · low evergreen shrub';
      shrub.position.set(u,terrain.heightAt(u,v)+height*.43,v);
      shrub.scale.set(width*.43,height*.62,width*.43);
      shrub.castShadow = shrub.receiveShadow = true;
      group.add(shrub);
    }
  }
  return group;
}

export function addChapelFrontWalk(data, forecourt) {
  const approach = forecourt?.entry;
  if (!approach || data.route_endpoints.walk.some(({ id }) => id === approach.endpoint.id)) return;
  const way = data.highways.find(({ id }) => id === approach.replaces_way);
  if (!way || way.osm_node_ids[0] !== approach.apron.nodes[0]) return;
  data.highways = data.highways.filter(({ id }) => id !== approach.replaces_way);
  for (const section of [approach.apron, ...approach.sections]) {
    const { id, nodes, from_z_m: from, to_z_m: to, width_m: width, treads } = section;
    const points = section.xz_m ?? [[approach.center_x_m, from], [approach.center_x_m, to]];
    data.highways.push({
      id, highway: treads ? 'steps' : 'footway', surface: 'concrete', width: String(width),
      centerline_xz_m: points, osm_node_ids: nodes, pedestrian_candidate: true, vehicle_candidate: false,
      authored_pavement: true, reference_alignment: forecourt.source_ids, step_count: treads,
      modeled_stair_segments: treads ? [nodes] : undefined,
    });
  }
  data.route_endpoints.walk.push(approach.endpoint);
}

export function chapelFrontApronProfile(terrain, forecourt) {
  if (!forecourt?.entry) return null;
  const first = forecourt.entry.sections[0];
  const atToe = first.bottom_elevation_m - terrain.referenceElevation;
  return {
    width: forecourt.entry.apron.width_m,
    heightAt(x,z) {
      const pavement = terrain.heightAt(x,z) + forecourt.panel_layout.top_lift_m;
      return THREE.MathUtils.lerp(atToe,pavement,THREE.MathUtils.smoothstep(z,first.from_z_m,first.from_z_m+2.15));
    },
  };
}

function chapelTreadLevel(section, z, datum) {
  const { from_z_m: from, to_z_m: to, bottom_elevation_m: base, top_elevation_m: top, treads } = section;
  if (!treads) return top - datum;
  const ratio = THREE.MathUtils.clamp((z-from)/(to-from),0,1);
  const tread = Math.min(Math.floor(ratio*treads)+1,treads);
  return THREE.MathUtils.lerp(base,top,tread/treads)-datum;
}

export function chapelFrontProfiles(terrain, forecourt) {
  const entry = forecourt?.entry;
  if (!entry) return [];
  return [[entry.apron.id, chapelFrontApronProfile(terrain,forecourt)], ...entry.sections.map(section => [section.id, {
    width: section.width_m, heightAt: (x,z) => chapelTreadLevel(section,z,terrain.referenceElevation),
  }])];
}

export function buildChapelFrontEntry(terrain, forecourt) {
  const group = new THREE.Group();
  group.name = 'Sacred Heart Chapel · exterior terrace and front steps';
  const entry = forecourt?.entry;
  if (!entry) return group;
  const datum = terrain.referenceElevation;
  const concrete = groundMaterial('concrete',0xc7c3b7);
  const treadEdge = new THREE.MeshStandardMaterial({ color: 0x989586, roughness: .92 });
  const wall = new THREE.MeshStandardMaterial({ color: 0xeee9dc, roughness: .93 });
  const cap = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: .92 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x6c6b61, roughness: .62, metalness: .25 });
  const cube = new THREE.BoxGeometry();

  function box(name, material, [x,y,z], [w,h,d], walkSurface=false) {
    const mesh = new THREE.Mesh(cube,material);
    mesh.name = name;
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.userData.walkSurface = walkSurface;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function railing(name, a, b) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const axis = to.clone().sub(from);
    const rail = box(name,metal,from.lerp(to,.5).toArray(),[.041,axis.length(),.041]);
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    rail.userData.walkBlocker = true;
  }
  function deck(name, x, z0, z1, width, top, underside, finish=true) {
    const depth = z0-z1;
    for (const side of [-.5,0,.5]) for (const z of [z0,z1]) {
      underside=Math.min(underside,terrain.heightAt(x+width*side,z)-.10);
    }
    const support=box(name+' · concrete fascia',cap,[x,(top+underside)/2,(z0+z1)/2],
      [width,top-underside,depth]);
    // Closed concrete, including the soil below the entrance landing.
    // A directional edge ray alone can admit feet under the slab on a slope.
    support.userData.walkBlocker = support.userData.walkSolid = true;
    // The top of the box uses local coordinates. It also supports the seam
    // where a world-space float32 finish can round off the exact nosing.
    support.userData.walkSurface = true;
    if (!finish) return; // The sheltered portico has its own stone finish.
    const surface = new THREE.PlaneGeometry(width,depth).rotateX(-Math.PI/2);
    surface.translate(x,top+.002,(z0+z1)/2);
    setGroundUV(surface);
    const face = new THREE.Mesh(surface,concrete);
    face.name = name;
    face.receiveShadow = true;
    face.userData.walkSurface = true;
    group.add(face);
  }

  for (const section of entry.sections) {
    const { from_z_m: from, to_z_m: end, width_m: width, treads } = section;
    const exteriorLanding = section === entry.sections.at(-1) && entry.portico_surface;
    const to = exteriorLanding ? exteriorLanding.edge_z_m : end;
    const x = entry.center_x_m;
    const span = from-to;
    const count = treads ?? 1;
    for(let i=0;i<count;i++) {
      const z0=from-span*i/count, z1=from-span*(i+1)/count;
      const top=chapelTreadLevel(section,(z0+z1)/2,datum);
      const lower = treads ? terrain.heightAt(x,(z0+z1)/2)-.15 : top-.39;
      const name = treads ? 'Chapel south · concrete stair tread' : 'Chapel south · level entrance landing';
      deck(name,x,z0,z1,width,top,Math.min(lower,top-.24));
      if (treads) box('Chapel south · tread edge joint',treadEdge,[x,top+.004,z0-.052],[width-.13,.006,.021]);
    }
    for (const side of [-1,1]) {
      const edge=x+side*(width/2-.30);
      if (treads) {
        const top=section.top_elevation_m-datum, base=section.bottom_elevation_m-datum;
        const a=[edge,base+.91,from+.16], b=[edge,top+.91,to-.11];
        railing('Chapel south · exterior stair handrail',a,b);
        for (const t of [.18,.52,.88]) {
          const z=THREE.MathUtils.lerp(from,to,t);
          const top=chapelTreadLevel(section,z,datum);
          const y=THREE.MathUtils.lerp(a[1],b[1],(z-a[2])/(b[2]-a[2]));
          railing('Chapel south · handrail support',[edge,top,z],[edge,y,z]);
        }
      } else {
        const y = section.top_elevation_m-datum;
        const soil = terrain.heightAt(edge,(from+to)/2)-.05;
        const rim = box('Chapel south · pale landing edge wall',wall,
          [edge+side*.22,(soil+y+.29)/2,(from+to)/2],[.33,y+.29-soil,span]);
        rim.userData.walkBlocker = true;
        box('Chapel south · landing wall cap',cap,[edge+side*.22,y+.309,(from+to)/2],[.40,.043,span+.045]);
      }
    }
    if (exteriorLanding) {
      const top=section.top_elevation_m-datum;
      deck('Chapel south · continuation to portico',x,to,exteriorLanding.inside_z_m,
        exteriorLanding.width_m,top,top-.26,false);
    }
  }
  return group;
}

function chapelRoofs(layout, datum, wall) {
  const group = new THREE.Group();
  group.name = 'Sacred Heart Chapel · clay roofs and north apse';
  const clay = new THREE.MeshStandardMaterial({ color:0x9d5d48,roughness:.94,side:THREE.DoubleSide });
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    for (let row=0;row<8;row++) for (let col=0;col<8;col++) {
      const tone = 168 + (row*11+col*7)%22;
      context.fillStyle = `rgb(${tone},${tone-5},${tone-8})`;
      context.fillRect(col*16,row*16,16,16);
      const ribs = context.createLinearGradient(col*16,0,col*16+16,0);
      ribs.addColorStop(0,'rgba(51,43,44,.37)');
      ribs.addColorStop(.44,'rgba(247,222,202,.33)');
      ribs.addColorStop(.86,'rgba(112,69,59,.22)');
      ribs.addColorStop(1,'rgba(51,43,44,.37)');
      context.fillStyle = ribs;
      context.fillRect(col*16,row*16,16,16);
      context.fillStyle = 'rgba(62,43,40,.33)';
      context.fillRect(col*16,row*16+15,16,1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 6;
    clay.map = texture;
  }
  const add = (name, points, material) => {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    shape.setAttribute('uv',new THREE.Float32BufferAttribute(points.flatMap(([x,,z])=>[x/2.35,-z/2.65]),2));
    shape.computeVertexNormals();
    const mesh = new THREE.Mesh(shape,material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const lip = layout.shell_eaves_elevation_m-datum-.09;
  const close = (a,b,triangles) => triangles.push(a,[a[0],lip,a[2]],b,b,[a[0],lip,a[2]],[b[0],lip,b[2]]);
  const trim = new THREE.MeshStandardMaterial({ color:0xb28872, roughness:.91 });
  const mortar = new THREE.MeshStandardMaterial({ color:0xcbbda9,roughness:.95 });
  const beam = (name,a,b,depth,height,material) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const axis = end.clone().sub(start);
    const part = new THREE.Mesh(new THREE.BoxGeometry(axis.length(),height,depth),material);
    part.name = name;
    part.position.copy(start).lerp(end,.5);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.normalize());
    part.castShadow = part.receiveShadow = true;
    group.add(part);
  };
  for (const roof of layout.roofs) {
    const [x0,z0,x1,z1] = roof.bounds_xz_m;
    const eave = roof.eaves_elevation_m-datum, peak = roof.ridge_elevation_m-datum;
    const [westEnd,eastEnd] = roof.south_eave_x_m ?? [x0,x1];
    const corners = [[x0,eave,z0],[westEnd,eave,z1],[eastEnd,eave,z1],[x1,eave,z0]];
    const [a,b,c,d] = corners;
    const [ridgeA,ridgeB] = roof.ridge_xz_m.map(([x,z]) => [x,peak,z]);
    const triangles = roof.ridge_axis === 'z'
      ? [a,b,ridgeA, b,ridgeB,ridgeA, d,ridgeA,c, c,ridgeA,ridgeB, b,c,ridgeB, a,ridgeA,d]
      : [a,b,ridgeA, a,ridgeA,d, d,ridgeA,ridgeB, b,c,ridgeA, c,ridgeB,ridgeA, d,ridgeB,c];
    const roofPoints = roof.gabled ? triangles.slice(0,12) : triangles;
    add(roof.name,roofPoints,clay);
    const sides = [];
    for (const [i,point] of corners.entries()) {
      if (i===1 && roof.gabled && layout.south_frontage) continue;
      close(point,corners[(i+1)%4],sides);
    }
    if (roof.gabled) sides.push(...triangles.slice(12));
    add(roof.name+' · masonry and eaves',sides,wall);
    if (roof.gabled) {
      beam(roof.name+' · clay ridge cap',ridgeA,ridgeB,.26,.20,clay);
      for (const [left,right] of [[a,b],[d,c]]) {
        const offset = left[0] < ridgeA[0] ? -.13 : .13;
        const start=[left[0]+offset,eave-.08,left[2]], end=[right[0]+offset,eave-.08,right[2]];
        beam(roof.name+' · tile edge and projecting eave',start,end,.30,.20,trim);
      }
      for (const [corner,ridge] of [[b,ridgeB],[c,ridgeB]]) {
        const offset = .018;
        beam(roof.name+' · south pediment raking coping',
          [corner[0],corner[1]-.105,corner[2]+offset],
          [ridge[0],ridge[1]-.105,ridge[2]+offset],.16,.15,mortar);
      }
    }
  }
  const { ring_xz_m:ring, eaves_elevation_m:eaves, crown_xz_m:[x,z], crown_elevation_m:crown } = layout.apse;
  const radial = [], drum = [];
  const point = ([u,v])=>[u,eaves-datum,v];
  for (let i=1;i<ring.length;i++) {
    const a = point(ring[i-1]), b = point(ring[i]);
    radial.push(a,[x,crown-datum,z],b);
    close(b,a,drum);
  }
  add('Sacred Heart Chapel · curved apse roof',radial,clay);
  add('Sacred Heart Chapel · north apse drum',drum,wall);
  return group;
}

export function buildChapelParts(towerHeight, naveHeight, eastFace, west, terrain, base, survey) {
  const group = new THREE.Group();
  group.name = 'Sacred Heart Chapel · nave, portals and campanile';
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.91 });
  const wall = material(0xeeeae1);
  const cornice = material(0xf4f0e5);
  const stone = material(0xc8b99d);
  const roof = material(0xa35940);
  const clay = material(0x99513d);
  const deepWood = material(0x695046);
  const umber = material(0x90795e);
  const glassColours = [0x7891a3, 0x5c7194, 0x49616f, 0x8c7d64].map(material);
  const cap = material(0x778b71);
  const recess = material(0x514239);
  for (const finish of glassColours) finish.userData.windowLight = true;
  const glass = material(0x52626c);
  glass.userData.windowLight = true;
  const iron = material(0x514e44);

  const nave = new THREE.Group();
  nave.scale.y = naveHeight / referenceNaveHeight;
  if (survey) nave.position.set(survey.front_offset_xz_m[0],0,survey.front_offset_xz_m[1]);
  group.add(nave);
  let section = nave;

  function add(geometry, surface, x, y, z) {
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    section.add(mesh);
    return mesh;
  }
  function box(w, h, d, surface, x, y, z) {
    return add(new THREE.BoxGeometry(w, h, d), surface, x, y, z);
  }
  function gable(width, rise, depth, x, y, z) {
    const shape = new THREE.Shape().moveTo(-width / 2, 0).lineTo(0, rise).lineTo(width / 2, 0).closePath();
    add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), roof, x, y, z);
  }
  const front = -293.24;
  const revisedFront = survey?.south_frontage;
  if (survey) {
    const datum = terrain.referenceElevation+base;
    const north = survey.roofs[0];
    const [x0,z0,x1,z1] = north.bounds_xz_m;
    const a = (survey.shell_eaves_elevation_m-datum-.05)/nave.scale.y;
    const b = (north.eaves_elevation_m-datum)/nave.scale.y;
    const southWall = revisedFront?.door_wall_z_m ?? z1;
    box(x1-x0-.1,b-a,southWall-z0,wall,(x0+x1)/2-nave.position.x,(a+b)/2,(z0+southWall)/2-nave.position.z);
    if (revisedFront) group.add(buildChapelSouthFrontage(revisedFront,datum));
    group.add(chapelRoofs(survey,datum,wall));
  } else {
    box(16.1, 5.4, 57, wall, -203.04, 10.85, -322.05);
    gable(17.8, 3.5, 57.3, -203.04, 13.48, -351.0);
  }
  if (!revisedFront) {
    box(16.6, 0.58, 0.84, cornice, -203.04, 13.25, front - 0.15);
    for (const x of [-210.92, -195.16]) {
      add(new THREE.CylinderGeometry(0.40, 0.58, 12.7, 12), wall, x, 6.37, front);
      add(new THREE.ConeGeometry(0.59, 2.2, 8), stone, x, 14.32, front);
    }
  }
  if (!survey) {
    gable(4.7, 0.9, 4.4, -213.18, 8.2, -299.4);
    gable(4.5, 0.9, 4.3, -193.05, 8.2, -298.94);
  }
  if (survey) {
    const naveRoof=survey.roofs[0];
    const [x,z] = naveRoof.ridge_xz_m.at(-1);
    const datum=terrain.referenceElevation+base;
    const ridge=naveRoof.ridge_elevation_m-datum;
    section=group;
    const cross = revisedFront ? material(0xa6997d) : iron;
    box(.37,.49,.37,stone,x,ridge-.064,z+.055).name='Sacred Heart Chapel · roof cross socket';
    box(.14,1.69,.14,cross,x,ridge+.89,z+.055).name='Sacred Heart Chapel · anchored cross upright';
    box(.83,.14,.15,cross,x,ridge+1.19,z+.055).name='Sacred Heart Chapel · anchored cross arms';
    if (revisedFront) {
      for (const [dx,dy] of [[-.42,1.19],[.42,1.19],[0,1.71]]) {
        add(new THREE.SphereGeometry(.12,8,6),cross,x+dx,ridge+dy,z+.055);
      }
    }
    section=nave;
  } else {
    box(0.22, 1.8, 0.22, iron, -203.04, 17.6, -294.7);
    box(0.95, 0.22, 0.22, iron, -203.04, 17.84, -294.7);
  }

  // Stepped portal trim, door recesses and a blue glazed oculus.
  const arch = (width, rise, spring, bottom=0) => new THREE.Shape().moveTo(-width / 2, bottom).lineTo(-width / 2, spring)
    .quadraticCurveTo(-width / 2, spring + rise * 0.58, 0, spring + rise)
    .quadraticCurveTo(width / 2, spring + rise * 0.58, width / 2, spring)
    .lineTo(width / 2, bottom).closePath();
  if (!revisedFront) {
    for (const x of [-207.15, -203.04, -198.93]) {
      const portal=arch(3.63,2.00,3.04);
      const inset=arch(2.99,1.67,2.96,.031);
      portal.holes.push(inset);
      add(new THREE.ExtrudeGeometry(portal, { depth: .36, bevelEnabled: false }),
        stone, x, .20, front+.18).name='Sacred Heart Chapel · carved stone archivolt';
      const lintel=arch(3.33,1.92,2.99);
      lintel.holes.push(arch(3.20,1.80,2.99,.031));
      add(new THREE.ExtrudeGeometry(lintel, { depth:.065, bevelEnabled:false }),
        cornice,x,.20,front+.55).name='Sacred Heart Chapel · raised inner arch molding';
      add(new THREE.ShapeGeometry(inset), wall, x, .20, front+.43);
      box(2.44, 2.96, .12, recess, x, 1.68, front + .59).name='Sacred Heart Chapel · door recess';
      box(.083, 2.92, .14, stone, x, 1.68, front+.62);
    }
    add(new THREE.CircleGeometry(1.56, 28), glass, -203.04, 8.23, front + 0.21);
    add(new THREE.TorusGeometry(1.56, 0.19, 8, 28), stone, -203.04, 8.23, front + 0.27);
    box(0.06, 2.95, 0.05, stone, -203.04, 8.23, front + 0.30);
    box(2.95, 0.06, 0.05, stone, -203.04, 8.23, front + 0.30);
    for (let i = 0; i < 16; i++) {
      const theta = i * Math.PI / 8;
      const petal = new THREE.Shape();
      petal.moveTo(0.18, 0);
      petal.quadraticCurveTo(0.77, -0.25, 1.32, 0);
      petal.quadraticCurveTo(0.75, 0.25, 0.18, 0);
      add(new THREE.ShapeGeometry(petal, 8), glassColours[i % glassColours.length],
        -203.04, 8.23, front + 0.38).rotation.z = theta;
      box(1.52, 0.025, 0.04, umber, -203.04 + 0.77 * Math.cos(theta), 8.23 + 0.77 * Math.sin(theta), front + 0.41).rotation.z = theta;
    }
    add(new THREE.TorusGeometry(1.31, 0.032, 8, 40), umber, -203.04, 8.23, front + 0.43);
    add(new THREE.TorusGeometry(0.25, 0.036, 7, 23), umber, -203.04, 8.23, front + 0.43);
    for (const x of [-207.15, -203.04, -198.93]) {
      for (const side of [-1, 1]) {
        const leaf=x+side*.59;
        box(1.11,2.91,.082,deepWood,leaf,1.68,front+.638).name='Sacred Heart Chapel · carved timber door';
        for (const row of [.58,1.13,1.68,2.23,2.78]) {
          for(const offset of [-.248,.248]) {
            box(.422,.464,.043,umber,leaf+offset,row,front+.687).name='Sacred Heart Chapel · recessed door panel frame';
            box(.329,.354,.041,deepWood,leaf+offset,row,front+.711);
            const relief=box(.12,.12,.036,umber,leaf+offset,row,front+.729);
            relief.name='Sacred Heart Chapel · timber panel diamond';
            relief.rotation.z=Math.PI/4;
          }
        }
        box(.052, .21, .074, umber, x + side*.14, 1.42, front+.76).name='Sacred Heart Chapel · door pull';
      }
      box(0.038, 0.47, 0.05, iron, x, 4.22, front + 0.92);
      add(new THREE.CylinderGeometry(0.12, 0.095, 0.31, 6), iron, x, 3.95, front + 0.92);
      for (const side of [-1, 1]) box(0.16, 3.57, 0.14, cornice, x + side * 1.46, 1.77, front + 0.60);
    }
    if (survey) {
      const absolute=(h)=>(h-terrain.referenceElevation-base)/nave.scale.y;
      for(const [x,z,y,w,h,rows,columns] of [
        [-211.60,-295.56,48.35,1.02,1.18,7,5],
        [-190.65,-295.48,48.34,1.02,1.18,7,5],
        [-213.25,-294.18,44.84,.97,1.35,5,3],
        [-188.30,-294.23,44.82,.97,1.35,5,3],
      ]) {
        const localX=x-nave.position.x, localZ=z-nave.position.z, center=absolute(y);
        box(w+.15,h+.13,.106,stone,localX,center,localZ).name='Sacred Heart Chapel · south grille stone frame';
        box(w,h,.065,recess,localX,center,localZ+.071).name='Sacred Heart Chapel · south grille recess';
        for(let i=1;i<columns;i++) {
          box(.042,h,.056,iron,localX+w*(i/columns-.5),center,localZ+.103).name='Sacred Heart Chapel · recessed grille vertical bar';
        }
        for(let i=1;i<rows;i++) {
          box(w,.040,.056,iron,localX,center+h*(i/rows-.5),localZ+.103).name='Sacred Heart Chapel · recessed grille horizontal bar';
        }
      }
    }
    for(let i=0;i<32;i++) {
      const relief=add(new THREE.TorusGeometry(.115,.034,5,8),cornice,-210.74+i*.495,13.22,front+.313);
      relief.rotation.z=Math.PI/4;
      relief.name='Sacred Heart Chapel · molded upper frieze';
    }
    for (let i = 0; i < 31; i++) {
      const x = -211.0 + i * 0.533;
      add(new THREE.ConeGeometry(0.18, 0.34, 5), cornice, x, 13.69, front + 0.26);
      box(0.19, 0.16, 0.14, stone, x, 12.81, front + 0.30);
    }
    for (const x of [-210.92, -195.16]) {
      for (let i = 0; i < 6; i++) {
        const radius = 0.39 - i * 0.048;
        add(new THREE.CylinderGeometry(radius * 0.78, radius, 0.14, 8), umber, x, 13.95 + i * 0.23, front + 0.01);
      }
    }
  }
  for (const side of [-1, 1]) {
    const faceX = survey ? survey.roofs[0].bounds_xz_m[side < 0 ? 0 : 2]-nave.position.x + side*.015
      : side < 0 ? -211.98 : -195.02;
    const rotation = side * Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const z = -301.0 - i * 4.52;
      const pane = add(new THREE.ShapeGeometry(arch(1.40, 0.61, 1.53)), glassColours[i % 4],
        faceX, 9.13, z);
      pane.rotation.y = rotation;
      box(0.08, 0.15, 1.59, stone, faceX + side * 0.056, 9.11, z);
      for (const f of [-0.32, 0.32]) box(0.10, 1.79, 0.045, umber, faceX + side * 0.056, 10.09, z + f);
      box(0.25, 4.4, 0.48, wall, faceX + side * 0.05, 10.32, z + 2.20);
    }
    for (let j = 0; !survey && j < 92; j++) {
      const z = -350.9 + j * 0.619;
      const strip = box(9.12, 0.065, 0.055, clay, -203.04 + side * 4.45, 15.245, z);
      strip.rotation.z = side * -Math.atan2(3.5, 8.9);
    }
  }
  for (const x of revisedFront ? [] : [-213.27, -192.75]) {
    box(0.94, 1.52, 0.10, recess, x, 4.35, -294.46);
    for (const dx of [-0.3, -0.1, 0.1, 0.3]) box(0.055, 1.5, 0.12, stone, x + dx, 4.35, -294.38);
  }

  if (survey) section = group;
  for (const z of eastFace?.lower_window_z_m ?? []) {
    const x = survey ? -191.73 : THREE.MathUtils.lerp(-194.847, -195.281, (z + 299.014) / -22.484);
    const y = survey ? terrain.heightAt(x,z)-base+1.44 : 1.86;
    box(0.12, 0.48, 1.44, stone, x + .055, y, z).name = 'Chapel east · lower window frame';
    box(0.09, 0.34, 1.26, recess, x + .12, y, z).name = 'Chapel east · lower window';
  }

  if (west) {
    section = group;
    const [x,z] = west.door_xz_m;
    const floor = west.sill_elevation_m-terrain.referenceElevation-base;
    const brown = material(0x8a5435), panel = material(0xa66d46);
    box(.20,2.53,2.45,stone,x-.10,floor+1.265,z).name = 'Chapel west · stone door surround';
    box(.08,2.32,2.13,deepWood,x-.221,floor+1.16,z).name = 'Chapel west · timber double doors';
    for (const side of [-1,1]) {
      box(.05,2.18,.92,brown,x-.28,floor+1.13,z+side*.53);
      for (const cross of [-.218,.218]) for (let row=0;row<4;row++) {
        box(.022,.36,.348,panel,x-.316,floor+.32+row*.48,z+side*.53+cross);
      }
      box(.046,.29,.047,iron,x-.341,floor+1.08,z+side*.13);
    }
    box(.96,.18,2.98,cornice,x-.46,floor+2.51,z).name = 'Chapel west · projecting stone hood';
    box(1.06,.135,3.12,clay,x-.49,floor+2.67,z).rotation.z = .13;
    for (const window of west.lower_windows_xz_m) {
      const [wx,wz] = window, h = terrain.heightAt(wx,wz)-base+1.16;
      box(.10,.82,1.30,stone,wx-.07,h,wz).name = 'Chapel west · stone window surround';
      box(.05,.69,1.18,glass,wx-.139,h,wz).name = 'Chapel west · low divided window';
      for (const u of [-.37,-.12,.12,.37]) box(.065,.70,.023,umber,wx-.168,h,wz+u);
      for (const v of [-.15,.11]) box(.065,.022,1.18,umber,wx-.168,h+v,wz);
      box(.20,.087,1.42,cornice,wx-.16,h-.427,wz);
    }
  }

  section = group;
  const [x,z] = survey?.tower_xz_m ?? [-189.8,-329.9];
  // Widths and levels of the tiers from the lidar of 2023, openings and ornament from photos
  const tier = survey?.tower_tiers;
  if (tier) {
    const y = elevation => elevation - terrain.referenceElevation - base;
    const [wide,deep] = tier.shaft_m, [ledge,ledgeDeep] = tier.ledge_m, belfry = tier.belfry_m, crest = tier.crest_m;
    const low = y(tier.lower_ledge_elevation_m), high = y(tier.upper_ledge_elevation_m), eave = y(tier.crest_elevation_m), peak = y(tier.roof_peak_elevation_m);
    const campanile = box(wide, high - .25, deep, wall, x, (high - .25) / 2, z);
    campanile.name = 'Sacred Heart Chapel · campanile shaft';
    campanile.userData.walkSolid = campanile.userData.walkBlocker = true;
    campanile.userData.buildingPickable = true;
    for (const top of [low, high]) {
      box(ledge, .26, ledgeDeep, cornice, x, top - .13, z).name = 'Campanile · ledge';
      box((ledge + wide) / 2, .22, (ledgeDeep + deep) / 2, cornice, x, top - .36, z);
    }
    const open = eave - .30 - high, leg = .62, reach = belfry / 2 - leg / 2;
    for (const dx of [-reach, reach]) for (const dz of [-reach, reach]) {
      box(leg, open, leg, wall, x + dx, high + open / 2, z + dz).name = 'Campanile · belfry pier';
      const corner = wide / 2 - .30;
      box(.36, .78, .36, stone, x + Math.sign(dx) * corner, high + .39, z + Math.sign(dz) * corner);
      add(new THREE.ConeGeometry(.25, .85, 8), stone, x + Math.sign(dx) * corner, high + 1.2, z + Math.sign(dz) * corner);
    }
    const face = chapelArchScreen(belfry - .1, open, [{ center: 0, width: 1.75, spring: open * .52, rise: 1.15 }], .30);
    for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const arch = add(face, cornice, x + (belfry / 2 - .16) * Math.sin(angle), high, z + (belfry / 2 - .16) * Math.cos(angle));
      arch.rotation.y = angle;
      arch.name = 'Sacred Heart Chapel · open pointed belfry bay';
    }
    box(crest, .30, crest, cornice, x, eave - .15, z).name = 'Campanile · crest';
    add(new THREE.CylinderGeometry(.42, .66, .95, 10), iron, x, high + open * .52, z);
    add(new THREE.ConeGeometry(crest / Math.SQRT2 * .86, peak - eave, 4).rotateY(Math.PI / 4), cap, x, (eave + peak) / 2, z).name = 'Campanile · roof';
    const arms = towerHeight - .62;
    box(.10, towerHeight - peak + .15, .10, iron, x, (towerHeight + peak - .15) / 2, z).name = 'Campanile · cross';
    box(.62, .09, .09, iron, x, arms, z).name = 'Campanile · cross arms';
  }
  const shaft = tier ? tier.lower_ledge_elevation_m - .5 - terrain.referenceElevation - base : towerHeight - 8.8;
  if (!tier) {
    const campanile = box(5.65, shaft, 5.75, wall, x, shaft / 2, z);
    campanile.name = 'Sacred Heart Chapel · campanile shaft';
    campanile.userData.walkSolid = campanile.userData.walkBlocker = true;
    campanile.userData.buildingPickable = true;
    box(6.02, 0.52, 6.1, cornice, x, shaft - 0.30, z);
    box(5.65, 0.6, 5.75, cornice, x, towerHeight - 3.32, z);
    for (const dx of [-2.02, 2.02]) {
      for (const dz of [-2.02, 2.02]) box(1.12, 5.0, 1.12, wall, x + dx, shaft + 2.6, z + dz);
    }
    if (revisedFront) {
      const face = chapelArchScreen(5.05,4.97,[{center:0,width:2.83,spring:2.34,rise:1.86}],.39);
      for (const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]) {
        const arch=add(face,cornice,x+2.20*Math.sin(angle),shaft+.34,z+2.20*Math.cos(angle));
        arch.rotation.y=angle;
        arch.name='Sacred Heart Chapel · open pointed belfry bay';
        const lowerBand=box(5.40,.17,.28,stone,x+2.54*Math.sin(angle),shaft+.46,z+2.54*Math.cos(angle));
        lowerBand.rotation.y=angle;
        const crest=box(5.40,.25,.31,cornice,x+2.52*Math.sin(angle),shaft+5.12,z+2.52*Math.cos(angle));
        crest.rotation.y=angle;
      }
      for(const dx of [-2.25,2.25]) for(const dz of [-2.25,2.25]) {
        box(.48,1.03,.48,stone,x+dx,shaft+.47,z+dz);
        add(new THREE.ConeGeometry(.33,1.13,8),stone,x+dx,shaft+1.49,z+dz);
        add(new THREE.ConeGeometry(.23,.88,8),stone,x+dx,shaft+5.68,z+dz);
      }
    } else {
      const belfryArch = new THREE.ExtrudeGeometry(arch(4.62, 1.13, 0.18), { depth: 0.33, bevelEnabled: false });
      for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const face = add(belfryArch, cornice, x + 2.33 * Math.sin(angle), shaft + 4.06, z + 2.33 * Math.cos(angle));
        face.rotation.y = angle;
      }
    }
    add(new THREE.CylinderGeometry(0.48, 0.76, 1.1, 10), iron, x, shaft + 2.65, z);
    add(new THREE.ConeGeometry(3.52, 2.58, 4).rotateY(Math.PI / 4), cap, x, towerHeight - 1.97, z);
    box(0.11, 0.78, 0.11, iron, x, towerHeight - 0.39, z);
    box(0.48, 0.09, 0.10, iron, x, towerHeight - 0.28, z);
  }
  const clockFaces = tier ? [[0, tier.shaft_m[1] / 2 + .025]] : [[0, 2.90]];
  if (eastFace) clockFaces.push([Math.PI / 2, tier ? tier.shaft_m[0] / 2 + .025 : 2.85]);
  for (const [yaw, distance] of clockFaces) {
    const dial = new THREE.Group();
    dial.name = yaw ? 'Campanile · east clock' : 'Campanile · south clock';
    dial.position.set(x + Math.sin(yaw) * distance, shaft - 3.11, z + Math.cos(yaw) * distance);
    dial.rotation.y = yaw;
    group.add(dial);
    section = dial;
    for (let minute = 0; minute < 12; minute++) {
      const angle = minute / 12 * 2 * Math.PI;
      box(0.095, 0.19, 0.045, iron, Math.sin(angle) * 1.07, Math.cos(angle) * 1.07, 0).rotation.z = -angle;
    }
    box(0.11, 0.76, 0.06, iron, 0.30, 0.19, 0).rotation.z = -0.97;
    box(0.085, 0.96, 0.065, iron, -0.34, 0.34, 0).rotation.z = 0.80;
  }
  return group;
}
