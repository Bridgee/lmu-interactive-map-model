import * as THREE from './vendor/three/three.module.min.js';

const finish = (color, roughness=.87)=>new THREE.MeshStandardMaterial({color,roughness,side:THREE.DoubleSide});
const roof=finish(0xc9c1b1,.63);
const eave=finish(0xd9d0b9,.75);
const plaster=finish(0xa9977d);
const mullion=finish(0x845746,.60);
const glass=finish(0x4f5753,.43);
glass.userData.windowLight=true;
const upperGlass=finish(0x758075,.55);
upperGlass.userData.windowLight=true;
const hardware=finish(0xbfc1b6,.43);
const doorGlass=finish(0x343e38,.37);
doorGlass.userData.windowLight=true;
const apron=finish(0xbcb0a0);
const box=new THREE.BoxGeometry(1,1,1);

function face(group,name,points,material) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
}

function quad(buffer,a,b,c,d) {
  buffer.push(...a,...b,...c,...c,...b,...d);
}

function stem(group,name,mat,from,to,thickness,depth) {
  const start=new THREE.Vector3(...from), end=new THREE.Vector3(...to);
  const axis=end.clone().sub(start);
  const part=new THREE.Mesh(box,mat);
  part.name=name;
  part.position.copy(start).lerp(end,.5);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.clone().normalize());
  part.scale.set(axis.length(),thickness,depth);
  part.castShadow=part.receiveShadow=true;
  group.add(part);
}

function framedOpening(group, name, ends, bottom, tops, depth, leaves=1) {
  const [a,b]=ends;
  const across=new THREE.Vector2(b[0]-a[0],b[1]-a[1]).normalize();
  const point=(t,height,out=0)=>[
    THREE.MathUtils.lerp(a[0],b[0],t)-across.y*out, height,
    THREE.MathUtils.lerp(a[1],b[1],t)+across.x*out,
  ];
  const pane=[];
  quad(pane,point(0,bottom),point(1,bottom),point(0,tops[0]),point(1,tops[1]));
  face(group,name,pane,leaves>1?doorGlass:glass);
  stem(group,name+' · head',mullion,point(0,tops[0]),point(1,tops[1]),.070,depth);
  stem(group,name+' · sill',mullion,point(0,bottom),point(1,bottom),.077,depth);
  for(let leaf=0;leaf<=leaves;leaf++) {
    const t=leaf/leaves;
    stem(group,name+' · jamb',mullion,point(t,bottom),point(t,THREE.MathUtils.lerp(...tops,t)),.068,depth);
  }
  if(leaves===2) for(const t of [.44,.56]) {
    stem(group,name+' · metal pull',hardware,point(t,bottom+.88,.067),point(t,bottom+1.14,.067),.027,.028);
  }
  return point;
}

export function addFoundersPavilion(group, layout, elevation, foundation) {
  const main=layout.roof_plane;
  const [cx,cz]=main.center_xz_m;
  const [a,b]=main.radii_m;
  const angle=THREE.MathUtils.degToRad(main.axis_degrees);
  const ux=Math.cos(angle),uz=Math.sin(angle);
  const [ax,az]=main.grade_xz;
  const level=(x,z)=>elevation(main.center_elevation_m+(x-cx)*ax+(z-cz)*az);
  const uv=(u,v,height)=>{
    const x=cx+ux*u-uz*v,z=cz+uz*u+ux*v;
    return [x,height(x,z),z];
  };
  const polar=(t,r,height)=>uv(a*r*Math.cos(t),b*r*Math.sin(t),height);
  const count=96;
  const deck=[],rim=[],skin=[],upper=[],lower=[],glazingBand=[],awning=[];
  for(let i=0;i<count;i++){
    const t=i/count*Math.PI*2;
    const n=(i+1)/count*Math.PI*2;
    const A=polar(t,1,level),B=polar(n,1,level);
    const under=(x,z)=>level(x,z)-.22;
    deck.push(...uv(0,0,level),...B,...A);
    quad(rim,A,B,polar(t,1,under),polar(n,1,under));
  }
  const seam=[];
  for(let v=-b+.22;v<b;v+=.38){
    const limit=a*Math.sqrt(1-v*v/(b*b));
    seam.push(...uv(-limit,v,(x,z)=>level(x,z)+.021),...uv(limit,v,(x,z)=>level(x,z)+.021));
  }
  const seamGeom=new THREE.BufferGeometry();
  seamGeom.setAttribute('position',new THREE.Float32BufferAttribute(seam,3));
  const standingSeams=new THREE.LineSegments(seamGeom,new THREE.LineBasicMaterial({color:0xa69c88}));
  standingSeams.name='Founders Pavilion · roof standing seams';
  group.add(standingSeams);
  const [frontFirst,frontLast]=main.glazed_arc_rad;
  const deckLevel=elevation(main.glass_base_elevation_m);
  const transom=elevation(main.transom_elevation_m);
  const underside=(x,z)=>level(x,z)-.22;
  const facadeArc=(t,n,finishUpper,finishLower)=>{
    const r=.965;
    quad(finishLower,polar(t,r,()=>deckLevel),polar(n,r,()=>deckLevel),polar(t,r,()=>transom-.11),polar(n,r,()=>transom-.11));
    quad(finishUpper,polar(t,r,()=>transom+.06),polar(n,r,()=>transom+.06),polar(t,r,underside),polar(n,r,underside));
    quad(glazingBand,polar(t,.972,()=>transom-.13),polar(n,.972,()=>transom-.13),
      polar(t,.972,()=>transom+.085),polar(n,.972,()=>transom+.085));
  };
  for(let i=0;i<40;i++){
    const t=frontLast+i/40*(Math.PI*2+frontFirst-frontLast);
    const n=frontLast+(i+1)/40*(Math.PI*2+frontFirst-frontLast);
    facadeArc(t,n,skin,skin);
  }
  for(let i=0;i<14;i++){
    const t=THREE.MathUtils.lerp(frontFirst,frontLast,i/14);
    const n=THREE.MathUtils.lerp(frontFirst,frontLast,(i+1)/14);
    facadeArc(t,n,upper,lower);
    if (!layout.court_frontage?.curve_door_bays.includes(i)) {
      const railHeight=()=>deckLevel+.91;
      stem(group,'Founders Pavilion · curved lower glazing rail',mullion,
        polar(t,.970,railHeight),polar(n,.970,railHeight),.046,.059);
    }
    stem(group,'Founders Pavilion · warm metal mullion',mullion,polar(t,.972,()=>deckLevel),polar(t,.972,underside),.069,.074);
    quad(awning,polar(t,.963,()=>transom-.045),polar(n,.963,()=>transom-.045),
      polar(t,1.055,()=>transom-.13),polar(n,1.055,()=>transom-.13));
    if(i%3===1) stem(group,'Founders Pavilion · entrance canopy post',mullion,
      polar(t,1.047,()=>deckLevel),polar(t,1.047,()=>transom-.16),.143,.145);
  }
  stem(group,'Founders Pavilion · end mullion',mullion,polar(frontLast,.972,()=>deckLevel),polar(frontLast,.972,underside),.069,.074);
  for(const [name,vertices,surface] of [
    ['Founders Pavilion · pitched elliptical roof',deck,roof],['Founders Pavilion · cream roof fascia',rim,eave],
    ['Founders Pavilion · curved enclosure',skin,plaster],['Founders Pavilion · lower curved glazing',lower,glass],
    ['Founders Pavilion · upper curved glazing',upper,upperGlass],['Founders Pavilion · glazing transom',glazingBand,mullion],
    ['Founders Pavilion · low curved entrance canopy',awning,mullion],
  ]) face(group,name,vertices,surface);

  if(layout.court_frontage) {
    const bay=(i)=>THREE.MathUtils.lerp(frontFirst,frontLast,i/14);
    for(const i of layout.court_frontage.curve_door_bays) {
      const ends=[bay(i)+.006,bay(i+1)-.006].map(t=>{
        const [x,,z]=polar(t,.975,()=>0);
        return [x,z];
      });
      const point=framedOpening(group,'Founders Pavilion · curved glass entry leaf',ends,deckLevel+.038,
        [transom-.165,transom-.165],.086);
      stem(group,'Founders Pavilion · glazed entry pull',hardware,point(.84,deckLevel+.86,-.065),
        point(.84,deckLevel+1.12,-.065),.029,.032);
      stem(group,'Founders Pavilion · curved door threshold',hardware,point(0,deckLevel+.032,-.074),
        point(1,deckLevel+.032,-.074),.034,.245);
    }
  }
  for(const record of layout.wing_roofs){
    const wing=[],walls=[],rooftop=[];
    const [x,z]=record.reference_xz_m;
    const height=([u,v])=>elevation(record.elevation_m+(u-x)*record.grade_xz[0]+(v-z)*record.grade_xz[1]);
    const base=record.ring_xz_m.map(([u,v])=>[u,-foundation,v]);
    const upper=record.ring_xz_m.map(([u,v])=>[u,height([u,v]),v]);
    for(let i=0;i<upper.length;i++){
      const j=(i+1)%upper.length;
      quad(walls,base[i],base[j],upper[i].map((v,k)=>k===1?v-.17:v),upper[j].map((v,k)=>k===1?v-.17:v));
      quad(wing,upper[i],upper[j],upper[i].map((v,k)=>k===1?v-.18:v),upper[j].map((v,k)=>k===1?v-.18:v));
    }
    const shape=record.ring_xz_m.map(([u,v])=>new THREE.Vector2(u,v));
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(shape,[])) rooftop.push(...upper[c],...upper[b],...upper[a]);
    face(group,'Founders Pavilion · low stucco wing',walls,plaster);
    face(group,'Founders Pavilion · single-slope wing roof',rooftop,roof);
    face(group,'Founders Pavilion · low wing fascia',wing,eave);
  }
  const frontage=layout.court_frontage;
  if(frontage) {
    const doorSill=elevation(frontage.sill_elevation_m);
    const doorHead=doorSill+2.16;
    const door=framedOpening(group,'Founders Pavilion · north wing paired glazed doors',
      frontage.north_door_xz_m,doorSill,[doorHead,doorHead],.103,2);
    const transomEnds=[door(0,0,.022),door(1,0,.022)].map(([x,,z])=>[x,z]);
    framedOpening(group,'Founders Pavilion · raked door transom',transomEnds,doorHead+.053,
      [doorHead+.42,doorHead+.67],.075);
    stem(group,'Founders Pavilion · north wing ground threshold',hardware,door(0,doorSill-.019,.10),
      door(1,doorSill-.019,.10),.038,.26);

    const windowHead=doorSill+2.41;
    const window=framedOpening(group,'Founders Pavilion · north court side window',frontage.north_window_xz_m,
      doorSill+1.01,[windowHead,windowHead],.105);
    const canopy=[];
    quad(canopy,window(-.40,windowHead+.13),window(1.40,windowHead+.13),
      window(-.40,windowHead+.09,.67),window(1.40,windowHead+.09,.67));
    face(group,'Founders Pavilion · metal side-window canopy',canopy,eave);
    stem(group,'Founders Pavilion · red canopy fascia',mullion,window(-.40,windowHead+.016,.68),
      window(1.40,windowHead+.016,.68),.20,.09);
    stem(group,'Founders Pavilion · low wing window plinth',apron,window(-.70,doorSill+.41),
      window(1.30,doorSill+.41),.37,.16);

    const south=frontage.south_window_xz_m;
    const southTops=frontage.south_head_elevations_m.map(elevation);
    const gable=framedOpening(group,'Founders Pavilion · sloping wing glazing',south,
      doorSill+.65,southTops,.098,3);
    stem(group,'Founders Pavilion · sloped wing glazing transom',mullion, gable(0,doorSill+1.02),
      gable(1,doorSill+1.02),.059,.100);
    stem(group,'Founders Pavilion · south wing low base',apron,gable(-.12,doorSill+.32,.058),
      gable(1.12,doorSill+.32,.058),.52,.18);
  }
  for(const {ends_xz_m:[[x,z],[xx,zz]],bottom_elevation_m:bottom,height_m:h} of layout.low_openings){
    const y=elevation(bottom);
    const panel=[];
    quad(panel,[x,y,z],[xx,y,zz],[x,y+h,z],[xx,y+h,zz]);
    face(group,'Founders Pavilion · side glazing',panel,glass);
    stem(group,'Founders Pavilion · side window header',mullion,[x,y+h,z],[xx,y+h,zz],.081,.112);
    stem(group,'Founders Pavilion · side window sill',apron,[x,y,z],[xx,y,zz],.087,.19);
    stem(group,'Founders Pavilion · side window mullion',mullion,[(x+xx)/2,y,(z+zz)/2],[(x+xx)/2,y+h,(z+zz)/2],.075,.085);
  }
}
