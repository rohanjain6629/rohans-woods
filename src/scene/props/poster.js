import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng, lerp } from '../../utils/random.js';

const SIGN_FONT = '"Alfa Slab One"';

// A park-style poster as a CanvasTexture: a little landscape in one accent
// color over the link's label. Redrawn once the sign font has loaded.
export function createPosterTexture(label, index, palette) {
  const width = 384;
  const height = 522;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const accent = new THREE.Color(palette.posters[index % palette.posters.length]);
  const paper = new THREE.Color(palette.paper);
  const ink = new THREE.Color(palette.ink);
  const mix = (a, b, t) => `#${a.clone().lerp(b, t).getHexString()}`;

  function draw() {
    const rng = createRng(config.seed, `poster-${index}`);
    ctx.fillStyle = palette.paper;
    ctx.fillRect(0, 0, width, height);

    // The picture: sky, sun, three ridges, a stand of pines
    const m = 26;
    const pw = width - m * 2;
    const ph = Math.round(height * 0.66);
    ctx.save();
    ctx.beginPath();
    ctx.rect(m, m, pw, ph);
    ctx.clip();
    ctx.fillStyle = mix(accent, paper, 0.72);
    ctx.fillRect(m, m, pw, ph);
    ctx.fillStyle = mix(accent, paper, 0.95);
    ctx.beginPath();
    ctx.arc(m + pw * lerp(0.3, 0.7, rng()), m + ph * lerp(0.26, 0.36, rng()), pw * 0.13, 0, Math.PI * 2);
    ctx.fill();

    for (let layer = 0; layer < 3; layer++) {
      const baseY = m + ph * (0.5 + layer * 0.15);
      ctx.fillStyle = mix(accent, layer === 2 ? ink : paper, layer === 2 ? 0.45 : 0.4 - layer * 0.3);
      ctx.beginPath();
      ctx.moveTo(m, m + ph);
      let x = m;
      ctx.lineTo(x, baseY + lerp(-18, 18, rng()));
      while (x < m + pw) {
        x += lerp(36, 80, rng());
        ctx.lineTo(x, baseY + lerp(-30, 26, rng()));
      }
      ctx.lineTo(m + pw, m + ph);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = mix(accent, ink, 0.72);
    for (let i = 0; i < 7; i++) {
      const x = m + pw * lerp(0.04, 0.96, rng());
      const h = lerp(46, 104, rng());
      const y = m + ph + 6;
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.lineTo(x + h * 0.2, y);
      ctx.lineTo(x - h * 0.2, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(m, m, pw, ph);

    // The label, shrunk until it fits
    const text = String(label).toUpperCase();
    let size = 64;
    for (; size > 18; size -= 2) {
      ctx.font = `${size}px ${SIGN_FONT}, Georgia, serif`;
      if (ctx.measureText(text).width <= pw) break;
    }
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, m + ph + (height - m - ph) / 2 + 2);

    // Paper tooth and the pin
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(58, 42, 28, ${lerp(0.02, 0.07, rng())})`;
      ctx.fillRect(rng() * width, rng() * height, lerp(1, 3, rng()), lerp(1, 3, rng()));
    }
    ctx.fillStyle = palette.iron;
    ctx.beginPath();
    ctx.arc(width / 2, 13, 6, 0, Math.PI * 2);
    ctx.fill();

    texture.needsUpdate = true;
  }

  draw();
  document.fonts?.load(`20px ${SIGN_FONT}`).then(draw);
  return texture;
}
