import * as THREE from './vendor/three/three.module.min.js';
import { faceOpening, mane, symmetric } from './campus-spirit-mark.js';

// The marks below are drawn by hand from photographs of the signs on campus. They are not the artwork of the university.
const path = (points) => { const p = new Path2D(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };

/** The lion with a mane like a sun, in a box of the given height around x, y. */
export function lionHead(ctx, x, y, height, color = '#a5243d', ground = '#f4f1e7') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 419, -height / 419);
  ctx.translate(0, -209.5);
  ctx.fillStyle = color;
  ctx.fill(path(symmetric(mane)));
  ctx.fillStyle = ground;
  ctx.fill(path(symmetric(faceOpening)));
  ctx.fillStyle = color;
  for (const s of [-1, 1]) {
    ctx.fill(path([[s * 14, 219], [s * 50, 236], [s * 45, 219], [s * 28, 211]]));      // eye under the brow
    ctx.fill(path([[s * 9, 204], [s * 14, 204], [s * 20, 176], [s * 14, 170]]));       // side of the nose
  }
  ctx.fill(path([[-20, 176], [20, 176], [9, 160], [3, 157], [3, 146], [26, 137], [22, 131], [0, 139], [-22, 131], [-26, 137], [-3, 146], [-3, 157], [-9, 160]]));
  ctx.restore();
}

/** Shield with two blue fields over the lion. */
export function shield(ctx, x, y, height, { blue = '#3a7cb5', crimson = '#a5243d', ground = '#f7f5ee' } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 100, height / 100);
  const outline = (d) => new Path2D(`M ${d} ${d} L ${88 - d} ${d} L ${88 - d} 50 C ${87 - d} ${72 - d / 2} 66 ${91 - d} 44 ${100 - d * 1.15} C 22 ${91 - d} ${1 + d} ${72 - d / 2} ${d} 50 Z`);
  ctx.fillStyle = blue;
  ctx.fill(outline(0));
  ctx.fillStyle = ground;
  ctx.fill(outline(5));
  ctx.fillStyle = blue;
  ctx.fillRect(8.5, 8.5, 34, 30);
  ctx.fillRect(45.5, 8.5, 34, 30);
  ctx.strokeStyle = ctx.fillStyle = ground;
  ctx.lineWidth = 2.5;
  const line = (...points) => { ctx.beginPath(); points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke(); };
  line([14, 19], [14, 32]);                                                             // I
  line([20.5, 17], [20.5, 34]); line([29.5, 17], [29.5, 34]); line([18, 25.5], [32, 25.5]);   // H
  line([25, 11], [25, 25.5]); line([21, 14.5], [29, 14.5]);                                // cross over the H
  ctx.lineWidth = 2.1;
  ctx.beginPath(); ctx.arc(36.6, 22.6, 2.4, -.4, Math.PI * .6, true); ctx.stroke();
  ctx.beginPath(); ctx.arc(36.6, 27.6, 2.4, -Math.PI * .5, Math.PI * .8); ctx.stroke();        // S
  ctx.fill(new Path2D('M 62.5 36 L 53 26.5 C 50 22 55.5 17.5 60 20.5 L 62.5 23 L 65 20.5 C 69.5 17.5 75 22 72 26.5 Z'));
  ctx.fill(path([[57, 17.5], [55.5, 11.5], [59.3, 14.3], [62.5, 10], [65.7, 14.3], [69.5, 11.5], [68, 17.5]]));      // crown over the heart
  ctx.strokeStyle = blue; ctx.lineWidth = 2.6;
  line([55, 21], [68, 34]);
  lionHead(ctx, 44, 64.5, 46, crimson, ground);
  ctx.restore();
}

// Slab letters L M U in a box 0…1 by 0…1, x to the right, y down
const slab = [
  [[0,0],[.60,0],[.60,.17],[.46,.17],[.46,.80],[.70,.80],[.70,.58],[.90,.58],[.90,1],[0,1],[0,.83],[.14,.83],[.14,.17],[0,.17]],
  [[0,0],[.40,0],[.66,.47],[.92,0],[1.32,0],[1.32,.17],[1.19,.17],[1.19,.83],[1.32,.83],[1.32,1],[.78,1],[.78,.83],[.90,.83],[.90,.40],[.66,.80],[.42,.40],[.42,.83],[.54,.83],[.54,1],[0,1],[0,.83],[.13,.83],[.13,.17],[0,.17]],
  [[0,0],[.52,0],[.52,.17],[.42,.17],[.42,.74],[.49,.82],[.63,.82],[.70,.74],[.70,.17],[.60,.17],[.60,0],[1.12,0],[1.12,.17],[1.0,.17],[1.0,.82],[.80,1],[.32,1],[.12,.82],[.12,.17],[0,.17]],
];

/** The athletic LMU: slab letters with a light and a dark edge. Top and bottom arch, so the outer letters reach lower. */
export function blockMark(ctx, x, y, width, height, { fill = '#b3223a', edge = '#f2efe8', outer = '#1f3a66' } = {}) {
  const gap = .10, starts = [0, .90 + gap, .90 + 1.32 + 2 * gap], total = starts[2] + 1.12, letters = [];
  for (const [i, letter] of slab.entries()) {
    const points = [];
    letter.forEach(([a, b], k) => {
      const [c, d] = letter[(k + 1) % letter.length];
      for (let n = 0; n < 8; n++) {
        const u = (starts[i] + a + (c - a) * n / 8) / total * 2 - 1, v = b + (d - b) * n / 8;
        points.push([x + (u + 1) / 2 * width, y + height * (.10 * u * u + v * (.80 + .10 * u * u))]);
      }
    });
    letters.push(path(points));
  }
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 3;
  if (outer) { ctx.strokeStyle = outer; ctx.lineWidth = height * .13; letters.forEach((p) => ctx.stroke(p)); }
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = height * .065; letters.forEach((p) => ctx.stroke(p)); }
  ctx.fillStyle = fill;
  letters.forEach((p) => ctx.fill(p));
  ctx.restore();
}

/** Plain heavy LMU as beside the shield on the entrance walls. */
export function plainMark(ctx, x, y, width, height) {
  const t = height * .26, unit = width / 3.02;
  ctx.save();
  ctx.lineWidth = t;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = ctx.fillStyle;
  const top = y, low = y + height, h = t / 2;
  ctx.beginPath();
  ctx.moveTo(x + h, top); ctx.lineTo(x + h, low - h); ctx.lineTo(x + unit * .68, low - h);
  ctx.stroke();
  const m = x + unit * .86, n = m + unit * 1.14;
  ctx.fillRect(m, top, t, height);
  ctx.fillRect(n - t, top, t, height);
  ctx.fill(path([[m, top], [m + t * 1.05, top], [(m + n) / 2, top + height * .50], [n - t * 1.05, top], [n, top], [n, top + height * .24], [(m + n) / 2, top + height * .86], [m, top + height * .24]]));
  const a = x + unit * 2.20 + h, b = x + width - h, r = (b - a) / 2;
  ctx.beginPath();
  ctx.moveTo(a, top); ctx.lineTo(a, low - h - r); ctx.arc(a + r, low - h - r, r, Math.PI, 0, true); ctx.lineTo(b, top);
  ctx.stroke();
  ctx.restore();
}

// A modeled sign face on a transparent plane, drawn from reference colors and text.
export function signLettering(text, width, height, { color = '#453d32', crest = false,
  serif = false, luminous = false, block = null } = {}) {
  const canvas = document.createElement('canvas');
  const lines = Array.isArray(text) ? text : [text];
  const drawn = text === 'LMU' && (block || crest);
  canvas.height = drawn ? 384 : 128 * Math.min(lines.length, 3);
  canvas.width = Math.round(THREE.MathUtils.clamp(canvas.height * width / height, 96, 2048));
  const ctx = canvas.getContext('2d');
  const margin = canvas.height * 0.04;
  const slot = canvas.height / lines.length;
  const textStart = crest ? slot * 0.95 : margin;
  const textWidth = canvas.width - textStart - margin;
  const left = drawn && crest ? Math.max(margin, (canvas.width - slot * 2.59) / 2) : margin;      // shield and letters stand close together
  if (crest) shield(ctx, left, slot * 0.115, slot * 0.77);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(slot * 0.8)}px ${serif ? 'Georgia' : '"Avenir Next", "Segoe UI", Arial'}`;
  if (drawn && block) blockMark(ctx, canvas.width * .04, canvas.height * .08, canvas.width * .92, canvas.height * .84, block);
  else if (drawn) plainMark(ctx, left + slot * .82, slot * .16, slot * 1.77, slot * .68);
  else lines.forEach((line, index) => ctx.fillText(line, textStart + textWidth / 2, slot * (index + 0.53), textWidth));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: 0.74,
    emissive: luminous ? 0x9cafc8 : 0x000000,
    emissiveMap: luminous ? map : null, emissiveIntensity: 0.3,
  }));
}
