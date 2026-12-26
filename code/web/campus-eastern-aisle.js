import { registerStopLine } from './campus-transport.js';
import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { roadText, stallMark } from './daum-approach.js?v=b7a';
import { addTrees } from './landscape.js?v=b7a';
import { signLettering } from './campus-sign-lettering.js';

const meshColor = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.94, side: THREE.DoubleSide });
const white = meshColor(0xf0ece0);
const gray = meshColor(0x5e6361);
const blue = meshColor(0x44668f);
const metal = meshColor(0x858a83);
const red = meshColor(0x9b4a43);
const buffBlock = meshColor(0xb1a486);
const yardWhite = meshColor(0xd3d0c6);
const panelGray = meshColor(0x929b96);
const weatherLine = meshColor(0x8b8268);
const blackMark = meshColor(0x6e695f);
const stone = meshColor(0xc0b8a7);
const leaf = meshColor(0x717e56);
const wallRib = meshColor(0xb8bdb5);
const box = new THREE.BoxGeometry(1, 1, 1);
const beamAxis = new THREE.Vector3(1, 0, 0);
const ASPHALT_LIFT = 0.18;
const PAINT_LIFT = 0.212;
const SHARED_NODE = 6908009751;

function boundsRing([a,b,c,d]) {
  return [[a,b],[c,b],[c,d],[a,d],[a,b]];
}

function part(group, name, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(box, material);
  mesh.name = name;
  mesh.position.set(x,y,z);
  mesh.scale.set(width,height,depth);
  mesh.castShadow = height > 0.14;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function beam(group, name, material, a, b, height, width) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
  const delta = q.clone().sub(p);
  const mid = p.lerp(q, 0.5);
  const mesh = part(group,name,material,mid.x,mid.y,mid.z,delta.length(),height,width);
  mesh.quaternion.setFromUnitVectors(beamAxis,delta.normalize());
  return mesh;
}

function uvSurface(parent, name, ring, terrain, elevation, material) {
  const mesh = tintRing(ring,[],terrain,elevation,material,name);
  if (material.map) setGroundUV(mesh.geometry);
  parent.add(mesh);
  return mesh;
}

function marking(parent,name,positions,material) {
  if (!positions.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function pointAt(a,b,t) {
  return [THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t)];
}

function pavementProfile(profile,z) {
  let band = profile.findIndex(point => point[0] >= z);
  band = band < 0 ? profile.length - 1 : Math.max(1,band);
  const [start,x0,y0] = profile[band - 1], [stop,x1,y1] = profile[band];
  const t = THREE.MathUtils.clamp((z - start)/(stop - start),0,1);
  return [THREE.MathUtils.lerp(x0,x1,t),THREE.MathUtils.lerp(y0,y1,t)];
}

export function gradeEastAnnexAisle(layout, reference) {
  if (!layout) return null;
  return (x,z,ground) => {
    if (z < -139 || z > -17.7 || x < 51.8 || x > 70.5) return ground;
    const [center,elevation] = pavementProfile(layout.corridor_profile,z);
    const lateral = x - center;
    const blend = (1 - THREE.MathUtils.smoothstep(Math.abs(lateral),3.28,6.95))
      * THREE.MathUtils.smoothstep(z,-139,-133) * (1 - THREE.MathUtils.smoothstep(z,-26.2,-17.7));
    const level = elevation - reference - lateral * 0.012 - ASPHALT_LIFT;
    return THREE.MathUtils.lerp(ground, level, blend);
  };
}

export function addEastAnnexAisleEndpoint(data, layout) {
  if (!layout || !data.route_endpoints?.walk) return;
  const endpoints = data.route_endpoints.walk;
  if (!endpoints.some(({ id }) => id === 'east-annex-aisle')) {
    endpoints.push({ id:'east-annex-aisle', label:'East Annexes · North Hall parking aisle', node:SHARED_NODE });
  }
}

function parkingRows(group, marks, terrain, layout) {
  const stripes = [], muted = [];
  for (const { end_x: far, mouth_x: near, intervals, compact, wheel_stop: stops } of layout.rows) {
    for (const [start, end, count] of intervals) {
      const bayWidth = (end - start)/count;
      for (let i = 0; i <= count; i++) {
        const z = start + i*bayWidth;
        const paint = compact ? muted : stripes;
        for (const delta of [-0.078,0.078]) drapedStrip(paint,[far,z+delta],[near,z+delta],0.066,terrain,PAINT_LIFT,.01,true);
        if (i === count) continue;
        const center = z + bayWidth / 2;
        if (stops) {
          const x = far + Math.sign(near-far) * .29;
          const y = terrain.heightAt(x,center) + ASPHALT_LIFT;
          part(group,'East Annexes · precast parking wheel stop',stone,x,y+.049,center,0.207,0.098,1.57);
          part(group,'East Annexes · sloped wheel stop top',stone,x,y+.102,center,0.132,0.048,1.49);
        }
        if (compact) roadText(marks,terrain,'COMPACT',near+0.19,center,Math.PI / 2,1.10,0.32);
      }
    }
  }
  marking(marks,'East Annexes · white double parking lines',stripes,white);
  marking(marks,'Daum Annex · compact parking line pairs',muted,white);
}

function parkingHatch(parent, item, terrain) {
  const points = [];
  const border = item.ring;
  for (let i=0;i<border.length;i++) {
    drapedStrip(points,border[i],border[(i+1)%border.length],0.082,terrain,PAINT_LIFT);
  }
  const [dx,dz] = [Math.cos(item.angle),Math.sin(item.angle)];
  const profile = border.map(([x,z]) => -dz*x+dx*z);
  const start = Math.min(...profile), end = Math.max(...profile);
  for (let s = start + .44; s < end - .14; s += .56) {
    const intersections=[];
    for (let i=0;i<border.length;i++) {
      const next=(i+1)%border.length;
      if ((profile[i] > s) === (profile[next] > s)) continue;
      const t = (s-profile[i])/(profile[next]-profile[i]);
      intersections.push(pointAt(border[i],border[next],t));
    }
    if (intersections.length===2) drapedStrip(points,...intersections,0.064,terrain,PAINT_LIFT + 0.004);
  }
  marking(parent,item.blue ? 'East Annexes · blue striped access aisle' : 'East Annexes · white hatched clear area',
    points,item.blue ? blue : white);
}

function parkingAccess(parent, marks, signs, terrain, layout) {
  for (const entry of layout.accessible) {
    const border = boundsRing(entry.bounds), lines = [];
    for (let i=1;i<border.length;i++) drapedStrip(lines,border[i-1],border[i],0.074,terrain,PAINT_LIFT);
    marking(marks,'East Annexes · accessible stall perimeter',lines,blue);
    stallMark(marks,terrain,entry.icon,Math.PI/2);
    const [x,z] = entry.sign;
    const y = terrain.heightAt(x,z) + ASPHALT_LIFT;
    part(signs,'East Annexes · accessible parking sign post',metal,x,y+0.79,z,0.048,1.58,0.048);
    const plaque = part(signs,'East Annexes · blue accessible plaque',blue,x,y+1.50,z,0.03,0.34,0.23);
    if (typeof document !== 'undefined') {
      const symbol=signLettering('♿',0.19,0.26,{color:'#fffafa'});
      symbol.rotation.y = THREE.MathUtils.degToRad(entry.heading_degrees);
      symbol.position.set(x+.023,plaque.position.y,z);
      signs.add(symbol);
    }
    part(parent,'East Annexes · accessible wheel stop',stone,x+.5,y+.07,z+.64,.21,.14,1.47);
  }
  for (const item of layout.hatching) parkingHatch(marks,item,terrain);
  for (const [i, { line, text_xz_m: [x, z], heading_degrees: heading }] of layout.stops.entries()) {
    const paint = [];
    drapedStrip(paint,...line,0.25,terrain,PAINT_LIFT);
    const bar = marking(marks, 'Lot F north · observed northbound stop line', paint, white);
    registerStopLine(bar, { id: `lot-f-north-${i + 1}`, line, width_m: .25, source_ids: layout.source_ids });
    roadText(marks,terrain,'STOP',x,z,THREE.MathUtils.degToRad(heading),2.14,1.01);
  }
}

function entryRamp(parent,terrain,record) {
  const start = terrain.heightAt(...record.from) + ASPHALT_LIFT;
  const top = record.end_elevation_m - terrain.referenceElevation;
  const run = new THREE.Vector2(record.to[0]-record.from[0],record.to[1]-record.from[1]);
  const metres = run.length();
  const tangent = run.normalize();
  const normal = new THREE.Vector2(-tangent.y,tangent.x);
  const point = (t,side,lift) => {
    const [x,z]=pointAt(record.from,record.to,t);
    return [x+normal.x*side,THREE.MathUtils.lerp(start,top,t)+lift,z+normal.y*side];
  };
  const edge = record.width_m / 2;
  const slab = [];
  for (const [a,b] of [[-edge,edge],[edge,-edge]]) {
    const A=point(0,a,0), B=point(1,a,0), C=point(0,b,0), D=point(1,b,0);
    const E=point(0,a,-.12), F=point(1,a,-.12);
    slab.push(...A,...B,...C,...C,...B,...D,...A,...E,...B,...B,...E,...F);
  }
  marking(parent,record.name,slab,stone);
  const level = { heightAt:()=>top };
  uvSurface(parent,record.name+' landing',boundsRing(record.landing),level,0.005,stone);
  for (const side of record.rail_sides) {
    const offset = (edge-.055)*side;
    for (const height of [.58,.95]) {
      beam(parent,record.name+' · slope handrail',gray,point(.045,offset,height),point(1,offset,height),.043,.046);
    }
    const posts = Math.ceil(metres/1.62);
    for (let i=0;i<=posts;i++) {
      const t = .05+.95*i/posts;
      const [x,y,z]=point(t,offset,.47);
      part(parent,record.name+' · handrail post',gray,x,y,z,.047,.94,.051);
    }
  }
}

function redCurb(parent, marks, terrain, layout) {
  for (const { line, height_m: height, text_xz_m: text, rotation_degrees: angle } of layout.red_curbs) {
    for (let i=1;i<line.length;i++) {
      const a = line[i-1], b = line[i], steps = Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));
      for (let j=0;j<steps;j++) {
        const p=pointAt(a,b,j/steps), q=pointAt(a,b,(j+1)/steps);
        const lift = ASPHALT_LIFT + height/2;
        beam(parent,'East Annexes · raised red fire curb',red,
          [p[0],terrain.heightAt(...p)+lift,p[1]],[q[0],terrain.heightAt(...q)+lift,q[1]],height,.15);
      }
    }
    if (text) roadText(marks,terrain,'NO PARKING  FIRE LANE',...text,THREE.MathUtils.degToRad(angle),6.4,.29);
  }
}

export function chainLinkFinish() {
  if (typeof document === 'undefined') return metal;
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=32;
  const ctx=canvas.getContext('2d');
  ctx.strokeStyle='#727b77';
  ctx.lineWidth=2.2;
  for (const incline of [-1,1]) {
    for (const shift of [-32,0,32]) {
      ctx.beginPath();
      ctx.moveTo(shift,incline === 1 ? 0 : 32);
      ctx.lineTo(shift+32,incline === 1 ? 32 : 0);
      ctx.stroke();
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ color:0xd2d7cc,map,alphaTest:0.37,side:THREE.DoubleSide,roughness:.85 });
}

function boundary(group,terrain,layout) {
  const screen=chainLinkFinish();
  for (const {line, style, height_m: height} of layout.walls) {
    for (let i=1;i<line.length;i++) {
      const [a,b]=line.slice(i-1,i+1);
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const count=Math.ceil(length/2.85);
      for (let n=0;n<count;n++) {
        const p=pointAt(a,b,n/count),q=pointAt(a,b,(n+1)/count);
        const start=terrain.heightAt(...p), end=terrain.heightAt(...q);
        const low=style === 'block-and-screen' ? height-.78 : height;
        if (style !== 'screen') {
          const tone=style === 'solid' ? panelGray : buffBlock;
          beam(group,'East Annexes · permanent boundary wall',tone,[p[0],start+low/2,p[1]],
            [q[0],end+low/2,q[1]],low,.17);
          for (let h=.215; h<low; h+=.218) {
            if (style==='solid') break;
            beam(group,'East Annexes · masonry bed joint',weatherLine,[p[0]-.088,start+h,p[1]],
              [q[0]-.088,end+h,q[1]],.024,.022);
          }
        }
        if (style==='screen' || style==='block-and-screen') {
          const rise = style==='screen' ? height : height-low;
          const mid=pointAt(p,q,.5), depth=Math.hypot(q[0]-p[0],q[1]-p[1]);
          const mesh=new THREE.Mesh(new THREE.PlaneGeometry(depth,rise),screen);
          if (screen.map) {
            const uv=mesh.geometry.attributes.uv;
            for(let j=0;j<uv.count;j++) uv.setXY(j,uv.getX(j)*depth*6.25,uv.getY(j)*rise*6.25);
          }
          mesh.name='East Annexes · mesh screening';
          mesh.rotation.y=-Math.atan2(q[1]-p[1],q[0]-p[0]);
          mesh.position.set(mid[0],(start+end)/2+height-rise/2,mid[1]);
          group.add(mesh);
          part(group,'East Annexes · fence post',metal,p[0],start+height/2,p[1],.081,height+.063,.083);
        }
      }
    }
  }
  const {bounds,height_m:height}=layout.equipment_screen;
  const ring=boundsRing(bounds);
  for(let i=1;i<ring.length;i++) {
    const a=ring[i-1],b=ring[i];
    const y=terrain.heightAt(...a)+height/2;
    const z=terrain.heightAt(...b)+height/2;
    beam(group,'North Hall · white wall round the pump yard',yardWhite,[a[0],y,a[1]],[b[0],z,b[1]],height,.14);
  }
}

export function buildEastAnnexAisle(terrain,layout,marks,signs,vegetation) {
  const group=new THREE.Group();
  group.name='East Annexes · textured asphalt, parking and edge structures';
  uvSurface(group,'East Annexes · full-width asphalt apron',layout.paved_ring_xz_m,terrain,ASPHALT_LIFT,
    groundMaterial('asphalt',0x878075));
  const sealed=[];
  for(let i=1;i<layout.joint_line_xz_m.length;i++) {
    drapedStrip(sealed,layout.joint_line_xz_m[i-1],layout.joint_line_xz_m[i],i%3===1?.18:.10,terrain,.197);
  }
  marking(group,'East Annexes · repaired asphalt seam',sealed,blackMark);
  boundary(group,terrain,layout);
  parkingRows(group,marks,terrain,layout);
  parkingAccess(group,marks,signs,terrain,layout);
  redCurb(group,marks,terrain,layout);
  for (const ramp of layout.entry_ramps) entryRamp(group,terrain,ramp);

  const soil = groundMaterial('soil',0x86795f);
  for (const ring of layout.tree_beds) {
    uvSurface(vegetation,'East Annexes · planted verges',ring,terrain,.195,soil);
  }
  addTrees(vegetation,layout.trees.map(([x,z,h,radius,form]) => ({
    xz_m:[x,z],height_m:h,radius_m:radius,form,ground_m:terrain.heightAt(x,z),
  })),leaf);
  return group;
}

export function finishSouthHallFrontage(group, spec, elevation, ground, top) {
  const x=spec.east_face_x_m;
  const [first,last]=spec.east_face_z_range_m;
  const skirt=ground(x,(first+last)/2)+.25;
  const stay=spec.door_z_m;
  const doorSill=elevation(spec.door_lower_extent_m);
  for (let z = first + .12; z < last - .18; z += .32) {
    if (Math.abs(z-stay) < .61) continue;
    part(group,'South Hall · vertical ribs on aisle wall',wallRib,x+.071,(skirt+top)/2,z,.086,top-skirt-.18,.043);
  }
  part(group,'South Hall · concrete foundation edge',stone,x+.043,skirt-.16,(first+last)/2,
    .132,.31,last-first);
  part(group,'South Hall · white east door frame',white,x+.115,doorSill+1.04,stay,.20,2.23,1.22);
  part(group,'South Hall · solid east personnel door',metal,x+.224,doorSill+1.05,stay,.039,2.10,1.03);
  for (const u of spec.side_windows_x_m) {
    const z=first, y=ground(u,z)+1.61;
    part(group,'South Hall · north window reveal',white,u,y,z-.07,1.42,1.04,.146);
    part(group,'South Hall · obscure north panes',gray,u,y,z-.153,1.26,.91,.052);
    part(group,'South Hall · center window sash',white,u,y,z-.187,.047,.91,.030);
  }
  for (const z of [first+.21,last-.27]) {
    part(group,'South Hall · downspout',metal,x+.13,(skirt+top)/2,z,.109,top-skirt,.101);
  }
}

const paintedTrim = meshColor(0xcdcdc1);
const windowFrame = meshColor(0xa7a99f);
const pane = meshColor(0x5c6c73);
const deepPane = meshColor(0x374950);
const brownPlaque = meshColor(0x5b4c41);
const luminaire = new THREE.MeshStandardMaterial({ color: 0xe0ceab, emissive: 0xf4b862, emissiveIntensity:0,roughness:.46 });
luminaire.userData.nightGlow = true;

function atFace([a,b],z) {
  return THREE.MathUtils.lerp(a[0],b[0],(z-a[1])/(b[1]-a[1]));
}

function sideWindow(group, label, x,y,z,width,height,east=true) {
  const side = east ? 1 : -1;
  part(group,label+' · shallow window casing',paintedTrim,x+side*.062,y,z,.119,height+.17,width+.20);
  part(group,label+' · dark weather seal',windowFrame,x+side*.128,y,z,.025,height+.045,width+.045);
  for (const offset of [-1,1]) {
    part(group,label+' · two glass lights',offset>0 ? deepPane:pane,x+side*.152,y,z+offset*width*.252,
      .025,height,width*.476);
  }
  part(group,label+' · vertical sash',paintedTrim,x+side*.175,y,z,.037,height+.055,.061);
  part(group,label+' · projecting sill',paintedTrim,x+side*.117,y-height*.5-.057,z,.24,.071,width+.21);
}

function lampAt(group,label,x,y,z) {
  part(group,label+' · wall lamp housing',gray,x+.125,y,z,.22,.21,.34);
  part(group,label+' · warm lamp diffuser',luminaire,x+.25,y-.053,z,.052,.094,.24);
}

export function finishEastAnnexBuilding(group,layout,local,ground,top) {
  if (layout.daum_annex_east) {
    const spec=layout.daum_annex_east;
    const at=z=>atFace(spec.frontage_xz_m,z);
    for (const z of spec.windows_z_m) {
      const x=at(z);
      sideWindow(group,'Daum Hall Annex east',x,ground(x,z)+1.79,z,1.52,1.12);
    }
    const [a,b]=spec.frontage_xz_m;
    const rise=.53;
    beam(group,'Daum Hall Annex · separated metal skirt',paintedTrim,
      [a[0]+.049,ground(...a)+rise/2,a[1]],[b[0]+.049,ground(...b)+rise/2,b[1]],rise,.11);
    beam(group,'Daum Hall Annex · horizontal flashing seam',windowFrame,
      [a[0]+.093,ground(...a)+rise,a[1]],[b[0]+.093,ground(...b)+rise,b[1]],.029,.049);
    for (const z of spec.downspouts_z_m) {
      const x=at(z), end=ground(x,z)+.42;
      part(group,'Daum Hall Annex · pale downspout',paintedTrim,x+.109,(top+end)/2-.065,z,.07,top-end-.13,.092);
    }
  } else if (layout.north_hall_east) {
    const spec=layout.north_hall_east;
    const at=z=>atFace(spec.frontage_xz_m,z);
    for (const z of spec.upper_windows_z_m) sideWindow(group,'North Hall upper east',at(z),top-1.84,z,1.61,1.06);
    for (const z of spec.lower_windows_z_m) {
      const x=at(z);
      sideWindow(group,'North Hall lower east',x,ground(x,z)+1.37,z,1.35,.98);
    }
    for (const z of spec.doors_z_m) {
      const x=at(z), y=ground(x,z);
      part(group,'North Hall · light door surround',paintedTrim,x+.07,y+1.12,z,.15,2.36,1.23);
      part(group,'North Hall · dark exterior service door',deepPane,x+.16,y+1.11,z,.059,2.18,1.01);
      part(group,'North Hall · concrete door apron',stone,x+.45,y+.12,z,.95,.23,1.36);
    }
    for (const z of spec.west_windows_z_m) {
      const west=atFace([[35.738,-102.979],[36.173,-66.564]],z);
      sideWindow(group,'North Hall · visible west windows',west,top-2.05,z,1.09,.77,false);
    }
    for (const z of spec.light_z_m) lampAt(group,'North Hall',at(z),top-.67,z);
  } else if (layout.research_annex_front) {
    const spec=layout.research_annex_front;
    for (const z of spec.east_windows_z_m) {
      sideWindow(group,'Research Annex · east painted wall glazing',58.36,ground(58.36,z)+1.71,z,1.20,1.31);
    }
    for (const x of spec.north_windows_x_m) {
      const z=-56.28, y=ground(x,z)+1.71;
      part(group,'Research Annex · painted north casing',paintedTrim,x,y,z-.043,1.23,1.34,.133);
      part(group,'Research Annex · north low glass',deepPane,x,y,z-.115,1.07,1.19,.036);
      part(group,'Research Annex · north sash',windowFrame,x,y,z-.14,.044,1.20,.031);
    }
    const {door_center_x_m:x,door_sill_m:m,plaque_z_m:mark}=spec;
    const threshold=local(m), z=-56.32;
    part(group,'Research Annex · double door casing',paintedTrim,x,threshold+1.12,z-.042,1.78,2.27,.168);
    part(group,'Research Annex · paired painted metal entry',wallRib,x,threshold+1.11,z-.135,1.58,2.12,.05);
    part(group,'Research Annex · center door seam',windowFrame,x,threshold+1.10,z-.166,.031,2.09,.025);
    lampAt(group,'Research Annex',58.36,top-.84,spec.lamp_z_m);
    const sign=part(group,'Research Annex · fixed building plaque',brownPlaque,58.48,top-1.13,mark,.073,.36,.64);
    if (typeof document !== 'undefined') {
      const text=signLettering(['RESEARCH','ANNEX'],.56,.30,{color:'#ece3c8'});
      text.rotation.y=Math.PI/2;
      text.position.set(58.53,sign.position.y,mark);
      group.add(text);
    }
  }
}
