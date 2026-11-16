import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng, hash2, lerp } from '../../utils/random.js';
import { paint, prepare } from '../../utils/geometry.js';
import { getFlatMaterial } from '../textures.js';

const SIGN_FONT = '"Alfa Slab One"';

// A painted wooden board as a CanvasTexture: planks, grain, a routed border,
// then whatever `drawText(ctx, width, height)` puts on it. Redrawn once the
// sign font has loaded, so the lettering never ships in a fallback face.
export function createBoardTexture(width, height, palette, seed, drawText) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  function draw() {
    const rng = createRng(config.seed, `board-${seed}`);
    ctx.fillStyle = palette.wood;
    ctx.fillRect(0, 0, width, height);

    // Planks, each a slightly different shade, with grain streaks
    const planks = 3;
    for (let i = 0; i < planks; i++) {
      const y = (i / planks) * height;
      ctx.fillStyle = `rgba(0, 0, 0, ${lerp(0, 0.12, rng())})`;
      ctx.fillRect(0, y, width, height / planks);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, y - 2, width, 4);
    }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(${rng() < 0.5 ? '0, 0, 0' : '255, 220, 170'}, ${lerp(0.03, 0.1, rng())})`;
      ctx.fillRect(rng() * width, rng() * height, lerp(40, 260, rng()), lerp(1, 3, rng()));
    }

    // Routed border
    const inset = height * 0.06;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = height * 0.018;
    ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

    drawText(ctx, width, height);
    texture.needsUpdate = true;
  }

  draw();
  document.fonts?.load(`20px ${SIGN_FONT}`).then(draw);
  return texture;
}

// Centered lettering that shrinks until it fits the box: cream paint with a
// dark drop, like routed-and-painted sign lettering.
export function drawSignText(ctx, text, palette, box, maxLines = 3) {
  const words = String(text).split(/\s+/);
  let size = box.height;
  let lines = [];

  for (; size > 12; size -= 4) {
    ctx.font = `${size}px ${SIGN_FONT}, Georgia, serif`;
    lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > box.width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= maxLines && widest <= box.width && lines.length * size * 1.15 <= box.height) break;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineHeight = size * 1.15;
  const top = box.y + box.height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    const x = box.x + box.width / 2;
    const y = top + i * lineHeight;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillText(line, x + size * 0.05, y + size * 0.06);
    ctx.fillStyle = palette.paper;
    ctx.fillText(line, x, y);
  });
}

// A rough-hewn post standing on y = 0
export function buildPost(palette, height, radius, seed) {
  const light = new THREE.Color(palette.post);
  const dark = light.clone().multiplyScalar(0.6);
  const sides = 6;
  const g = prepare(new THREE.CylinderGeometry(radius * 0.85, radius, height, sides, 3)).translate(0, height / 2, 0);
  paint(g, (v, c, i) => {
    const column = Math.round((Math.atan2(v.z, v.x) / (Math.PI * 2)) * sides);
    c.copy(dark).lerp(light, hash2(column, 0, seed) * 0.6 + hash2(Math.floor(i / 3), 1, seed) * 0.4);
  });
  g.computeVertexNormals();
  return new THREE.Mesh(g, getFlatMaterial());
}

// A board whose front (+Z) face carries the texture; its edges and back are plain wood
export function buildBoard(texture, palette, width, height, depth) {
  const plain = new THREE.MeshLambertMaterial({ color: new THREE.Color(palette.wood).multiplyScalar(0.75) });
  const front = new THREE.MeshLambertMaterial({ map: texture });
  return new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [plain, plain, plain, plain, front, plain]);
}

// The trailhead sign: two posts, a wide lettered board and a little roof
// plank. Its text is the welcome stop's title from stops.js.
export function createWelcomeSign(stop, palette) {
  const s = config.stops.welcome;
  const group = new THREE.Group();

  const texture = createBoardTexture(1024, Math.round((1024 * s.height) / s.width), palette, 'welcome', (ctx, w, h) => {
    drawSignText(ctx, stop.title, palette, { x: w * 0.1, y: h * 0.14, width: w * 0.8, height: h * 0.72 });
  });

  const board = buildBoard(texture, palette, s.width, s.height, 0.1);
  board.position.set(0, s.postHeight - s.height / 2 - 0.15, 0.1);
  board.rotation.z = -0.02;

  const roof = buildBoard(null, palette, s.width + 0.35, 0.09, 0.42);
  roof.material = new THREE.MeshLambertMaterial({ color: new THREE.Color(palette.post) });
  roof.position.set(0, s.postHeight + 0.02, 0.05);

  for (const side of [-1, 1]) {
    const post = buildPost(palette, s.postHeight, 0.1, 40 + side);
    post.position.x = side * (s.width / 2 - 0.25);
    post.rotation.z = side * -0.015;
    group.add(post);
  }
  group.add(board, roof);
  return group;
}
