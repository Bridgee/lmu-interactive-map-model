import * as THREE from './vendor/three/three.module.min.js';

// Parking levels are not walkable. What shows through their openings is a painted view of a lit deck: ceiling lights in
// rows, columns, stall lines and parked cars. Illustrative, no survey of the inside. One picture per variant, shared by all.
const cars = ['#7f858a', '#5e6a78', '#8d8a82', '#6b4d4a', '#4f5a55', '#a09c92'];
const cache = new Map();

function picture(seed, ramp) {
  const w = 512, h = 320, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d'), far = { l: w*.30, r: w*.70, t: h*.34, b: h*.60 };
  let state = seed*7919+13;
  const random = () => (state = (Math.imul(state, 1103515245)+12345) & 0x7fffffff)/0x7fffffff;
  const area = (points, colour) => {
    c.fillStyle = colour; c.beginPath();
    points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.closePath(); c.fill();
  };
  const shade = (y0, y1, from, to) => { const g = c.createLinearGradient(0,y0,0,y1); g.addColorStop(0,from); g.addColorStop(1,to); return g; };
  const at = (u, v, depth) => [THREE.MathUtils.lerp(u*w, far.l+u*(far.r-far.l), depth), THREE.MathUtils.lerp(v*h, far.t+v*(far.b-far.t), depth)];
  c.fillStyle = '#767267'; c.fillRect(0,0,w,h);
  area([[0,0],[w,0],[far.r,far.t],[far.l,far.t]], shade(0,far.t,'#6c685e','#8a8577'));
  area([[0,h],[w,h],[far.r,far.b],[far.l,far.b]], shade(far.b,h,'#8b8678','#6d695f'));
  area([[0,0],[far.l,far.t],[far.l,far.b],[0,h]], '#7b766a');
  area([[w,0],[far.r,far.t],[far.r,far.b],[w,h]], '#747064');
  c.fillStyle = '#928d7f'; c.fillRect(far.l,far.t,far.r-far.l,far.b-far.t);
  // perspective depth runs 0 at the opening to 1 at the far wall
  const steps = [0,.34,.56,.71,.82,.90,.96];
  for (const u of [.28,.72]) for (const [i,d] of steps.entries()) if (i%2===0 || i>3) {
    const e = Math.min(1,d+.07*(1-d)+.01);
    area([at(u-.030,.012,d),at(u+.030,.012,d),at(u+.030,.012,e),at(u-.030,.012,e)], '#f4eed6');
  }
  if (!ramp) for (let i = steps.length-2; i >= 0; i--) for (const side of [0,1]) {
    const d = steps[i]+.05, size = 1-d*.78, [x,y] = at(side ? .86 : .14, 1, d);
    const line = at(side ? 1 : 0, 1, d), end = at(side ? .74 : .26, 1, d);
    c.strokeStyle = '#c9c4b2'; c.lineWidth = Math.max(1,3*size); c.beginPath(); c.moveTo(...line); c.lineTo(...end); c.stroke();
    if (random() < .28) continue;
    const bw = 118*size, bh = 40*size, cy = y-bh*.62;
    c.fillStyle = 'rgba(52,49,43,.42)'; c.fillRect(x-bw*.5,y-bh*.24,bw,bh*.24);
    c.fillStyle = cars[Math.floor(random()*cars.length)];
    c.beginPath(); c.roundRect(x-bw/2,cy-bh*.12,bw,bh*.60,bh*.16); c.fill();
    c.beginPath(); c.roundRect(x-bw*.33,cy-bh*.58,bw*.66,bh*.62,bh*.22); c.fill();
    c.fillStyle = '#4c5559'; c.beginPath(); c.roundRect(x-bw*.28,cy-bh*.48,bw*.56,bh*.34,bh*.10); c.fill();
  }
  for (const d of [.82,.56]) for (const u of [.02,.98]) {      // columns stand between the stalls
    const top = at(u,0,d), foot = at(u,1,d), t = 13*(1-d*.75);
    c.fillStyle = shade(top[1],foot[1],'#b3ad9d','#98927f'); c.fillRect(top[0]-t,top[1],t*2,foot[1]-top[1]);
  }
  const soft = c.createLinearGradient(0,0,0,h);
  soft.addColorStop(0,'rgba(48,45,39,.34)'); soft.addColorStop(.35,'rgba(48,45,39,.02)'); soft.addColorStop(1,'rgba(48,45,39,.16)');
  c.fillStyle = soft; c.fillRect(0,0,w,h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

export function garageInterior(variant = 0, ramp = false) {
  const key = `${variant%3}/${ramp}`;
  if (!cache.has(key)) cache.set(key, typeof document === 'undefined'
    ? new THREE.MeshStandardMaterial({ color: 0x7d786b, roughness: .95 })
    : new THREE.MeshBasicMaterial({ map: picture(variant%3+1, ramp), color: 0xe6e2d8 }));
  return cache.get(key);
}
export const garageSoffit = new THREE.MeshStandardMaterial({ color: 0x8f8a7d, roughness: .94 });
