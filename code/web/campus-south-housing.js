import * as THREE from './vendor/three/three.module.min.js';
import { mergeBuildingSolids, triangulateElevatedRings } from './building-geometry.js?v=roof-hole-coverage';
import { drapedStrip } from './campus-terrain.js';
import { tintRing } from './campus-fields.js';
import { addTrees } from './landscape.js?v=street-survey-2';
import { signLettering } from './campus-sign-lettering.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildReferenceShots, sampleMappedWalk, WALK_SPEED } from './walk.js?v=reference-types';

const box = new THREE.BoxGeometry(1, 1, 1);
const mat = (color, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness });
const white = mat(0xe5dfd1);
const cream = mat(0xcac0a6);
const terracotta = mat(0xa2604e);
const roofWhite = mat(0xd5d2c8);
const roofTile = new THREE.MeshStandardMaterial({ color: 0xa96c53, roughness: .96, side: THREE.DoubleSide });
const stuccoShade = mat(0xcac4b4);
const salmon = mat(0xb36754);
const loftWall = mat(0xb79a62);
const canopyRed = mat(0xa85749);
const redFascia = new THREE.MeshStandardMaterial({ color:0xa56b53, roughness:.95, side:THREE.DoubleSide });
const fascia = new THREE.MeshStandardMaterial({ color:0xe5dfd1, roughness:.93, side:THREE.DoubleSide });
const canopyShape = new THREE.ConeGeometry(1.36,.29,8);
const canopyPole = new THREE.CylinderGeometry(.025,.030,2.14,8);
const dimGlass = mat(0x536270, .50);
dimGlass.userData.windowLight = true;
const storefrontGlass = dimGlass.clone();
storefrontGlass.userData.windowLight = 'evening';
const deepFrame = mat(0x373e3c, .68);
const roofPixels = new Uint8Array(32 * 32 * 4);
for (let y = 0; y < 32; y++) {
  for (let x = 0; x < 32; x++) {
    const corrugation = Math.sin(x * Math.PI / 16);
    const shade = Math.round(223 + corrugation * 20 - (y < 2 ? 32 : 0));
    roofPixels.set([shade, shade, shade, 255], (y * 32 + x) * 4);
  }
}
const tilePattern = new THREE.DataTexture(roofPixels, 32, 32, THREE.RGBAFormat);
tilePattern.colorSpace = THREE.SRGBColorSpace;
tilePattern.wrapS = tilePattern.wrapT = THREE.RepeatWrapping;
tilePattern.generateMipmaps = true;
tilePattern.minFilter = THREE.LinearMipmapLinearFilter;
tilePattern.magFilter = THREE.LinearFilter;
tilePattern.anisotropy = 4;
tilePattern.needsUpdate = true;
roofTile.map = tilePattern;
const glass = mat(0x54616b, 0.58);
glass.userData.windowLight = true;
const frame = mat(0x424f4e, 0.70);
const walkway = new THREE.MeshStandardMaterial({ color: 0xc7b9a2, roughness: 0.94, side: THREE.DoubleSide });
const courtBlue = new THREE.MeshStandardMaterial({ color: 0x5c89a4, roughness: 1, side: THREE.DoubleSide });
const courtRed = new THREE.MeshStandardMaterial({ color: 0xa96c62, roughness: 1, side: THREE.DoubleSide });
const paint = new THREE.MeshStandardMaterial({ color: 0xede8da, roughness: 0.95, side: THREE.DoubleSide });

function block(group, finish, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(box, finish);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function namedPlate(group, name, x, y, z, angle) {
  const texture = document.createElement('canvas');
  texture.width = 384;
  texture.height = 73;
  const ctx = texture.getContext('2d');
  ctx.fillStyle = '#d7c8ab';
  ctx.fillRect(0, 0, 384, 73);
  ctx.fillStyle = '#42352b';
  ctx.font = 'bold 33px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.toUpperCase(), 192, 38);
  const map = new THREE.CanvasTexture(texture);
  map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.06, 0.57),
    new THREE.MeshStandardMaterial({ map, roughness: 0.94 }));
  sign.position.set(x, y, z);
  sign.rotation.y = angle;
  group.add(sign);
}

function roofFace(group, name, rings, elevation, localY, finish, eave) {
  const lifted = rings.map((ring) => ring.map((point) => {
    const [x, y, z] = point.length === 3 ? point : [point[0], elevation, point[1]];
    return [x, localY(y), z];
  }));
  const face = strip(group, triangulateElevatedRings(lifted), finish, name);
  face.castShadow = true;
  if (finish.map) {
    const positions = face.geometry.attributes.position;
    const uv = new Float32Array(positions.count * 2);
    const high = lifted[0].reduce((a, b) => a[1] > b[1] ? a : b);
    const low = lifted[0].reduce((a, b) => a[1] < b[1] ? a : b);
    // Read the fall direction from the roof plane so barrel rows follow the slope.
    const first = lifted[0][0];
    const second = lifted[0].find(p => Math.hypot(p[0] - first[0], p[2] - first[2]) > .1);
    const flatEdge = lifted[0].find(p => Math.abs(p[1]-high[1]) < .002 && Math.hypot(p[0]-high[0],p[2]-high[2]) > .15);
    const span = flatEdge ? Math.hypot(flatEdge[0]-high[0],flatEdge[2]-high[2]) : Math.hypot(second[0]-first[0],second[2]-first[2]);
    const tx = flatEdge ? (flatEdge[0]-high[0])/span : (second[0]-first[0])/span;
    const tz = flatEdge ? (flatEdge[2]-high[2])/span : (second[2]-first[2])/span;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i) - low[0], z = positions.getZ(i) - low[2];
      uv[i * 2] = (x * tx + z * tz) / .62;
      uv[i * 2 + 1] = (z * tx - x * tz) / .44;
    }
    face.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  }
  const closures = [];
  const edges = [];
  for (const ring of lifted) {
    for (let i=1;i<ring.length;i++) {
      const [p,q]=[ring[i-1],ring[i]];
      const bottom=([x,,z])=>[x,localY(eave)-.025,z];
      closures.push(...p,...bottom(p),...q,...q,...bottom(p),...bottom(q));
      if (finish === roofTile) {
        const drip=([x,y,z])=>[x,y-.105,z];
        edges.push(...p,...drip(p),...q,...q,...drip(p),...drip(q));
      }
    }
  }
  strip(group,closures,fascia,`${name} · fascia and infill`);
  if (edges.length) strip(group,edges,redFascia,`${name} · terracotta drip edges`);
}

function detailedHannonRoof(layout, group, localY, foundation, extrudeFootprint) {
  const shells = [];
  for (const section of layout.roof_sections) {
    for (const [ring,...holes] of section.outline) {
      shells.push(extrudeFootprint(ring, holes, localY(section.eave_m) + foundation).translate(0,-foundation,0));
    }
    for (const rings of section.pitched) {
      roofFace(group, `Hannon · ${section.label} clay tile slopes`, rings, null, localY, roofTile, section.eave_m);
    }
    for (const rings of section.deck) {
      roofFace(group, `Hannon · ${section.label} light flat roof`, rings, section.deck_m, localY, roofWhite, section.eave_m);
    }
  }
  return mergeBuildingSolids(shells);
}

function openingHead(parent, x, y, z, width, arch, material) {
  const left = -width / 2, right = width / 2;
  const outline = new THREE.Shape();
  outline.moveTo(left, 0);
  outline.quadraticCurveTo(0, arch * 1.8, right, 0);
  outline.lineTo(right,arch + .29);
  outline.lineTo(left,arch + .29);
  outline.closePath();
  const lintel = new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.23,bevelEnabled:false,curveSegments:12}),material);
  lintel.name = 'Tenderich · shallow arch at courtyard entrance';
  lintel.rotation.y = Math.PI / 2;
  lintel.position.set(x,y,z);
  lintel.castShadow = lintel.receiveShadow = true;
  parent.add(lintel);
}

function tenderichEntrance(group, terrain, base, entrance) {
  const [x,z] = entrance.xz_m;
  const at = terrain.heightAt(x,z) - base;
  const panels = new THREE.Group();
  panels.name = 'Tenderich · salmon entrance bay and end piers';
  const faceWidth = 3.54;
  block(panels, salmon, x + .155, at + 2.81, z, .20, 5.62, faceWidth);
  block(panels, deepFrame, x + .27, at + 1.43, z, .127, 2.82, 2.12);
  block(panels, dimGlass, x + .35, at + 1.43, z, .064, 2.66, 1.99).name = 'Tenderich Apartments · entry doors';
  for (const dz of [-1.63,1.64]) block(panels,white,x+.34,at+2.5,z+dz,.52,5.0,.39);
  for (const dz of [-.32,.32]) block(panels,deepFrame,x+.395,at+1.37,z+dz,.042,2.62,.056);
  block(panels,deepFrame,x+.395,at+2.22,z,.046,.074,2.04);
  openingHead(panels,x+.27,at+4.04,z,3.1,.81,white);
  group.add(panels);
}

function loftEntrance(group, terrain, base, entrance) {
  const [x,z] = entrance.xz_m;
  const at = terrain.heightAt(x,z) - base;
  const entry = new THREE.Group();
  entry.name = 'Hannon Loft · tall lobby glazing and signed door';
  entry.position.set(x,at,z);
  entry.rotation.y = Math.PI - THREE.MathUtils.degToRad(entrance.heading_degrees);
  block(entry,loftWall,0,2.74,-.119,4.82,5.52,.24);
  const panes = [-1.42,-.47,.47,1.42];
  for (const [i,offset] of panes.entries()) {
    block(entry,deepFrame,offset,2.72,.035,.94,5.0,.07);
    block(entry,dimGlass,offset,1.18,.096,.84,2.27,.037).name = i === 1 || i === 2
      ? 'The Loft · entrance door' : 'The Loft · entrance sidelight';
    block(entry,glass,offset,3.25,.096,.84,1.64,.037);
    const top=1.26 - i * .22;
    block(entry,glass,offset,4.12+top*.5,.096,.85,top,.037);
  }
  block(entry,loftWall,0,2.32,.148,4.02,.30,.17);
  block(entry,loftWall,0,4.11,.148,4.03,.22,.15);
  if (typeof document !== 'undefined') {
    const name = signLettering('THE LOFT',1.73,.28,{color:'#e8e2c7'});
    name.position.set(0,2.40,.265);
    entry.add(name);
  }
  group.add(entry);
}

export function buildSouthHousingBuilding(feature, layout, terrain, base, foundation, extrudeFootprint) {
  const group = new THREE.Group();
  const outline = feature.footprint_xz_m;
  const holes = feature.inner_rings_xz_m ?? [];
  const localY = (absolute) => absolute - terrain.referenceElevation - base;
  const roof = localY(layout.roof_elevation_m);
  const top = localY(layout.highest_elevation_m);
  const ground = localY(layout.median_perimeter_ground_m);
  const hannon = layout.kind === 'hannon';
  const theLoft = layout.kind === 'loft';
  const tenderich = layout.kind === 'tenderich';
  const mckay = layout.kind === 'mckay';
  const cuts = new Map([white,cream,terracotta,glass,dimGlass,storefrontGlass,frame,deepFrame,roofWhite,stuccoShade,salmon,loftWall].map(finish=>[finish,[]]));
  const doorGlass = new Map([[dimGlass,[]],[storefrontGlass,[]]]);
  const pose = new THREE.Object3D();
  group.name = `${feature.name || layout.kind} · south campus exterior`;
  const geometry = layout.roof_sections
    ? detailedHannonRoof(layout,group,localY,foundation,extrudeFootprint)
    : mergeBuildingSolids([extrudeFootprint(outline, holes, roof + foundation).translate(0, -foundation, 0)]);

  for (const ring of [outline, ...holes]) {
    const orientation = Math.sign(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0))
      * (ring === outline ? 1 : -1);
    for (let i = 1; i < ring.length; i++) {
      const [x, z] = ring[i - 1];
      const [dx, dz] = [ring[i][0] - x, ring[i][1] - z];
      const span = Math.hypot(dx, dz);
      if (span < 0.2) continue;
      const normalX = orientation * dz / span;
      const normalZ = -orientation * dx / span;
      pose.rotation.y = -Math.atan2(dz, dx);
      function skin(finish, t, y, w, h, d, outset, transforms = cuts.get(finish)) {
        pose.position.set(x + dx * t + outset * normalX, y, z + dz * t + outset * normalZ);
        pose.scale.set(w, h, d);
        pose.updateMatrix();
        transforms.push(pose.matrix.clone());
      }
      if (!layout.roof_sections) {
        skin(theLoft ? terracotta : white, 0.5, (roof + top) / 2, span + 0.16, top - roof, theLoft ? .55 : .19, -.16);
        if (theLoft) skin(roofWhite, 0.5, roof + 0.06, span + 0.1, .12, .36, .05);
      }
      if (span < 4.5) continue;
      const n = Math.max(1, Math.round(span / (mckay ? 3.40 : hannon ? 3.6 : 4.75)));
      const bay = span / n;
      const reference = ground + (mckay ? 0.04 : 0.20);
      const xMid=x+dx*.5-normalX*.32, zMid=z+dz*.5-normalZ*.32;
      const section = layout.roof_sections?.find(({outline}) => outline.some(([boundary]) => {
        let contained = false;
        for (let edge=1;edge<boundary.length;edge++) {
          const [[x0,z0],[x1,z1]] = [boundary[edge-1],boundary[edge]];
          if ((z0>zMid)!==(z1>zMid) && xMid<x0+(x1-x0)*(zMid-z0)/(z1-z0)) contained=!contained;
        }
        return contained;
      }));
      const wallTop = section ? localY(section.eave_m)+.30 : roof;
      const rise = (wallTop - reference) / layout.storeys;
      const frontage = ring === outline ? layout.courtyard_fronts?.[i - 1] : null;
      const gallery = hannon && layout.gallery_segments?.includes(i - 1);
      const courtElevation = tenderich && i - 1 === 6;
      if (gallery) {
        for (let floor = 1; floor < layout.storeys; floor++) {
          const y = reference + floor * rise;
          skin(white, .5, y - .10, span, .25, 1.59, .78);
          skin(cream, .5, y + .045, span, .077, .24, 1.51);
          for (const lift of [.35, .68, 1.02]) skin(deepFrame, .5, y + lift, span, .037, .059, 1.53);
        }
      } else if (mckay) {
        for (let floor = 1; floor <= layout.storeys; floor++) {
          const line = reference + floor * rise;
          skin(white, .5, line - .11, span, .37, .24, .154);
          skin(stuccoShade, .5, line - .42, span, .11, .14, .108);
        }
      }
      for (let unit = 0; unit < n; unit++) {
        const t = (unit + 0.5) / n;
        const soil = terrain.heightAt(x + dx * t, z + dz * t) - base;
        if (mckay) {
          skin(white, (unit + .965) / n, (roof + soil) / 2, .275, roof - soil, .37, .115);
        }
        if (gallery) {
          const braceY = Math.min(wallTop - .12, reference + 2 * rise + 1.35);
          skin(unit % 2 === 0 ? cream : deepFrame, t, (braceY + soil) / 2,
            unit % 2 === 0 ? .34 : .078, braceY - soil - .035, unit % 2 === 0 ? .44 : .091, 1.48);
        }
        if (courtElevation && unit % 3 === 0) {
          const entranceHeight = Math.min(6.52, roof - soil - .15);
          skin(salmon, t, soil + entranceHeight / 2, bay * .91, entranceHeight, .24, .162);
          for (const side of [-1,1]) {
            skin(cream, t + side * .44 / n, soil + entranceHeight / 2,
              .275, entranceHeight, .42, .335);
          }
        }
        for (let floor = 0; floor < layout.storeys; floor++) {
          if (floor === 0 && frontage) {
            const sill = terrain.heightAt(x + dx*t + normalX*.45, z + dz*t + normalZ*.45) - base + .22;
            const w = bay - .28;
            const h = Math.max(2.34, reference + rise - sill - .25);
            const leaf = frontage.door_bays.includes(unit);
            skin(deepFrame,t,sill+h/2,w,h,.14,.19);
            const finish = frontage.use === 'café and adjacent lobby' ? storefrontGlass : dimGlass;
            skin(finish,t,sill+h/2,w-.085,h-.095,.058,.281,leaf ? doorGlass.get(finish) : cuts.get(finish));
            skin(frame,t,sill+h-.031,w,.062,.051,.323);
            skin(frame,t,sill+h-.48,w,.048,.050,.32);
            skin(frame,t,sill+.060,w,.122,.050,.32);
            const partitions = leaf ? [-.91, 0, .91] : [-w/4, w/4];
            for (const u of partitions) skin(frame,t+u/span,sill+h/2,.058,h,.050,.329);
            if (leaf) {
              for (const u of [-.13,.13]) skin(cream,t+u/span,sill+1.06,.031,.29,.059,.373);
              skin(white,t,sill-.026,w,.054,.33,.34);
            } else {
              skin(frame,t,sill+.87,w,.039,.040,.32);
            }
            continue;
          }
          const w = Math.min(bay * (mckay ? .87 : .61), mckay ? 2.89 : 1.94);
          const h = mckay ? 1.56 : 1.42;
          const y = reference + rise * (floor + .53);
          if (y - h / 2 < soil + .09) continue;
          const offset = courtElevation && unit % 3 === 0 ? .30 : .17;
          skin(mckay ? white : frame, t, y, w + .145, h + .15, .19, offset);
          skin(floor % 2 ? glass : dimGlass, t, y, w, h, .07, offset + .11);
          skin(stuccoShade,t,y - h/2 - .071,w + .14,.075,.18,offset + .10);
          for (const split of mckay ? [-.32,-.02,.28] : [.08]) {
            skin(mckay ? white : deepFrame, t + w * split / span, y, .047, h, .038, offset + .16);
          }
          if (mckay) skin(cream,t,y + h * .25,w,.035,.036,offset + .16);
        }
      }
    }
  }
  for (const [finish, transforms] of cuts) {
    if (!transforms.length) continue;
    const surfaces = new THREE.InstancedMesh(box, finish, transforms.length);
    transforms.forEach((t, i) => surfaces.setMatrixAt(i, t));
    const role = finish.userData.windowLight ? 'windows' : 'façade details';
    surfaces.name = `${feature.name ?? layout.kind} · ${role}`;
    surfaces.receiveShadow = true;
    surfaces.castShadow = finish === white || finish === terracotta;
    group.add(surfaces);
  }
  for (const [finish, transforms] of doorGlass) {
    if (!transforms.length) continue;
    const doors = new THREE.InstancedMesh(box,finish,transforms.length);
    transforms.forEach((transform,index) => doors.setMatrixAt(index,transform));
    doors.name = 'McKay Hall · courtyard entry doors and sidelights';
    doors.receiveShadow = true;
    group.add(doors);
  }
  if (mckay && typeof document !== 'undefined') namedPlate(group, 'McKay Hall', -311.3, ground + 5.6, 110.60, Math.PI);
  if (tenderich && layout.entrance) tenderichEntrance(group,terrain,base,layout.entrance);
  if (theLoft && layout.entrance) loftEntrance(group,terrain,base,layout.entrance);
  if (layout.gable_sign && typeof document !== 'undefined') {
    const { xz_m:[x,z], heading_degrees:heading, height_m:height, lines }=layout.gable_sign;
    const sign=signLettering(lines,3.45,.71,{color:'#535043'});
    sign.name='Hannon Apartments · Eugenie B. Hannon lettering';
    sign.position.set(x,terrain.heightAt(x,z)-base+height,z);
    sign.rotation.y=Math.PI-THREE.MathUtils.degToRad(heading);
    group.add(sign);
  }
  const measuredRidge = layout.roof_sections?.flatMap(({ pitched }) =>
    pitched.flat(2).map(([,elevation])=>localY(elevation)));
  return { geometry, group, top: measuredRidge ? Math.max(top,...measuredRidge) : top, color: theLoft ? 0xc4ab71 : hannon ? 0xe7dfc8 : 0xe7e0cf };
}

function strip(group, positions, finish, name) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, finish);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function addMcKayQuadWalk(data, layout) {
  if (!layout || data.highways.some(({id}) => id === layout.path.id)) return;
  const { path, endpoint } = layout;
  const connected = data.highways.some((way) => way.pedestrian_candidate && way.osm_node_ids.includes(path.nodes[0]));
  if (!connected) return;
  data.highways.push({
    id: path.id, name: path.label, highway: 'footway', surface: 'concrete',
    centerline_xz_m: path.points, osm_node_ids: path.nodes, width: String(path.width_m),
    pedestrian_candidate: true, vehicle_candidate: false, reference_alignment: true, source_ids: layout.source_ids,
  });
  data.route_endpoints.walk.push(endpoint);
}

function raisedPlanter(group, points, terrain, color, border, height) {
  const soil = tintRing(points,[],terrain,height,color,'McKay Quad · raised planting beds');
  group.add(soil);
  const rims = [];
  for (let i=0;i<points.length;i++) {
    const a=points[i], b=points[(i+1)%points.length];
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const body=block(group,border,(a[0]+b[0])/2,(terrain.heightAt(...a)+terrain.heightAt(...b))/2+height*.43,
      (a[1]+b[1])/2,Math.hypot(dx,dz)+.03,height,.30);
    body.name='McKay Quad · continuous concrete planter rim';
    body.rotation.y=-Math.atan2(dz,dx);
    drapedStrip(rims,a,b,.32,terrain,height+.035);
  }
  strip(group,rims,border,'McKay Quad · planter coping');
}

function southQuadGround(group, terrain, layout) {
  const paving = groundMaterial('concrete',0xcbc3b0);
  const grass = groundMaterial('grass',0x82965f);
  const planted = groundMaterial('grass',0x637c48);
  const planting = new THREE.MeshStandardMaterial({ color:0x778b58,roughness:.98 });
  for (const [rings, finish, lift, name] of [
    [layout.paved_xz_m, paving, .223,'McKay Quad · permanent concrete apron'],
    [layout.lawn_xz_m, grass, .111,'McKay Quad · street-side and courtyard lawns'],
  ]) {
    for (const ring of rings) {
      const patch=tintRing(ring,[],terrain,lift,finish,name);
      if (finish===paving) patch.userData.gradeSupport=true;
      setGroundUV(patch.geometry);
      group.add(patch);
    }
  }
  if (layout.curb_xz_m) {
    const curb = [], edge = [];
    const points = layout.curb_xz_m;
    for (let i=1;i<points.length;i++) {
      const a = points[i-1], b = points[i];
      drapedStrip(curb,a,b,.166,terrain,.218);
      const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
      const offset = ([x,z]) => [x+(b[1]-a[1])*.08/length,z-(b[0]-a[0])*.08/length];
      const [u,v] = [offset(a),offset(b)];
      const y = terrain.heightAt(...u), top = terrain.heightAt(...v);
      edge.push(u[0],y+.113,u[1],v[0],top+.113,v[1],u[0],y+.217,u[1],
        v[0],top+.113,v[1],v[0],top+.217,v[1],u[0],y+.217,u[1]);
    }
    const red = new THREE.MeshStandardMaterial({color:0xa65849,roughness:.95,side:THREE.DoubleSide});
    strip(group,curb,red,'McKay Quad · red curb cap');
    strip(group,edge,red,'McKay Quad · painted curb face');
  }
  for (const ring of layout.planters_xz_m) raisedPlanter(group,ring,terrain,planted,cream,.33);
  const trees=layout.trees_xz_m.map(([x,z,height,radius])=>({
    xz_m:[x,z],height_m:height,radius_m:radius,form:'broadleaf',ground_m:terrain.heightAt(x,z),
  }));
  addTrees(group, trees,planting);
  for (const [x,z] of layout.patio_shades_xz_m) {
    const y=terrain.heightAt(x,z)+.21;
    const umbrella=new THREE.Mesh(canopyShape,canopyRed);
    umbrella.name='McKay Quad · red patio umbrellas';
    umbrella.position.set(x,y+2.18,z);
    umbrella.castShadow=true;
    const pole=new THREE.Mesh(canopyPole,deepFrame);
    pole.position.set(x,y+1.07,z);
    pole.castShadow=true;
    group.add(umbrella,pole);
  }
}

export function buildSouthHousingGround(data, terrain, layout) {
  const group = new THREE.Group();
  group.name = 'Hughes Terrace paths, sports court and residence furniture';
  if (layout.mckay_quad) southQuadGround(group,terrain,layout.mckay_quad);
  if (layout.hannon_apron) {
    const soil = groundMaterial('soil',0x817a61);
    const curb = groundMaterial('concrete',0xbfb49f);
    const apron = layout.hannon_apron;
    for (const ring of apron.plantings_xz_m) {
      const bed=tintRing(ring,[],terrain,.179,soil,'Hannon Apartments · planted south edge');
      setGroundUV(bed.geometry);
      group.add(bed);
    }
    const walk=[];
    for (const [a,b,width] of apron.connectors) {
      // Hannon's middle connector overlaps the north Lot A asphalt. Grade
      // its final section down to the finish, preserving the mapped footprint.
      if (Math.hypot(b[0]+284.65,b[1]-229.08)>.01) {
        drapedStrip(walk,a,b,width,terrain,.212);
        continue;
      }
      const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
      const toe = a.map((v,i) => THREE.MathUtils.lerp(v,b[i],1-.6/length));
      drapedStrip(walk,a,toe,width,terrain,.212);
      // Only the last 60 cm sit fully inside the parking footprint.
      const vertices = [];
      drapedStrip(vertices,toe,b,width,terrain,t => .212-.032*t);
      const transition = strip(group,vertices,curb,'Hannon · Lot A graded connector');
      setGroundUV(transition.geometry);
      transition.userData.gradeSupport = transition.userData.walkFinish = true;
    }
    const paving = strip(group,walk,curb,'Hannon and Tenderich · south approach slabs');
    setGroundUV(paving.geometry);
    const marks=[];
    for (const [start,end,z] of apron.stall_rows) {
      const n=Math.floor((end-start)/2.75);
      for (let i=0;i<=n;i++) {
        const x=THREE.MathUtils.lerp(start,end,i/n);
        drapedStrip(marks,[x,z],[x-.21,z+3.93],.092,terrain,.232);
      }
    }
    strip(group,marks,paint,'Lot A northern edge · apartment-side parking stripes');
    addTrees(group,apron.trees_xz_m.map(([x,z,height,radius])=>({
      xz_m:[x,z],ground_m:terrain.heightAt(x,z),height_m:height,radius_m:radius,form:'broadleaf',
    })),mat(0x778652));
  }
  const rail = new THREE.TorusGeometry(0.38, 0.028, 7, 20, Math.PI);
  const positions = [];
  for (const { from_xz_m: a, to_xz_m: b, width_m: w } of layout.paved_connectors) drapedStrip(positions, a, b, w, terrain, 0.142);
  strip(group, positions, walkway, 'Hughes Terrace and residence approach paving');
  for (const [x, z] of layout.bikes_xz_m) {
    const rack = new THREE.Mesh(rail, frame);
    rack.position.set(x, terrain.heightAt(x, z) + 0.16, z);
    rack.castShadow = true;
    group.add(rack);
  }
  for (const [x, z] of layout.benches_xz_m) {
    const floor = terrain.heightAt(x, z);
    block(group, cream, x, floor + 0.53, z, 1.65, 0.095, 0.41);
    for (const side of [-0.53, 0.53]) block(group, frame, x + side, floor + 0.30, z, 0.09, 0.47, 0.32);
  }
  const court = data.land_surfaces.find(({ id }) => id === layout.basketball_id);
  if (!court) return group;
  const [[x, z], [ex, ez], [, southZ]] = court.footprint_xz_m;
  const cx = (x + ex) / 2;
  const width = ex - x;
  const colored = [];
  drapedStrip(colored, [cx, ez], [cx, southZ], width, terrain, 0.18);
  strip(group, colored, courtBlue, 'Tenderich Basketball Court · blue playing surface');
  const lanes = [];
  const markings = [];
  drapedStrip(lanes, [cx, z + 0.46], [cx, z + 4.7], 3.0, terrain, 0.205);
  drapedStrip(lanes, [cx, southZ - 4.3], [cx, southZ - 0.45], 3.0, terrain, 0.205);
  const inset = court.footprint_xz_m.map(([x, z]) => [THREE.MathUtils.lerp(x, cx, 0.067), THREE.MathUtils.lerp(z, (ez + southZ) / 2, 0.053)]);
  for (let i = 1; i < inset.length; i++) drapedStrip(markings, inset[i - 1], inset[i], 0.095, terrain, 0.225);
  drapedStrip(markings, [x + 0.30, (z + southZ) / 2], [ex - 0.30, (z + southZ) / 2], 0.085, terrain, 0.225);
  for (const [origin,side] of [[z+1.07,1],[southZ-1.07,-1]]) {
    const restricted = Array.from({length:25},(_,i)=>{
      const angle=i*Math.PI/24;
      return [cx+2.98*Math.cos(angle),origin+side*2.98*Math.sin(angle)];
    });
    for (let i=1;i<restricted.length;i++) drapedStrip(markings,restricted[i-1],restricted[i],.068,terrain,.226);
  }
  const ring=Array.from({length:32},(_,i)=>[cx+1.21*Math.cos(i*Math.PI/16),(z+southZ)/2+1.21*Math.sin(i*Math.PI/16)]);
  for (let i=0;i<ring.length;i++) drapedStrip(markings,ring[i],ring[(i+1)%ring.length],.068,terrain,.226);
  strip(group, lanes, courtRed, 'Basketball keys');
  strip(group, markings, paint, 'Basketball boundary and center marks');
  const hoop = new THREE.TorusGeometry(0.224, 0.021, 7, 20).rotateX(-Math.PI / 2);
  for (const end of [z + 0.44, southZ - 0.40]) {
    const facing = end < (z + southZ) / 2 ? 1 : -1;
    const ground = terrain.heightAt(cx, end);
    block(group, frame, cx, ground + 1.71, end, 0.11, 3.38, 0.11);
    block(group, white, cx, ground + 3.26, end + facing * 0.35, 1.56, 0.83, 0.08);
    const rim = new THREE.Mesh(hoop, terracotta);
    rim.position.set(cx, ground + 3.06, end + facing * 0.60);
    group.add(rim);
  }
  return group;
}

export function buildSouthHousingWalk(mappedRoute, terrain, references) {
  const surface = (_way, x, z) => terrain.heightAt(x, z) + 0.18;
  const { length, at } = sampleMappedWalk(mappedRoute, surface);
  const position = new THREE.Vector3();
  return {
    points: mappedRoute.points.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z), z)),
    length, at, duration: length / WALK_SPEED,
    shots: buildReferenceShots(references, 'south', surface),
    stageAt(metres) {
      if (metres >= length - 0.10) return 'Hannon Apartments · Lot A approach';
      const { x, z } = at(metres, position);
      if (z < 102) return 'Alumni Mall · toward Ignatian Circle';
      if (z < 136 && x < -236) return 'Hughes Terrace · approach by McKay Hall';
      if (z < 216) return 'Hannon Field · west-side walk';
      return 'Hannon Apartments · south outdoor path';
    },
  };
}
