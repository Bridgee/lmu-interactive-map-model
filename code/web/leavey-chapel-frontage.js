import * as THREE from './vendor/three/three.module.min.js';

const plaster=new THREE.MeshStandardMaterial({color:0xd2c7b3,roughness:.91});
const soffit=new THREE.MeshStandardMaterial({color:0xb8a188,roughness:.84});
const coping=new THREE.MeshStandardMaterial({color:0x51665f,roughness:.67,metalness:.29});
const metal=new THREE.MeshStandardMaterial({color:0x3d524d,roughness:.60,metalness:.38});
const timber=new THREE.MeshStandardMaterial({color:0x877357,roughness:.82});
const stained=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.12,side:THREE.DoubleSide});
stained.userData.windowLight=true;
const unit=new THREE.BoxGeometry();
const palette=[0x243e49,0x435b73,0x524234,0x5f6260,0x524349,0x69705a,0x323d4f,0x795e4e,0x646d75];

function box(group,finish,name,x,y,z,width,height,depth) {
  const mesh=new THREE.Mesh(unit,finish);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(width,height,depth);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function face(group,[a,b],name) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const length=Math.hypot(dx,dz);
  const front=new THREE.Group();
  front.name=name;
  front.position.set((a[0]+b[0])/2,0,(a[1]+b[1])/2);
  // The supplied outward-oriented edge puts its visible side at local +z.
  front.rotation.y=-Math.atan2(dz,dx);
  group.add(front);
  return {front,length};
}

function angledGlass(parent,edge,floor,top,index) {
  const {front,length}=face(parent,edge,'Leavey Chapel · angled sanctuary stained-glass wall');
  const width=length-.17,height=top-floor;
  box(front,metal,'Leavey Chapel · deep dark window reveal',0,floor+height/2,.018,width+.08,height+.03,.099);
  const positions=[], colors=[];
  const rgb=new THREE.Color();
  const cellWidth=width/5, cellHeight=height/22;
  function triangle(points,k) {
    rgb.setHex(palette[k%palette.length]);
    for(const [x,y] of points){positions.push(x,y,.074);colors.push(rgb.r,rgb.g,rgb.b);}
  }
  for(let row=0;row<22;row++) for(let col=0;col<5;col++) {
    const x=-width/2+col*cellWidth,y=floor+row*cellHeight;
    const cx=x+cellWidth*(.34+.25*(1+Math.sin(row*7.7+col*18.5)));
    const cy=y+cellHeight*(.31+.20*(1+Math.cos(row*2.19-col)));
    const corners=[[x+.003,y+.003],[x+cellWidth-.003,y+.004],[x+cellWidth-.004,y+cellHeight-.003],[x+.003,y+cellHeight-.004]];
    for(let side=0;side<4;side++) triangle([corners[side],corners[(side+1)%4],[cx,cy]],row*11+col*5+index*3+side*17);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const glazing=new THREE.Mesh(geometry,stained);
  glazing.name='Leavey Chapel · muted color in the exterior stained glass';
  front.add(glazing);
  for(const side of [-1,1]) box(front,metal,'Leavey Chapel · vertical glazing jamb',side*width/2,floor+height/2,.084,.055,height+.02,.043);
  for(let f=0;f<=6;f++){
    box(front,metal,'Leavey Chapel · stained-glass transom',0,floor+height*f/6,.090,width,.040,.039);
  }
  box(front,metal,'Leavey Chapel · central glass divider',0,floor+height/2,.103,width,.11,.086);
  box(front,plaster,'Leavey Chapel · stone window sill',0,floor-.071,.115,width+.12,.106,.174);
}

export function finishLeaveyChapel(group,layout,local,ground) {
  const roof=local(layout.roof_elevation_m);
  const vestibule=local(layout.vestibule_elevation_m);
  for(const [i,edge] of layout.stained_edges_xz_m.entries()){
    angledGlass(group,edge,local(layout.glass_elevations_m[0]),local(layout.glass_elevations_m[1]),i);
  }
  const [x,z]=layout.cross_xz_m;
  const bottom=local(layout.cross_elevations_m[0]),top=local(layout.cross_elevations_m[1]);
  box(group,soffit,'Leavey Chapel · cross stand-off brackets',x+.018,(bottom+top)/2,z,.160,.16,.13);
  box(group,metal,'Leavey Chapel · bronze cross upright',x+.10,(bottom+top)/2,z,.091,top-bottom,.068);
  box(group,metal,'Leavey Chapel · bronze cross arms',x+.098,local(layout.cross_elevations_m[2]),z,.093,.075,.926);
  const eaves=layout.roof_outline_xz_m;
  for(let i=1;i<eaves.length;i++){
    const {front,length}=face(group,[eaves[i-1],eaves[i]],'Leavey Chapel · roof-edge return');
    box(front,coping,'Leavey Chapel · dark-green seam cap',0,roof-.036,0,length+.043,.119,.165);
    box(front,soffit,'Leavey Chapel · shaded warm eave underside',0,roof-.159,.013,length+.035,.134,.172);
  }
  const screen=layout.vestibule_screen_xz_m;
  const {front,length}=face(group,screen,'Leavey Chapel · shaded vestibule timber screen');
  const [a,b]=screen;
  const y=ground((a[0]+b[0])/2,(a[1]+b[1])/2);
  box(front,coping,'Leavey Chapel · vestibule green roof edge',0,vestibule-.105,.096,length+.16,.187,.315);
  box(front,timber,'Leavey Chapel · shaded horizontal louver backing',0,y+1.14,.049,length-.16,2.06,.092);
  for(let i=0;i<16;i++){
    box(front,soffit,'Leavey Chapel · vestibule louver blade',0,y+.225+i*.128,.133,length-.21,.044,.099);
  }
  for(const side of [-.46,0,.46]) {
    box(front,plaster,'Leavey Chapel · square vestibule post',side*length,(vestibule+y)/2,.131,.122,vestibule-y,.16);
  }
}
