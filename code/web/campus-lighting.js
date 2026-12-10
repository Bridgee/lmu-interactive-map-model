import * as THREE from './vendor/three/three.module.min.js';

const tube = new THREE.CylinderGeometry(1, 1, 1, 10);
const shaft = new THREE.CylinderGeometry(.72, 1, 1, 10);
const shallowDome = new THREE.CylinderGeometry(.48, 1, 1, 16);
const box = new THREE.BoxGeometry(1, 1, 1);
const steel = new THREE.MeshStandardMaterial({ color:0x656f67, roughness:.72, metalness:.19 });
const footing = new THREE.MeshStandardMaterial({ color:0xb6ad9b, roughness:.89 });
const glass = new THREE.MeshStandardMaterial({ color:0xf1eee1, emissive:0xffe8c9, emissiveIntensity:0, roughness:.62 });
glass.userData.nightGlow = true;
const banners = new Map();
const colors = {
  'blue-shield': ['#12699e','#f1f5ec'],
  'maroon-text': ['#872944','#f4e6dd'],
  'white-lion': ['#eee9e1','#a52848'],
  'white-lmu': ['#e9e8dc','#20658c'],
  'white-vertical-lions': ['#e9e8dc','#8d203d'],
};

function component(group, name, geometry, material, x,y,z,w,h,d) {
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow = material !== glass;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function bannerMaterial(style) {
  if (banners.has(style)) return banners.get(style);
  const [base, text] = colors[style];
  const fabric = new THREE.MeshStandardMaterial({ color:base, roughness:.98, side:THREE.DoubleSide });
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width=192;
    canvas.height=384;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=base;
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle=text;
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    if (style === 'blue-shield') {
      ctx.beginPath();
      ctx.moveTo(46,53); ctx.lineTo(146,53); ctx.lineTo(142,135);
      ctx.quadraticCurveTo(131,159,96,177); ctx.quadraticCurveTo(62,159,50,135);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle=base;
      ctx.font='700 31px sans-serif';
      ctx.fillText('LMU',96,111);
      ctx.fillStyle=text;
      ctx.font='600 23px sans-serif';
      ctx.fillText('LOYOLA',96,237);
      ctx.fillText('MARYMOUNT',96,271);
    } else if (style==='white-lion') {
      const points=18;
      ctx.beginPath();
      for (let i=0;i<points*2;i++) {
        const a=i*Math.PI/points;
        const radius=i%2?51:78;
        const x=96+radius*Math.cos(a), y=140+radius*Math.sin(a);
        if (i===0) ctx.moveTo(x,y);
        else ctx.lineTo(x,y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle=base;
      ctx.font='bold 42px sans-serif';
      ctx.fillText('LMU',96,140);
      ctx.fillStyle=text;
      ctx.font='700 28px sans-serif';
      ctx.fillText('LIONS',96,268);
    } else if (style === 'white-vertical-lions') {
      ctx.save();
      ctx.translate(96,192);
      ctx.rotate(Math.PI/2);
      ctx.font='900 87px sans-serif';
      ctx.strokeStyle='#155078';
      ctx.lineWidth=8;
      ctx.strokeText('LIONS',0,0);
      ctx.strokeStyle='#f1ece5';
      ctx.lineWidth=3.5;
      ctx.strokeText('LIONS',0,0);
      ctx.fillText('LIONS',0,0);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(96,185);
      ctx.rotate(style==='maroon-text'?-Math.PI/2:Math.PI/2);
      ctx.font='bold 93px sans-serif';
      ctx.fillText('LMU',0,0);
      ctx.restore();
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    map.anisotropy=4;
    fabric.color.setHex(0xffffff);
    fabric.map=map;
  }
  banners.set(style,fabric);
  return fabric;
}

function addBanner(pole, height, style) {
  const width=.60, depth=1.50, center=height-1.55;
  const geometry=new THREE.PlaneGeometry(width,depth,6,10);
  const position=geometry.attributes.position;
  for (let i=0;i<position.count;i++) {
    const t=(position.getX(i)/width+.5);
    const v=position.getY(i)/depth+.5;
    position.setZ(i,.027*Math.sin(t*6.1)*Math.sin(v*Math.PI));
  }
  geometry.computeVertexNormals();
  const cloth=new THREE.Mesh(geometry,bannerMaterial(style));
  cloth.name='Pole-mounted campus banner';
  cloth.position.set(width/2+.088,center,0);
  cloth.receiveShadow=true;
  pole.add(cloth);
  for (const y of [center-depth/2,center+depth/2]) {
    component(pole,'Banner mounting arm',tube,steel,width/2+.077,y,0,.016,width+.155,.016).rotation.z=Math.PI/2;
  }
}

export function buildCampusLighting(terrain, records) {
  const group=new THREE.Group();
  group.name='Verified campus lamp posts and banners';
  for (const { name, xz_m:[x,z], height_m:height, heading_degrees, head, banner, banners = [] } of records ?? []) {
    const pole=new THREE.Group();
    pole.name=name;
    pole.position.set(x,terrain.heightAt(x,z),z);
    pole.rotation.y=Math.PI-THREE.MathUtils.degToRad(heading_degrees);
    group.add(pole);
    component(pole,'Concrete lamp base',tube,footing,0,.075,0,.18,.19,.18);
    component(pole,'Galvanized tapered lamp shaft',shaft,steel,0,height/2+.015,0,.069,height,.069);
    if (head === 'cap') {
      component(pole,'Circular luminaire shade',shallowDome,steel,0,height+.045,0,.215,.105,.215);
      component(pole,'Circular luminaire diffuser',tube,glass,0,height-.02,0,.173,.035,.173);
    }
    const reach = head === 'short' ? .32 : head === 'double' ? .78 : .47;
    for (const direction of head === 'cap' ? [] : head === 'double' ? [-1,1] : [1]) {
      component(pole,'Lamp arm',box,steel,0,height-.069,direction*reach/2,.050,.072,reach+.06).rotation.x=-.12*direction;
      component(pole,'Street lamp housing',box,steel,0,height-.045,direction*(reach+.165),.225,.102,.46);
      component(pole,'Lamp underside diffuser',box,glass,0,height-.093,direction*(reach+.17),.156,.026,.34);
    }
    if (banner || banners[0]) addBanner(pole,height,banner ?? banners[0]);
    if (banners[1]) {
      const opposite = new THREE.Group();
      opposite.rotation.y = Math.PI;
      pole.add(opposite);
      addBanner(opposite,height,banners[1]);
    }
  }
  return group;
}
