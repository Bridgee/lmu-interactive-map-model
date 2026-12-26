import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids } from './building-geometry.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { addFoundersPavilion } from './founders-pavilion.js?v=west-entry';
import { buildWhelanFrontage } from './whelan-frontage.js?v=b7a';
import { addNorthResidenceEntry, addNorthResidenceApproaches } from './north-residence-entries.js?v=b7a';

const box = new THREE.BoxGeometry(1, 1, 1);
const material = (color, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness });
const windowFrame = material(0xa4a6a0, 0.53);
const glass = material(0x606969, 0.48);
glass.userData.windowLight = true;
const cream = material(0xdfd9cb);
const greyRoof = material(0xc6c6bc, 0.66);

function component(group, geometry, finish, x, y, z, scale) {
  const mesh = new THREE.Mesh(geometry, finish);
  mesh.position.set(x, y, z);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// Open steel stair on the end wall: a landing with rails on every floor and one flight between two landings
function openStair(part, {begin,end,depth_m:depth,floors_m}, length, elevation, ground, metal) {
  const middle=(begin+end)/2, span=(end-begin)*length, floors=floors_m.map(elevation), foot=ground(middle), top=floors[floors.length-1]+2.6;
  const name='Del Rey · open steel stair';
  for (const o of [begin,end]) for (const out of [.12,depth]) part(name,metal,o,(foot+top)/2,out,.12,top-foot,.12);
  part(name,greyRoof,middle,top+.06,depth/2+.05,span+.3,.12,depth+.3);
  [foot+.1,...floors].forEach((y,i,all)=>{
    if (i) {
      part(name,cream,middle,y-.09,depth/2,span,.18,depth);
      for (const h of [.35,.7,1.06]) {
        part(name,metal,middle,y+h,depth,span,.045,.045);
        for (const o of [begin,end]) part(name,metal,o,y+h,depth/2,.045,.045,depth);
      }
    }
    if (i===all.length-1) return;
    const rise=all[i+1]-y, run=span*.72, flight=part(name,metal,middle,y+rise/2-.1,depth*.72,Math.hypot(run,rise),.14,depth*.44);
    flight.rotation.order='YXZ'; flight.rotation.z=(i%2?-1:1)*Math.atan2(rise,run);
  });
}

function addDelReyStairTower(group, faces, terrain, base, elevation) {
  const metal=material(0x68716e,.60);
  const shadeGlass=material(0x435659,.38);
  shadeGlass.userData.windowLight=true;
  for (const face of faces) {
    const [a,b]=face.xz_m;
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
    const yaw=-Math.atan2(dz,dx);
    const point=(offset,height,projection)=>[
      a[0]+dx*offset-dz/length*projection, height,
      a[1]+dz*offset+dx/length*projection,
    ];
    const part=(name,finish,offset,y,projection,w,h,d)=>{
      const mesh=component(group,box,finish,...point(offset,y,projection),[w,h,d]);
      mesh.name=name;
      mesh.rotation.y=yaw;
      return mesh;
    };
    for(const {begin,end,bottom,top,divisions} of face.glazing) {
      const y0=elevation(bottom),y1=elevation(top);
      const span=(end-begin)*length;
      const center=(begin+end)/2;
      part('Del Rey · tower window surround',metal,center,(y0+y1)/2,.089,span+.11,y1-y0+.12,.18);
      part('Del Rey · stair tower glazing',shadeGlass,center,(y0+y1)/2,.200,span,y1-y0,.071);
      for (let row=1;row<divisions;row++) {
        part('Del Rey · stair tower glazed transom',metal,center,THREE.MathUtils.lerp(y0,y1,row/divisions),
          .246,span,.059,.04);
      }
      const sill=part('Del Rey · window sill flashing',metal,center,y0-.048,.176,span+.12,.054,.275);
      sill.rotation.order='YXZ';
      sill.rotation.x=-.07;
      if(span>1.5) part('Del Rey · vertical glazing mullion',metal,center,(y0+y1)/2,.246,.050,y1-y0,.046);
    }
    if(face.open_stair) openStair(part,face.open_stair,length,elevation,(o)=>{ const [x,,z]=point(o,0,.9); return terrain.heightAt(x,z)-base; },metal);
    if(face.low_roof) {
      const {elevation_m,projection_m,start,end}=face.low_roof;
      const y=elevation(elevation_m);
      const canopy=part('Del Rey · folded metal canopy over the stair bay',greyRoof,
        (start+end)/2,y,projection_m/2,(end-start)*length,.225,projection_m+.11);
      canopy.rotation.order='YXZ';
      canopy.rotation.x=face.low_roof.pitch_rad;
      if (face.entry) {
        const {offset,width_m:width}=face.entry;
        const [x,,z]=point(offset,0,.68);
        const grade=terrain.heightAt(x,z)-base+.22;
        part('Del Rey · sheltered ground floor glazed door',shadeGlass,offset,grade+1.11,.20,width,2.22,.12);
        for(const shift of [-width/2,0,width/2]) {
          part('Del Rey · ground floor door jamb',metal,offset+shift/length,grade+1.11,.288,.053,2.24,.08);
        }
        part('Del Rey · ground floor door header',metal,offset,grade+2.23,.279,width+.13,.081,.08);
        part('Del Rey · sheltered recessed threshold',cream,offset,grade-.036,.34,width+.21,.07,.64);
      }
    }
  }
}

export function buildNorthBuilding(feature, layout, terrain, base, foundation, extrudeFootprint) {
  const group = new THREE.Group();
  group.name = `${feature.name} · northeast campus exterior`;
  const at = (absolute) => absolute - terrain.referenceElevation - base;
  const roof = at(layout.roof_elevation_m);
  const top = at(layout.highest_elevation_m);
  const outline = feature.footprint_xz_m;
  const accent = material(layout.accent_color);
  const classic = layout.kind === 'classic';
  const delRey = layout.kind === 'del-rey';
  // The updated pavilion has separate wing walls and a curved glazed band.
  const shellHeight = layout.roof_plane ? at(layout.roof_plane.glass_base_elevation_m) - .10 : roof;
  const solids = [extrudeFootprint(outline, feature.inner_rings_xz_m ?? [], shellHeight + foundation).translate(0, -foundation, 0)];

  const finish = { apron: accent, windows: glass, frames: windowFrame, ledges: cream };
  const layouts = Object.fromEntries(Object.keys(finish).map((key) => [key, []]));
  const matrix = new THREE.Object3D();
  function addFacade(ring, cap, windowRows, baseFloor, core = false) {
    const outward = Math.sign(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0));
    for (let i = 1; i < ring.length; i++) {
      const [[x, z], [u, v]] = ring.slice(i - 1, i + 1);
      const dx = u - x, dz = v - z;
      const length = Math.hypot(dx, dz);
      if (length < 0.65) continue;
      const whelan=layout.whelan_frontage;
      const front=whelan?.entry_wall_xz_m;
      const entrance=front && [[x,z],[u,v]].every((pt,j)=>Math.hypot(pt[0]-front[j][0],pt[1]-front[j][1])<.028);
      if (entrance || (!core && whelan?.observed_wing_faces.includes(i))) continue;
      const isTowerFace = layout.stair_tower_faces?.some(({ xz_m: [a,b] }) =>
        ((Math.hypot(x-a[0],z-a[1]) < .12 && Math.hypot(u-b[0],v-b[1]) < .12) ||
         (Math.hypot(x-b[0],z-b[1]) < .12 && Math.hypot(u-a[0],v-a[1]) < .12)));
      const ox = outward * dz / length;
      const oz = -outward * dx / length;
      const yaw = -Math.atan2(dz, dx);
      function add(kind, offset, height, width, rise, depth, jut) {
        matrix.position.set(x + dx * offset + ox * jut, height, z + dz * offset + oz * jut);
        matrix.rotation.y = yaw;
        matrix.scale.set(width, rise, depth);
        matrix.updateMatrix();
        layouts[kind].push(matrix.matrix.clone());
      }
      add('ledges', 0.5, cap - 0.04, length + 0.08, 0.20, classic ? 0.40 : 0.22, 0.05);
      if (length < 4.5 || isTowerFace) continue;
      if (core) add('apron', 0.5, (cap + baseFloor) / 2, length - 0.2, cap - baseFloor - 0.16, 0.065, 0.035);
      const bays = Math.max(1, Math.round(length / (classic ? 3.88 : 3.46)));
      const bayWidth = length / bays;
      for (let row = 0; row < windowRows; row++) {
        const band = baseFloor + (row + 0.51) * (cap - baseFloor - 0.20) / windowRows;
        const [h, w] = classic ? [1.67, Math.min(2.78, bayWidth * 0.72)] : [1.38, Math.min(1.90, bayWidth * 0.57)];
        if (!core) {
          add('apron', 0.5, band - 1.02, length - 0.04, classic ? 0.46 : 0.19, 0.078, 0.061);
          add('ledges', 0.5, band + 1.08, length - 0.055, 0.15, classic ? 0.28 : 0.10, 0.075);
        }
        for (let bay = 0; bay < bays; bay++) {
          const t = (bay + 0.5) / bays;
          const localGround = terrain.heightAt(x + dx * t, z + dz * t) - base;
          if (band - h / 2 < localGround + 0.34) continue;
          add('frames', t, band, w + 0.14, h + 0.12, 0.12, 0.092);
          add('windows', t, band, w, h, 0.065, 0.168);
          const seam = 0.58 * w / length;
          add('frames', t + seam * 0.5, band, 0.045, h, 0.029, 0.216);
          if (classic) add('frames', t - seam * 0.5, band, 0.046, h, 0.029, 0.216);
        }
      }
    }
  }

  if (classic || delRey) {
    addFacade(outline, roof, classic ? 3 : 4, 0);
    if(layout.stair_tower_faces) addDelReyStairTower(group,layout.stair_tower_faces,terrain,base,at);
    const core = layout.core_ring_xz_m;
    if (core) {
      const highWall = delRey ? top - 0.48 : top;
      solids.push(extrudeFootprint(core, [], highWall - roof + 0.025).translate(0, roof - 0.025, 0));
      addFacade(core, highWall, 1, roof, true);
      if (delRey) {
        const xs = core.map(([x]) => x), zs = core.map(([, z]) => z);
        const x = (Math.min(...xs) + Math.max(...xs)) / 2;
        const z = (Math.min(...zs) + Math.max(...zs)) / 2;
        for (const [dx, dz, tilt] of [[-2.15, -1.4, 0.11], [2.15, 1.6, -0.10]]) {
          const lid = component(group, box, greyRoof, x + dx, top - 0.39, z + dz, [5.05, 0.20, 5.54]);
          lid.rotation.x = tilt;
          lid.rotation.y = 0.22;
        }
      }
    }
  } else if (layout.roof_plane) {
    addFoundersPavilion(group, layout, at, foundation);
  } else {
    const [x, z] = layout.center_xz_m;
    const radius = layout.radius_m;
    const edge = at(layout.edge_elevation_m);
    const rise = top - edge;
    const profile = [[radius, 0], [radius * 0.92, 0.22], [radius * 0.76, rise * 0.37],
      [radius * 0.44, rise * 0.75], [0, rise]].map(([r, y]) => new THREE.Vector2(r, y));
    const lid = new THREE.LatheGeometry(profile, 28);
    component(group, lid, greyRoof, x, edge, z);
    const band = new THREE.TorusGeometry(radius - 0.08, 0.115, 7, 34).rotateX(-Math.PI / 2);
    component(group, band, cream, x, edge + 0.01, z);
    addFacade(outline, roof, 1, 0);
  }

  if (layout.whelan_frontage) buildWhelanFrontage(group,feature,layout.whelan_frontage,terrain,base);
  if (layout.entry) addNorthResidenceEntry(group, layout.entry, terrain, base, roof);
  for (const [kind, transforms] of Object.entries(layouts)) {
    if (!transforms.length) continue;
    const mesh = new THREE.InstancedMesh(box, finish[kind], transforms.length);
    mesh.name = kind;
    transforms.forEach((transform, index) => mesh.setMatrixAt(index, transform));
    mesh.castShadow = kind === 'ledges';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { geometry: mergeBuildingSolids(solids), group, top, color: layout.wall_color };
}

function lotSignTexture(letter) {
  const canvas = document.createElement('canvas');
  canvas.width = 82;
  canvas.height = 118;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e9e7dd';
  ctx.fillRect(0, 0, 82, 118);
  ctx.fillStyle = '#30383d';
  ctx.font = 'bold 63px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(letter, 41, 68);
  ctx.fillStyle = '#526a7a';
  ctx.fillRect(0, 76, 82, 42);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function buildNorthQuadGround(terrain, layout, signs, roadMarkings) {
  const group = new THREE.Group();
  group.name = 'North Quad · court paving, bike racks and outside seating';
  const paving = new THREE.MeshStandardMaterial({ color: 0xc1b9a7, roughness: 0.95, side: THREE.DoubleSide });
  const curbPaint = new THREE.MeshStandardMaterial({ color: 0xad5852, roughness: 0.96, side: THREE.DoubleSide });
  const rail = material(0x595e59, 0.64);
  const seats = material(0x3b5064, 0.86);
  const lowWall = material(0xaaa08d);
  const pole = new THREE.CylinderGeometry(0.030, 0.034, 2.15, 9);
  const turn = THREE.MathUtils.degToRad;

  function strip(positions, finish, parent) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  addNorthResidenceApproaches(group, terrain, layout.buildings);
  if (!layout.founders_approach) {
    const court = [];
    const { from_xz_m: a, to_xz_m: b, width_m: width, seating_xz_m: [cx, cz], bearing_degrees: bearing } = layout.founders_plaza;
    drapedStrip(court, a, b, width, terrain, 0.17);
    strip(court, paving, group);
    const seating = new THREE.Group();
    seating.position.set(cx, terrain.heightAt(cx, cz) + 0.19, cz);
    seating.rotation.y = Math.PI - turn(bearing);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.75;
      component(seating, box, lowWall, x, 0.17, 0, [0.70, 0.33, 0.71]);
      component(seating, box, seats, x, 0.34, 0, [0.66, 0.105, 0.64]);
      component(seating, box, seats, x, 0.59, -0.31, [0.66, 0.41, 0.135]);
    }
    group.add(seating);
  }

  const rack = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.25, 0, 0), new THREE.Vector3(-0.25, 0.60, 0),
    new THREE.Vector3(-0.13, 0.79, 0), new THREE.Vector3(0.13, 0.79, 0),
    new THREE.Vector3(0.25, 0.60, 0), new THREE.Vector3(0.25, 0, 0),
  ]), 16, 0.029, 6, false);
  for (const { origin_xz_m: [x, z], lengthwise_bearing_degrees: angle, count, step_m: pitch } of layout.racks) {
    for (let i = 0; i < count; i++) {
      const xx = x + i * pitch * Math.sin(turn(angle));
      const zz = z - i * pitch * Math.cos(turn(angle));
      component(group, rack, rail, xx, terrain.heightAt(xx, zz) + 0.15, zz).rotation.y = -turn(angle);
    }
  }

  const curb = [];
  for (const { from_xz_m: a, to_xz_m: b, width_m: width } of layout.curbs) drapedStrip(curb, a, b, width, terrain, 0.24);
  if (curb.length) strip(curb, curbPaint, roadMarkings);
  const plate = new THREE.PlaneGeometry(0.49, 0.65);
  for (const { label: letter, xz_m: [x, z], facing_degrees: bearing } of layout.lot_signs) {
    const y = terrain.heightAt(x, z);
    component(signs, pole, rail, x, y + 1.075, z);
    const front = new THREE.MeshStandardMaterial({ map: lotSignTexture(letter), roughness: 0.80 });
    const yaw = Math.PI - turn(bearing);
    component(signs, plate, front, x + Math.sin(yaw) * 0.04, y + 1.97, z + Math.cos(yaw) * 0.04).rotation.y = yaw;
    // Bare back, so the letter never shows mirrored
    const back = component(signs, plate, rail, x + Math.sin(yaw) * 0.035, y + 1.97, z + Math.cos(yaw) * 0.035);
    back.rotation.y = yaw + Math.PI;
    back.name = 'Lot letter sign · back';
  }
  return group;
}
