import * as THREE from './vendor/three/three.module.min.js';
import { signLettering } from './campus-sign-lettering.js';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=herringbone';
import { drapedStrip } from './campus-terrain.js';
import { addTrees } from './landscape.js?v=chapel-garden-seats';

const cube = new THREE.BoxGeometry(1, 1, 1);
const finish = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const joint = finish(0xc2c3bd, .86);
const concrete = finish(0xc4c0b5, .86);
const fascia = finish(0x8e979e, .58, .23);
const reveal = finish(0x53595d, .62, .2);
const steel = finish(0x808b8d, .44, .45);
const silver = finish(0xcad0d1, .57, .3);
const clear = new THREE.MeshPhysicalMaterial({ color: 0xcfe9f0, roughness: .21, opacity: .26,
  transparent: true, depthWrite: false, side: THREE.DoubleSide });
const windowGlass = finish(0x426179, .24, .1);
windowGlass.userData.windowLight = true;
const lamp = new THREE.MeshStandardMaterial({ color: 0xd7cbb3, emissive: 0xffddaa, emissiveIntensity: 0, roughness: .39 });
lamp.userData.nightGlow = 'evening';
lamp.userData.glowStrength = 1.32;

function box(group, name, material, [x,y,z], [w,h,d]) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.name = 'Fitzpatrick · ' + name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.receiveShadow = true;
  mesh.castShadow = material !== joint && material !== clear && material !== lamp;
  group.add(mesh);
  return mesh;
}

function rail(group, material, from, to, width, depth) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const mesh = box(group,'stair rail',material,a.clone().lerp(b,.5).toArray(),[width,a.distanceTo(b),depth]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.sub(a).normalize());
  return mesh;
}

function window(group, x, z, y, yaw, h) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  for (const [name, material, distance, width, height, depth] of [
    ['projecting slot window jamb',fascia,.091,.99,h+.126,.226],
    ['dark glazing rebate',reveal,.218,.78,h+.025,.073],
    ['blue slot glazing',windowGlass,.26,.688,h-.056,.025],
    ['slot sill',silver,.254,.83,.04,.098],
  ]) {
    const sillLift = name === 'slot sill' ? -h/2+.009 : 0;
    box(group,name,material,[x+dx*distance,y+sillLift,z+dz*distance],[width,height,depth]).rotation.y = yaw;
  }
}

export function dressFitzpatrickCore(group, { west, north, south, roof, inner, openingTop, passageNorth, passageSouth, slitNorth, slitSouth }) {
  const run = south - north;
  // SOM’s west elevation has five full-height stacks and two top-only groups.
  const columns = [.067,.116,.165,.212,.26,.405,.454,.502,.551,.599,.647,.719,.768,.818,.867,.916,.965];
  for (const [i, t] of columns.entries()) {
    const levels = i < 5 ? [.344,.561,.784] : [.784];
    for (const level of levels) window(group,west,north+run*t,roof*level,-Math.PI/2,roof*.181);
  }
  const face = (at) => (at > passageNorth && at < passageSouth) || (at > slitNorth && at < slitSouth);
  for (const level of [openingTop,.467*roof,.690*roof,.901*roof]) {
    const segments = level < roof*.70 ? [[north,slitNorth],[slitSouth,south]] : [[north,south]];
    for (const [a,b] of segments) {
      box(group,'west horizontal concrete panel joint',joint,[west-.022,level,(a+b)/2],[.012,.019,b-a-.03]);
    }
  }
  for (let z=north+2.25; z<south-.18; z+=2.47) {
    if (!face(z)) box(group,'west vertical concrete panel joint',joint,[west-.023,(roof+openingTop)/2,z],[.012,roof-openingTop-.07,.017]);
    if (!face(z)) box(group,'west ground-floor concrete panel joint',joint,[west-.023,openingTop/2,z],[.012,openingTop-.04,.017]);
  }
  for (const level of [.265,.515]) {
    const y = roof*level;
    box(group,'west gallery sightline landing',concrete,[west+.81,y,(slitNorth+slitSouth)/2],[1.70,.22,slitSouth-slitNorth]);
    box(group,'glass across west gallery opening',clear,[west+.035,y+.635,(slitNorth+slitSouth)/2],[.033,1.05,slitSouth-slitNorth-.12]);
    box(group,'west gallery steel cap',steel,[west+.032,y+1.175,(slitNorth+slitSouth)/2],[.038,.047,slitSouth-slitNorth-.1]);
  }

  const endWidth = inner-west;
  for (const [z,yaw] of [[north,Math.PI],[south,0]]) {
    const direction = Math.cos(yaw);
    for (const level of [.25,.478,.713,.91]) {
      box(group,'end wall horizontal concrete joint',joint,[(inner+west)/2,roof*level,z+direction*.022],[endWidth,.020,.012]);
    }
    for (let x=west+2.30; x<inner-.65; x+=2.40) {
      box(group,'end wall vertical concrete joint',joint,[x,roof*.49,z+direction*.022],[.019,roof*.97,.012]);
    }
    for (let i=0;i<4;i++) {
      const x = west+3.17+i*1.14;
      for (const level of [.352,.578,.807]) window(group,x,z,roof*level,yaw,roof*.177);
    }
  }
  const accessX = inner-2.72;
  box(group,'north service door casing',joint,[accessX,1.29,north-.035],[2.05,2.69,.109]);
  box(group,'north flush service door leaves',silver,[accessX,1.26,north-.099],[1.88,2.51,.086]);
  box(group,'north door meeting stile',reveal,[accessX,1.26,north-.148],[.022,2.50,.012]);
  for (const side of [-1,1]) {
    box(group,'north door pull',steel,[accessX+side*.115,1.06,north-.187],[.026,.31,.055]);
  }

  const soffitZ = (passageNorth+passageSouth)/2;
  box(group,'through-passage exposed concrete soffit',concrete,[(inner+west)/2,openingTop-.07,soffitZ],[inner-west,.11,passageSouth-passageNorth-.035]);
  for (const z of [passageNorth+.65,passageSouth-.65]) {
    for(let x=west+.75;x<inner-.6;x+=1.57) {
      box(group,'through-passage hanging downlight',reveal,[x,openingTop-.22,z],[.072,.22,.072]);
      box(group,'through-passage light lens',lamp,[x,openingTop-.337,z],[.057,.021,.057]);
    }
  }
  if (typeof document !== 'undefined') {
    const lettering = signLettering(['HOWARD B. FITZPATRICK PAVILION','STEED FAMILY MEDIA ARTS INNOVATION WING'],6.3,.73,{color:'#55585a'});
    lettering.name = 'Fitzpatrick · courtyard building name';
    lettering.position.set(inner+.095,2.66,passageNorth-4.55);
    lettering.rotation.y = Math.PI/2;
    group.add(lettering);
  }
}

export function dressFitzpatrickGallery(group, { inner, screen, north, south, roof, terrain, base }) {
  const x0 = inner+.06, x1 = inner+1.67;
  const landingZ = north+1.99;
  const galleryWidth = screen-inner;
  const stairEnd = north+9.07;
  const stairWest = (x0+x1)/2;
  const firstZ = north+8.80;
  const firstX = screen+1.23;
  const y0 = terrain.heightAt(firstX,firstZ)-base+.03;
  const levels = [roof*.245+.12,roof*.491+.12,roof*.738+.12];
  const y1 = levels[0];
  const topLanding = box(group,'north stair connecting platform',fascia,[(inner+firstX+.81)/2,y1-.12,north+.98],[firstX+.81-inner,.24,2.00]);
  topLanding.userData.walkSurface = true;
  for (const [x,z,w,d] of [[firstX+.79,north+.98,.036,1.96],[(screen+firstX+.79)/2,north+.035,firstX+.79-screen,.033]]) {
    box(group,'exterior stair landing glass',clear,[x,y1+.55,z],[w,1.03,d]).userData.walkBlocker = true;
    box(group,'exterior stair landing steel cap',steel,[x,y1+1.072,z],[w+.015,.045,d+.01]);
  }
  const firstA = [firstX,y0,firstZ], firstB = [firstX,y1,landingZ];
  flight(firstA,firstB,1.59,'exterior entrance stair');

  for (let i=0;i<levels.length;i++) {
    const y = levels[i];
    const northGuard = (inner+screen)/2;
    box(group,'clear north landing rail infill',clear,[northGuard,y+.542,north+.05],[galleryWidth-.11,.99,.024]).userData.walkBlocker = true;
    box(group,'north landing stainless handrail',steel,[northGuard,y+1.063,north+.055],[galleryWidth-.09,.045,.044]);
    box(group,'clear south landing rail infill',clear,[northGuard,y+.54,south-.054],[galleryWidth-.11,.99,.024]).userData.walkBlocker = true;
    box(group,'south landing stainless handrail',steel,[northGuard,y+1.063,south-.052],[galleryWidth-.09,.045,.044]);
    box(group,'recessed warm linear gallery light',lamp,[inner+1.99,y+roof*.246-.303,(north+south)/2],[.040,.024,south-north-.96]);
    const shared = box(group,'east side at stair well',concrete,[(x1+screen)/2,y-.12,(landingZ+stairEnd)/2],
      [screen-x1,.24,stairEnd-landingZ+.04]);
    shared.userData.walkSurface = true;
    shared.userData.walkSolid = true;
    if (i === levels.length-1) break;
    const lowerZ = i%2 === 0 ? landingZ : stairEnd;
    const upperZ = i%2 === 0 ? stairEnd : landingZ;
    flight([stairWest,y,lowerZ],[stairWest,levels[i+1],upperZ],x1-x0,'upper open gallery stair');
  }

  function flight(from,to,width,name) {
    const count = Math.ceil((to[1]-from[1])/.182);
    const run = Math.abs(to[2]-from[2])/count;
    for (let i=0;i<count;i++) {
      const z = THREE.MathUtils.lerp(from[2],to[2],(i+.5)/count);
      const y = THREE.MathUtils.lerp(from[1],to[1],(i+1)/count);
      box(group,name+' tread',concrete,[from[0],y-.104,z],[width,.208,run+.017]).userData.walkSurface = true;
      box(group,name+' edge',fascia,[from[0],y-.028,z+Math.sign(from[2]-to[2])*(run*.42)],[width+.008,.032,.031]);
    }
    for (const side of [-1,1]) {
      const x = from[0]+side*(width/2+.031);
      const slope = Math.atan2(to[1]-from[1],to[2]-from[2]);
      const beam = box(group,name+' steel stringer',fascia,[x,(from[1]+to[1])/2-.16,(from[2]+to[2])/2],
        [.151,.34,Math.hypot(to[1]-from[1],to[2]-from[2])]);
      beam.rotation.x = -slope;
      for (const [height,material] of [[.99,steel],[.49,clear]]) {
        const run3d = Math.hypot(to[1]-from[1],to[2]-from[2]);
        const bar = box(group,name+(material===clear?' glass balustrade':' handrail'),material,
          [x,(from[1]+to[1])/2+height,(from[2]+to[2])/2],[.044,material===clear?.81:.046,run3d]);
        bar.rotation.x = -slope;
        if (material===clear) bar.userData.walkBlocker = true;
      }
      for(let j=0;j<=6;j++) {
        const z = THREE.MathUtils.lerp(from[2],to[2],j/6);
        const y = THREE.MathUtils.lerp(from[1],to[1],j/6);
        rail(group,steel,[x,y,z],[x,y+1,z],.038,.041);
      }
    }
  }
}

export function addFitzpatrickPassage(data, layout) {
  const path = layout?.through_walk;
  if (!path || data.highways.some(({id}) => id === path.id)) return;
  const edges = path.connections.map(({way, left_node, right_node}) => {
    const parent = data.highways.find(({id}) => id === way);
    const i = parent?.osm_node_ids.indexOf(left_node) ?? -1;
    return i >= 0 && parent.osm_node_ids[i+1] === right_node ? { parent, i } : null;
  });
  if (edges.some(edge => !edge)) return;
  const points = edges.map(({parent,i}) => {
    const [a,b] = parent.centerline_xz_m.slice(i,i+2);
    const t = (path.z_m-a[1])/(b[1]-a[1]);
    if (t <= 0 || t >= 1) return null;
    return [THREE.MathUtils.lerp(a[0],b[0],t),path.z_m];
  });
  if (points.some(point => !point)) return;
  const junctions = path.connections.map(({junction_node}) => junction_node);
  edges.forEach(({parent,i},n) => {
    parent.osm_node_ids.splice(i+1,0,junctions[n]);
    parent.centerline_xz_m.splice(i+1,0,points[n]);
  });
  data.highways.push({
    id: path.id, highway: 'footway', pedestrian_candidate: true, vehicle_candidate: false,
    centerline_xz_m: [points[0],...path.interior_points_xz_m,points[1]],
    osm_node_ids: [junctions[0],...path.interior_nodes,junctions[1]], width: '1.9', surface: 'concrete',
    authored_pavement: true, reference_alignment: ['FP-WEST','FP-TOUR-02'],
  });
  data.route_endpoints.walk.push(path.endpoint);
}

export function buildFitzpatrickCourts(terrain, layout, umbrellas) {
  const group = new THREE.Group();
  group.name = 'Fitzpatrick · public courts and ground-level approach';
  if (!layout?.through_walk) return group;
  const z = layout.through_walk.z_m;
  const y = (elevation) => elevation-terrain.referenceElevation;
  const pavement = groundMaterial('concrete',0xd4cdc1);
  const soil = finish(0x6f6354,.92);
  const shrubs = [finish(0x546450,.93),finish(0x79836c,.95),finish(0x4b624a,.91)];
  const dark = finish(0x343b41,.60,.15);
  const yellow = finish(0xdeab30,.53,.17);
  const cloth = finish(0xefbb37,.75);
  const leaves = new THREE.IcosahedronGeometry(1,1);
  const bollard = new THREE.CylinderGeometry(.108,.117,1.00,12);
  const shade = new THREE.ConeGeometry(1.32,.355,8);
  const walkPaving = (name, a, b, width, lift) => {
    const points = [];
    drapedStrip(points,a,b,width,terrain,lift);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.computeVertexNormals();
    setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry,pavement);
    mesh.name = 'Fitzpatrick · '+name;
    mesh.userData.walkSurface = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const cylinder = (geometry, material, x,y,z) => {
    const instance = new THREE.Mesh(geometry,material);
    instance.position.set(x,y,z);
    instance.castShadow = instance.receiveShadow = true;
    group.add(instance);
    return instance;
  };
  walkPaving('open west court concrete panels',[-251,z],[-243,z],10.25,.206);
  walkPaving('covered through walk concrete panels',[-243.02,z],[-225.88,z],5.25,.206);
  walkPaving('east courtyard square concrete paving',[-225.89,-19.95],[-217.0,-19.95],16.75,.187);
  walkPaving('Alumni Mall landing concrete',[-217.15,z],[-211.93,z],8.55,.195);

  const rampZ = -16.66, rampWidth = 1.42;
  const rampEast = -215.2, rampWest = -220.4;
  const low = terrain.heightAt(rampEast,rampZ)+.19;
  const high = y(44.50)+.13;
  const slope = Math.atan2(high-low,rampEast-rampWest);
  const ramp = box(group,'sloping curbside concrete ramp',concrete,[(rampEast+rampWest)/2,(high+low)/2-.093,rampZ],
    [Math.hypot(rampEast-rampWest,high-low),.186,rampWidth]);
  ramp.rotation.z = -slope;
  ramp.userData.walkSurface = true;
  for (const edge of [-.67,.67]) {
    const q = rampZ+edge;
    rail(group,steel,[rampWest,high+.88,q],[rampEast,low+.88,q],.041,.042).userData.walkBlocker = true;
    for(const t of [0,.26,.54,.8,1]) {
      const x = THREE.MathUtils.lerp(rampWest,rampEast,t);
      const level = THREE.MathUtils.lerp(high,low,t);
      rail(group,steel,[x,level,q],[x,level+.88,q],.035,.036).userData.walkBlocker = true;
    }
  }
  const wideStepZ = -12.94, wideStepWidth = 5.05;
  for(let i=0;i<4;i++) {
    const x = -216.05-i*.446;
    const level = y(44.12+i*.17);
    box(group,'east courtyard broad stair tread',concrete,[x,level-.13,wideStepZ],[.454,.26,wideStepWidth]).userData.walkSurface = true;
    box(group,'stair slip-resistant nosing',fascia,[x+.218,level-.017,wideStepZ],[.04,.033,wideStepWidth]);
  }
  for (const edge of [-2.39,2.39]) {
    const q = wideStepZ+edge;
    rail(group,steel,[-217.57,y(45.50),q],[-215.68,y(44.85),q],.036,.037).userData.walkBlocker = true;
    for(const [x,h] of [[-217.50,45.47],[-216.52,45.13],[-215.73,44.86]]) {
      rail(group,steel,[x,y(h-.88),q],[x,y(h),q],.034,.035).userData.walkBlocker = true;
    }
  }
  for (const [x,q] of [[-243.7,z-2.25],[-243.7,z+2.25],[-225.4,z-2.23],[-225.4,z+2.23],
    [-214.8,-29.3],[-216.7,-30.2],[-218.6,-30.2],[-220.5,-30.2]]) {
    const floor = terrain.heightAt(x,q)+.18;
    const post = cylinder(bollard,dark,x,floor+.49,q);
    post.name = 'Fitzpatrick · dark steel bollard';
    post.userData.walkBlocker = true;
    cylinder(new THREE.CylinderGeometry(.107,.108,.038,12),silver,x,floor+.91,q);
  }
  for(const [x,q,w,d] of [[-218.49,-28.96,7.43,1.37],[-215.43,-23.7,1.75,9.33],
    [-247.8,z-4.35,4.4,2.28],[-247.8,z+4.35,4.02,2.27]]) {
    const height = terrain.heightAt(x,q);
    box(group,'mulched courtyard planting',soil,[x,height+.135,q],[w,.25,d]);
    const count = Math.ceil(Math.max(w,d)*3.5);
    for(let i=0;i<count;i++) {
      const along = (i+.45)/count-.5;
      const across = Math.sin(i*3.17)*.28;
      const xx = x+(w>d ? along : across)*w;
      const zz = q+(w>d ? across : along)*d;
      const shrub = cylinder(leaves,shrubs[i%shrubs.length],xx,terrain.heightAt(xx,zz)+.28,zz);
      shrub.scale.set(.24+.10*(i%4)/3,.24+.16*(i%6)/5,.21+.06*(i%3));
    }
  }
  addTrees(group, layout.court_trees.map(([x,z,height_m,radius_m]) => ({ xz_m:[x,z], height_m,radius_m,
    ground_m:terrain.heightAt(x,z)+.20, form:'broadleaf' })), finish(0x687e50,.90));
  const postGeometry = new THREE.CylinderGeometry(.034,.036,2.24,8);
  for (const [i,[x,q]] of umbrellas.entries()) {
    const floor = terrain.heightAt(x,q)+.19;
    cylinder(postGeometry,silver,x,floor+1.12,q);
    cylinder(shade,cloth,x,floor+2.27,q).rotation.y = i*.39;
  }
  for (const [x,q] of [...umbrellas,[-247.2,z-5.9],[-248.85,z+5.82],[-245.79,z+5.74],[-220.82,-26.47],[-218.33,-19.44]]) {
    const floor = terrain.heightAt(x,q)+.20;
    box(group,'yellow outdoor table top',yellow,[x,floor+.721,q],[.78,.048,.79]);
    box(group,'yellow outdoor table pedestal',yellow,[x,floor+.365,q],[.078,.71,.078]);
    for (const side of [-1,1]) {
      const q1 = q+side*.696;
      box(group,'yellow outdoor chair seat',yellow,[x,floor+.431,q1],[.43,.054,.42]);
      box(group,'yellow outdoor chair back',yellow,[x,floor+.674,q1+side*.215],[.44,.33,.035]);
      for (const x1 of [x-.177,x+.177]) {
        box(group,'yellow outdoor chair frame',yellow,[x1,floor+.21,q1+side*.17],[.027,.40,.027]);
        box(group,'yellow outdoor chair frame',yellow,[x1,floor+.21,q1-side*.157],[.027,.40,.027]);
      }
    }
  }
  return group;
}
