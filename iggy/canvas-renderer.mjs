import { Matrix3, Matrix4, Vector3 } from 'three';

// The print and the unprinted cloth share the same linear-light shading.
const linearTexel=Float32Array.from({length:256},(_,i)=>{
  const s=i/255;
  return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
});
const displayTexel=Uint8ClampedArray.from({length:4096},(_,i)=>displayColor(i/4095));
function texturedChannel(light,texel){
  return displayTexel[Math.min(4095,Math.round(4095*light*linearTexel[texel]))];
}

// Render the same glTF meshes to Canvas 2D when a WebGL context is unavailable.
export class CanvasRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.context = this.domElement.getContext('2d');
    if (!this.context) throw new Error('Canvas 2D is unavailable');
    this.layer = document.createElement('canvas');
    this.layerContext = this.layer.getContext('2d');
    this.cache = new WeakMap();
    this.renderMatrix = new Matrix4();
    this.viewProjection = new Matrix4();
    this.images = new WeakMap();
    this.skinMatrix = new Matrix4();
    this.light = [
      [new Vector3(-3.5,4.7,4.9).normalize(),.85,[1,.93,.83]],
      [new Vector3(4,2,2.3).normalize(),.29,[.79,.87,1]],
      [new Vector3(1,2.8,-3.1).normalize(),.44,[1,.88,.77]],
    ];
  }

  setSize(cssWidth,cssHeight) {
    const ratio = Math.min(1,720 / Math.max(cssWidth,cssHeight));
    const width = Math.max(1,Math.round(cssWidth*ratio));
    const height = Math.max(1,Math.round(cssHeight*ratio));
    if (width===this.width && height===this.height) return;
    this.width=width;
    this.height=height;
    this.domElement.width=this.layer.width=width;
    this.domElement.height=this.layer.height=height;
    this.depth=new Float32Array(width*height);
    this.image=this.layerContext.createImageData(width,height);
  }

  prepare(mesh) {
    const geometry=mesh.geometry;
    const positions=geometry.getAttribute('position');
    const normals=geometry.getAttribute('normal');
    const colors=geometry.getAttribute('color');
    const normalMatrix=new Matrix3().getNormalMatrix(mesh.matrixWorld);
    const material=mesh.material.color;
    const fabric=/^(Fabric print|woven cloth )/.test(mesh.material.name);
    const normal=new Vector3();
    const count=positions.count;
    const rgb=new Float32Array(count*3);
    const projected=new Float32Array(count*4);
    for(let vertex=0;vertex<count;vertex++){
      normal.fromBufferAttribute(normals,vertex).applyMatrix3(normalMatrix).normalize();
      const ambient=.32+.18*Math.max(0,normal.y);
      let r=ambient, g=ambient*.94, b=ambient*.90;
      for(const [direction,strength,tint] of this.light) {
        const diffuse=strength*Math.max(0,direction.dot(normal));
        r+=diffuse*tint[0]; g+=diffuse*tint[1]; b+=diffuse*tint[2];
      }
      const i=vertex*3;
      rgb[i]=material.r*r*(colors?colors.getX(vertex):1);
      rgb[i+1]=material.g*g*(colors?colors.getY(vertex):1);
      rgb[i+2]=material.b*b*(colors?colors.getZ(vertex):1);
      if(!fabric) for(let ch=0;ch<3;ch++) rgb[i+ch]=displayColor(rgb[i+ch]);
    }
    const uv=geometry.getAttribute('uv')?.array;
    const surface=this.surfacePixels(mesh.material.map);
    const bones=geometry.getAttribute('skinIndex')?.array;
    const weights=geometry.getAttribute('skinWeight')?.array;
    const skin=mesh.isSkinnedMesh ? new Float32Array(mesh.skeleton.bones.length*16) : null;
    const data={fabric,doubleSided:mesh.material.side===2,cutoff:mesh.material.alphaTest*255,rgb,projected,positions,indices:geometry.index?.array,uv,surface,bones,weights,skin};
    this.cache.set(mesh,data);
    return data;
  }

  surfacePixels(texture) {
    const image=texture?.image;
    if (!image) return null;
    if (this.images.has(image)) return this.images.get(image);
    let texels=null;
    try {
      const canvas=document.createElement('canvas');
      const width=canvas.width=image.width;
      const height=canvas.height=image.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(image,0,0);
      const pixels=ctx.getImageData(0,0,width,height).data;
      const gray=Float32Array.from({length:width*height},(_,i)=>.94+(pixels[i*4]-216)*.0040);
      texels={gray,width,height,rgba:pixels};
    } catch {
      // The base material remains visible when an image cannot be sampled.
    }
    this.images.set(image,texels);
    return texels;
  }

  updateSkin(mesh,data) {
    const skeleton=mesh.skeleton;
    const mat=this.skinMatrix;
    for(let i=0;i<skeleton.bones.length;i++){
      mat.multiplyMatrices(skeleton.bones[i].matrixWorld,skeleton.boneInverses[i])
        .multiply(mesh.bindMatrix).premultiply(mesh.bindMatrixInverse);
      mat.toArray(data.skin,i*16);
    }
  }

  render(_scene,camera,model) {
    if (!this.image) return;
    const {width,height,context}=this;
    context.clearRect(0,0,width,height);
    if (!model) return;
    this.image.data.fill(0);
    this.depth.fill(Infinity);
    camera.updateMatrixWorld();
    model.updateMatrixWorld(true);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.drawGround(camera);
    const ball=model.getObjectByName('Basketball');
    if(ball) this.drawBallShadow(camera,ball);
    model.traverse(mesh => {
      if (!mesh.isMesh || mesh.matrixWorld.elements.every(n=>Math.abs(n)<.00001)) return;
      const data=this.cache.get(mesh) ?? this.prepare(mesh);
      if(mesh.isSkinnedMesh) this.updateSkin(mesh,data);
      this.renderMatrix.multiplyMatrices(this.viewProjection,mesh.matrixWorld);
      this.drawMesh(data,this.renderMatrix.elements);
    });
    this.layerContext.putImageData(this.image,0,0);
    context.drawImage(this.layer,0,0);
  }

  drawGround(camera) {
    const origin=new Vector3(0,.012,0).project(camera);
    if (origin.z>=1 || origin.z<=-1) return;
    const right=new Vector3(.88,0,0).project(camera);
    const left=new Vector3(-.88,0,0).project(camera);
    const front=new Vector3(0,0,.55).project(camera);
    const rear=new Vector3(0,0,-.55).project(camera);
    const radiusX=Math.max(12,Math.abs(right.x-left.x)*this.width*.30,Math.abs(front.x-rear.x)*this.width*.30);
    const radiusY=Math.max(5,Math.abs(front.y-rear.y)*this.height*.36,Math.abs(left.y-right.y)*this.height*.25);
    const ctx=this.context;
    ctx.save();
    ctx.translate((1+origin.x)*this.width*.5,(1-origin.y)*this.height*.5);
    ctx.scale(radiusX,radiusY);
    const gradient=ctx.createRadialGradient(0,0,.06,0,0,1);
    gradient.addColorStop(0,'#48352172');
    gradient.addColorStop(.48,'#5e412b4a');
    gradient.addColorStop(1,'#62483200');
    ctx.fillStyle=gradient;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  drawBallShadow(camera,ball) {
    const center=ball.getWorldPosition(new Vector3());
    const viewCenter=new Vector3(center.x,.010,center.z).project(camera);
    if (Math.abs(viewCenter.z)>=1) return;
    const span=new Vector3(center.x+.19,.010,center.z).project(camera);
    const {width,height,context:ctx}=this;
    const radius=Math.max(8,Math.abs(span.x-viewCenter.x)*width*.62)+center.y*3;
    ctx.save();
    ctx.translate((1+viewCenter.x)*width*.5,(1-viewCenter.y)*height*.5);
    ctx.scale(radius,Math.max(4,radius*.36));
    ctx.globalAlpha=Math.max(.28,.83-center.y*.40);
    const gradient=ctx.createRadialGradient(0,0,.05,0,0,1);
    gradient.addColorStop(0,'#4f342043');
    gradient.addColorStop(1,'#6a4a3100');
    ctx.fillStyle=gradient;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  drawMesh({fabric,doubleSided,cutoff,rgb,projected,positions,indices,uv,surface,bones,weights,skin},m) {
    const {width,height,depth}=this;
    const pixels=this.image.data;
    const p=positions.array;
    const count=positions.count;
    const w=width*.5, h=height*.5;
    for(let i=0;i<count;i++){
      let x=p[i*3], y=p[i*3+1], z=p[i*3+2];
      const a=i*4;
      if (skin) {
        let px=0,py=0,pz=0;
        for(let j=0;j<4;j++){
          const w=weights[a+j];
          if(w<=0) continue;
          const r=bones[a+j]*16;
          px+=(skin[r]*x+skin[r+4]*y+skin[r+8]*z+skin[r+12])*w;
          py+=(skin[r+1]*x+skin[r+5]*y+skin[r+9]*z+skin[r+13])*w;
          pz+=(skin[r+2]*x+skin[r+6]*y+skin[r+10]*z+skin[r+14])*w;
        }
        x=px; y=py; z=pz;
      }
      const divisor=m[3]*x+m[7]*y+m[11]*z+m[15];
      projected[a+3]=divisor;
      const inv=1/divisor;
      projected[a]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])*inv)*w;
      projected[a+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])*inv)*h;
      projected[a+2]=(m[2]*x+m[6]*y+m[10]*z+m[14])*inv;
    }
    const total=indices?indices.length:count;
    for(let i=0;i<total;i+=3){
      const ia=indices?indices[i]:i, ib=indices?indices[i+1]:i+1, ic=indices?indices[i+2]:i+2;
      const a=4*ia,b=4*ib,c=4*ic;
      if(projected[a+3]<=.067||projected[b+3]<=.067||projected[c+3]<=.067)continue;
      const ax=projected[a],ay=projected[a+1],az=projected[a+2];
      const bx=projected[b],by=projected[b+1],bz=projected[b+2];
      const cx=projected[c],cy=projected[c+1],cz=projected[c+2];
      const abx=bx-ax,aby=by-ay,acx=cx-ax,acy=cy-ay;
      const area=abx*acy-aby*acx;
      if(doubleSided?Math.abs(area)<.035:area>=-.035)continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5));
      const x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5));
      const y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5));
      if(x0>x1||y0>y1)continue;
      const inverse=1/area;
      const du=acy*inverse,dv=-aby*inverse;
      const ra=3*ia,rb=3*ib,rc=3*ic;
      const ta=2*ia,tb=2*ib,tc=2*ic;
      const textured=surface&&uv;
      for(let y=y0;y<=y1;y++){
        const dy=y+.5-ay,dx=x0+.5-ax;
        let u=(dx*acy-dy*acx)*inverse,v=(abx*dy-aby*dx)*inverse;
        let pixel=y*width+x0;
        for(let x=x0;x<=x1;x++,u+=du,v+=dv,pixel++){
          if(u<0||v<0||u+v>1)continue;
          const k=1-u-v;
          const z=k*az+u*bz+v*cz;
          if(z>=depth[pixel])continue;

          const j=pixel*4;
          let shade=1,ink=0;
          if(textured){
            const s=k*uv[ta]+u*uv[tb]+v*uv[tc];
            const t=k*uv[ta+1]+u*uv[tb+1]+v*uv[tc+1];
            const tx=Math.floor((s-Math.floor(s))*surface.width);
            const ty=Math.floor((t-Math.floor(t))*surface.height);
            const texel=ty*surface.width+tx;
            if(cutoff&&surface.rgba[texel*4+3]<cutoff)continue;
            if(fabric) ink=texel*4;
            else shade=surface.gray[texel];
          }
          depth[pixel]=z;
          for(let ch=0;ch<3;ch++){
            const light=k*rgb[ra+ch]+u*rgb[rb+ch]+v*rgb[rc+ch];
            pixels[j+ch]=fabric?texturedChannel(light,textured?surface.rgba[ink+ch]:255):light*shade;
          }
          pixels[j+3]=255;
        }
      }
    }
  }
}

function displayColor(x) {
  const v=Math.min(1,x*.94);
  return 255*(v<.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055);
}
