import * as THREE from './vendor/three/three.module.min.js';

const cube = new THREE.BoxGeometry(1,1,1);
const matteAluminum = new THREE.MeshStandardMaterial({ color:0xb3b8b7,roughness:.74,metalness:.14 });
const skylightGlass = new THREE.MeshStandardMaterial({ color:0x78929d,roughness:.69,metalness:.04 });
const skylightBlue = new THREE.MeshStandardMaterial({ color:0x607a91,roughness:.69,metalness:.06 });
const bankEdge = new THREE.MeshStandardMaterial({ color:0x788184,roughness:.82,side:THREE.DoubleSide });

function moduleTexture() {
  const size=128;
  const data=new Uint8Array(size*size*4);
  for(let z=0;z<size;z++) for(let x=0;x<size;x++){
    const rim=Math.min(x,z,size-1-x,size-1-z);
    const line=x%16===0||z%16===0;
    const variation=((Math.floor(x/16)*11+Math.floor(z/16)*17)%7)-3;
    const rgb=rim<2?[126,137,143]:rim<4?[81,96,105]:line?[95,113,129]:[77+variation,95+variation,115+variation];
    data.set([...rgb,255],(z*size+x)*4);
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=8;
  texture.needsUpdate=true;
  return texture;
}
const panel=new THREE.MeshStandardMaterial({map:moduleTexture(),roughness:.92,metalness:.03,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});

function sheet(group, name, material, vertices, triangles, uv) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));
  if(uv) geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv.flat(),2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}
function box(group,name,material,[x,y,z],[w,h,d]) {
  const mesh=new THREE.Mesh(cube,material);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

export function buildVonDerAheRoof(parent,spec,local) {
  const group=new THREE.Group();
  group.name='Von der Ahe · six low-profile photovoltaic banks and raised skylight';
  parent.add(group);
  for(const {name,ring_xz_m:boundary,slots_xz_m:holes=[],top_elevation_m:top} of spec.banks) {
    const elevation=local(top);
    const vertices=[boundary,...holes].flat();
    const outlines=[boundary,...holes].map((ring)=>ring.map(([x,z])=>new THREE.Vector2(x,z)));
    const triangles=THREE.ShapeUtils.triangulateShape(outlines[0],outlines.slice(1)).flatMap(([a,b,c])=>[c,b,a]);
    sheet(group,'Von der Ahe · photovoltaic modules '+name,panel,vertices.map(([x,z])=>[x,elevation,z]),triangles,
      vertices.map(([x,z])=>[(x-boundary[0][0])/1.04,(z-boundary[0][1])/1.53]));
    for(const outline of [boundary,...holes]) {
      for(let i=0;i<outline.length;i++) {
        const [x,z]=outline[i], [u,v]=outline[(i+1)%outline.length];
        sheet(group,'Von der Ahe · aluminum PV bank edge',bankEdge,
          [[x,elevation,z],[u,elevation,v],[x,elevation-.053,z],[u,elevation-.053,v]],[0,1,2,2,1,3]);
      }
    }
  }
  const { west_m:west,ridge_m:ridge,east_m:east,north_m:north,south_m:south,
    west_eave_m:westY,ridge_elevation_m:ridgeY,east_eave_m:eastY }=spec.skylight;
  const length=south-north;
  for(const [x,a,u,b,material] of [[west,westY,ridge,ridgeY,skylightBlue],[ridge,ridgeY,east,eastY,skylightGlass]]) {
    const y=local(a), v=local(b), width=Math.hypot(u-x,v-y);
    const skin=box(group,'Von der Ahe · pitched atrium glazing',material,[(x+u)/2,(y+v)/2,(north+south)/2],[width,.10,length]);
    const tilt=Math.atan2(v-y,u-x);
    skin.rotation.z=tilt;
    for(let i=0;i<=6;i++) {
      const t=i/6;
      box(group,'Von der Ahe · skylight longitudinal mullion',matteAluminum,
        [THREE.MathUtils.lerp(x,u,t),THREE.MathUtils.lerp(y,v,t)+.057,(north+south)/2],[.047,.053,length]);
    }
    for(let i=0;i<=12;i++) {
      const span=box(group,'Von der Ahe · skylight transverse bar',matteAluminum,[(x+u)/2,(y+v)/2+.050,
        THREE.MathUtils.lerp(north,south,i/12)],[width,.047,.061]);
      span.rotation.z=tilt;
    }
  }
  for(const [x,y] of [[west,westY],[east,eastY],[ridge,ridgeY]]) {
    box(group,'Von der Ahe · atrium gutter and ridge cap',matteAluminum,[x,local(y)+.047,(north+south)/2],
      [.136,.091,length+.087]);
  }
  for(const z of [north-.035,south+.035]) {
    sheet(group,'Von der Ahe · glazed pitched end',skylightGlass,
      [[west,local(westY),z],[ridge,local(ridgeY),z],[east,local(eastY),z],[west,local(spec.deck_elevation_m),z],
        [east,local(spec.deck_elevation_m),z]],[0,1,3,1,2,4,1,4,3]).material.side=THREE.DoubleSide;
  }
}
