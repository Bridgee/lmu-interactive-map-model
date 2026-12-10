import * as THREE from './vendor/three/three.module.min.js';

function shield(ctx, x, y, height) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 100, height / 100);
  const outline = new Path2D('M 2 3 L 80 3 L 80 42 C 78 68 62 88 41 98 C 20 87 4 68 2 42 Z');
  ctx.fillStyle = '#f4f1e7';
  ctx.fill(outline);
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#2678a4';
  ctx.stroke(outline);
  ctx.fillStyle = '#287eae';
  ctx.fillRect(6, 7, 34, 36);
  ctx.fillRect(43, 7, 33, 36);
  ctx.fillStyle = '#fff9e9';
  ctx.font = 'bold 15px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IHS', 23, 25);
  ctx.fillText('✦', 59, 24);
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI / 16;
    const radius = i % 2 ? 11 : 21;
    ctx.lineTo(41 + Math.cos(angle) * radius, 64 + Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fillStyle = '#ac3f32';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(41, 64, 7, 0, 2 * Math.PI);
  ctx.fillStyle = '#f4f1e7';
  ctx.fill();
  ctx.restore();
}

// A modeled sign face on a transparent plane, drawn from reference colors and text.
export function signLettering(text, width, height, { color = '#453d32', crest = false,
  serif = false, luminous = false } = {}) {
  const canvas = document.createElement('canvas');
  const lines = Array.isArray(text) ? text : [text];
  canvas.height = 128 * Math.min(lines.length, 3);
  canvas.width = Math.round(THREE.MathUtils.clamp(canvas.height * width / height, 96, 2048));
  const ctx = canvas.getContext('2d');
  const margin = canvas.height * 0.04;
  const slot = canvas.height / lines.length;
  const textStart = crest ? slot * 0.95 : margin;
  const textWidth = canvas.width - textStart - margin;
  if (crest) shield(ctx, margin, slot * 0.115, slot * 0.77);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(slot * 0.8)}px ${serif ? 'Georgia' : 'Arial'}`;
  lines.forEach((line, index) => ctx.fillText(line, textStart + textWidth / 2, slot * (index + 0.53), textWidth));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: 0.74,
    emissive: luminous ? 0x9cafc8 : 0x000000,
    emissiveMap: luminous ? map : null, emissiveIntensity: 0.3,
  }));
}
