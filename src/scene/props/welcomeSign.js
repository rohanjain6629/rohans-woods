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
  texture.userData.redraw = draw; // for boards that wait on more than the font (a photo)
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

// A checkpoint's number: dark on a cream plate, so it reads from well down the trail
export function drawNumber(ctx, number, palette, w, h) {
  ctx.fillStyle = palette.paper;
  ctx.beginPath();
  ctx.roundRect(w * 0.09, h * 0.11, w * 0.82, h * 0.78, h * 0.12);
  ctx.fill();
  ctx.fillStyle = '#3A2A1C';
  ctx.font = `${Math.round(h * 0.62)}px ${SIGN_FONT}, Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), w / 2, h * 0.53);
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

const BODY_FONT = '"Inter", system-ui, sans-serif';

// Words wrapped to a width; returns the lines
function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// The trailhead's notice: a sheet of paper tacked to the board with Rohan's
// photo (a pinned print) and who he is. Its words come from the welcome stop.
function drawNotice(ctx, w, h, stop, palette, photo) {
  const paper = { x: w * 0.06, y: h * 0.29, w: w * 0.88, h: h * 0.64 };
  ctx.save();
  ctx.translate(paper.x + paper.w / 2, paper.y + paper.h / 2);
  ctx.rotate(-0.008);
  ctx.translate(-paper.w / 2, -paper.h / 2);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, paper.w, paper.h);
  ctx.shadowColor = 'transparent';

  // The photo: a print with a white border, pinned at the top
  const pad = paper.h * 0.08;
  const size = paper.h - pad * 2.4;
  const px = pad;
  const py = pad;
  ctx.save();
  ctx.translate(px + size / 2, py + size / 2);
  ctx.rotate(-0.03);
  ctx.fillStyle = '#fffaf0';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  const border = size * 0.05;
  ctx.fillRect(-size / 2 - border, -size / 2 - border, size + border * 2, size + border * 2);
  ctx.shadowColor = 'transparent';
  if (photo?.complete && photo.naturalWidth) {
    ctx.drawImage(photo, -size / 2, -size / 2, size, size);
    // Warm it toward the woods' light so it sits in the scene
    ctx.fillStyle = 'rgba(245, 220, 170, 0.12)';
    ctx.fillRect(-size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = 'rgba(58, 42, 28, 0.15)';
    ctx.fillRect(-size / 2, -size / 2, size, size);
  }
  ctx.fillStyle = '#b5452a';
  ctx.beginPath();
  ctx.arc(0, -size / 2 - border * 0.4, size * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Who he is
  const tx = px + size + pad * 1.2;
  const tw = paper.w - tx - pad;
  let ty = pad * 1.05;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const nameSize = paper.h * 0.13;
  ctx.font = `${nameSize}px ${SIGN_FONT}, Georgia, serif`;
  ctx.fillText(stop.name ?? '', tx, ty);
  ty += nameSize * 1.35;
  const factSize = paper.h * 0.075;
  ctx.font = `600 ${factSize}px ${BODY_FONT}`;
  // As many facts as fit on the sheet (the logbook and welcome card show them all)
  for (const fact of stop.facts ?? []) {
    if (ty + wrap(ctx, fact, tw - factSize * 1.1).length * factSize * 1.25 > paper.h - pad * 0.6) break;
    const lines = wrap(ctx, fact, tw - factSize * 1.1);
    ctx.fillText('•', tx, ty);
    lines.forEach((line, i) => ctx.fillText(line, tx + factSize * 0.9, ty + i * factSize * 1.25));
    ty += lines.length * factSize * 1.25 + factSize * 0.45;
  }
  ctx.restore();
}

// The trailhead board: two posts and a little roof over a wide board, the
// welcome painted across the top and a notice about Rohan tacked below it.
// Its words and photo come from the welcome stop in stops.js.
export function createWelcomeSign(stop, palette) {
  const s = config.stops.welcome;
  const group = new THREE.Group();

  const photo = stop.photo ? new Image() : null;
  const texture = createBoardTexture(1536, Math.round((1536 * s.height) / s.width), palette, 'welcome', (ctx, w, h) => {
    drawSignText(ctx, stop.title, palette, { x: w * 0.08, y: h * 0.07, width: w * 0.84, height: h * 0.19 }, 1);
    drawNotice(ctx, w, h, stop, palette, photo);
  });
  if (photo) {
    photo.onload = () => texture.userData.redraw();
    photo.src = stop.photo;
  }
  document.fonts?.load(`600 20px ${BODY_FONT}`).then(() => texture.userData.redraw());

  const board = buildBoard(texture, palette, s.width, s.height, 0.1);
  board.position.set(0, s.postHeight - s.height / 2 - 0.15, 0.1);
  board.rotation.z = -0.015;

  const roof = buildBoard(null, palette, s.width + 0.45, 0.1, 0.5);
  roof.material = new THREE.MeshLambertMaterial({ color: new THREE.Color(palette.post) });
  roof.position.set(0, s.postHeight + 0.02, 0.05);

  for (const side of [-1, 1]) {
    const post = buildPost(palette, s.postHeight, 0.12, 40 + side);
    post.position.x = side * (s.width / 2 - 0.2);
    post.rotation.z = side * -0.012;
    group.add(post);
  }
  group.add(board, roof);
  return group;
}
