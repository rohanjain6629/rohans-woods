import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRng, lerp } from '../../utils/random.js';

// The things on the lookout's desk, built carefully since the visitor looks
// right at them: a ranger's two-way radio, binoculars, the trail map with a
// compass on it, an enamel mug and two books. Built about the desk's middle,
// with y = 0 on the desk top and +z toward the room.

const UP = new THREE.Vector3(0, 1, 0);

export function createDeskThings(palette) {
  const group = new THREE.Group();
  const materials = new Map();
  const material = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!materials.has(key)) materials.set(key, new THREE.MeshPhongMaterial({ color, shininess: 22, specular: '#2a241c', ...extra }));
    return materials.get(key);
  };
  const add = (geometry, mat, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, r, color, x, y, z, parent) => add(new RoundedBoxGeometry(w, h, d, 3, r), material(color), x, y, z, parent);
  const disc = (r0, r1, h, color, x, y, z, parent, extra) => add(new THREE.CylinderGeometry(r1, r0, h, 28), material(color, extra), x, y, z, parent);
  // A disc whose face looks toward +z
  const dial = (r, depth, color, x, y, z, parent, extra) => {
    const mesh = disc(r, r, depth, color, x, y, z, parent, extra);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  };
  const rod = (a, b, r, color, parent = group) => {
    const from = new THREE.Vector3(...a);
    const axis = new THREE.Vector3(...b).sub(from);
    const mesh = add(new THREE.CylinderGeometry(r, r, axis.length(), 10), material(color), 0, 0, 0, parent);
    mesh.position.copy(from).addScaledVector(axis, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, axis.normalize());
    return mesh;
  };

  // --- Radio: olive case, dark face, speaker slats, lit dial, knobs, antenna ---
  const radio = new THREE.Group();
  radio.position.set(0.78, 0, -0.14);
  radio.rotation.y = -0.18;
  group.add(radio);
  box(0.44, 0.29, 0.19, 0.03, '#5A6140', 0, 0.16, 0, radio);
  box(0.4, 0.245, 0.02, 0.015, '#33332A', 0, 0.158, 0.092, radio);
  for (const x of [-0.19, 0.19]) box(0.05, 0.016, 0.16, 0.006, '#23231D', x, 0.008, 0, radio); // feet
  for (let i = 0; i < 7; i++) box(0.17, 0.011, 0.012, 0.004, '#14140F', -0.09, 0.085 + i * 0.024, 0.104, radio);
  box(0.155, 0.075, 0.012, 0.006, '#B7A77C', 0.095, 0.215, 0.103, radio); // dial surround
  add(new THREE.PlaneGeometry(0.135, 0.055), new THREE.MeshBasicMaterial({ color: '#FFC46B' }), 0.095, 0.215, 0.1105, radio);
  for (let i = 0; i < 7; i++) box(0.003, i % 3 === 0 ? 0.022 : 0.012, 0.002, 0.001, '#3A2410', 0.04 + i * 0.018, 0.228, 0.111, radio);
  box(0.004, 0.05, 0.003, 0.0015, '#B8321C', 0.118, 0.213, 0.1125, radio); // needle
  for (const x of [0.055, 0.135]) {
    dial(0.028, 0.03, '#1B1B16', x, 0.11, 0.113, radio);
    box(0.005, 0.022, 0.003, 0.001, '#D8CCA8', x, 0.121, 0.129, radio);
  }
  rod([0.17, 0.3, -0.03], [0.24, 0.72, -0.05], 0.006, '#9AA0A2', radio);
  add(new THREE.SphereGeometry(0.014, 12, 9), material('#C9CED0'), 0.24, 0.722, -0.05, radio);
  rod([-0.15, 0.32, 0], [0.09, 0.32, 0], 0.012, '#23231D', radio); // carry handle
  for (const x of [-0.15, 0.09]) rod([x, 0.3, 0], [x, 0.32, 0], 0.012, '#23231D', radio);

  // --- Binoculars: two barrels, wide objectives with glass, eyepieces, bridge ---
  const binoculars = new THREE.Group();
  binoculars.position.set(-0.87, 0.052, 0.08);
  binoculars.rotation.y = 0.35;
  group.add(binoculars);
  for (const side of [-1, 1]) {
    const x = side * 0.062;
    dial(0.052, 0.085, '#262A24', x, 0, 0.045, binoculars); // objective housing
    dial(0.055, 0.014, '#8D7A4E', x, 0, 0.09, binoculars); // brass rim
    dial(0.043, 0.004, '#3E6E8C', x, 0, 0.099, binoculars, { shininess: 140, specular: '#CFE6FF', emissive: '#10222E' });
    dial(0.038, 0.09, '#1C1F1B', x, 0, -0.04, binoculars);
    dial(0.029, 0.04, '#111210', x, 0, -0.103, binoculars);
    dial(0.033, 0.012, '#2F312C', x, 0, -0.126, binoculars); // eyecup
  }
  box(0.07, 0.02, 0.05, 0.008, '#262A24', 0, 0.012, 0.01, binoculars);
  dial(0.018, 0.06, '#8D7A4E', 0, 0.03, 0.01, binoculars); // focus wheel
  const strap = new THREE.CatmullRomCurve3([[-0.1, -0.02, -0.02], [-0.19, -0.046, 0.05], [-0.13, -0.046, 0.19], [0.05, -0.046, 0.2], [0.17, -0.046, 0.11], [0.1, -0.02, -0.02]].map((p) => new THREE.Vector3(...p)));
  add(new THREE.TubeGeometry(strap, 40, 0.008, 6), material('#4A3222'), 0, 0, 0, binoculars);

  // --- The map: the park, drawn, lying a little askew, with a compass on it ---
  const paper = add(new THREE.PlaneGeometry(0.9, 0.56, 12, 8), new THREE.MeshLambertMaterial({ map: drawMap(palette) }), -0.3, 0.006, 0.05);
  const p = paper.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // Creased where it was folded, and one corner curled up
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, Math.abs(Math.abs(x) - 0.15) < 0.04 ? 0.006 : Math.max(0, x - 0.3) * Math.max(0, y - 0.14) * 1.6);
  }
  paper.geometry.computeVertexNormals();
  paper.rotation.set(-Math.PI / 2, 0, 0.1);
  disc(0.062, 0.062, 0.022, '#8D7A4E', -0.64, 0.019, 0.17, group, { shininess: 80 });
  disc(0.05, 0.05, 0.004, '#EFE6CC', -0.64, 0.032, 0.17);
  for (const [turn, color] of [[0, '#B8321C'], [Math.PI, '#2A2A28']]) {
    const needle = add(new THREE.ConeGeometry(0.008, 0.042, 4), material(color), -0.64, 0.037, 0.17);
    needle.rotation.set(Math.PI / 2, 0, turn + 0.6, 'ZXY');
    needle.position.x += Math.sin(turn + 0.6 + Math.PI) * 0.021;
    needle.position.z += Math.cos(turn + 0.6) * 0.021;
  }
  rod([-0.2, 0.014, 0.26], [0.02, 0.014, 0.2], 0.008, '#D9A53A'); // pencil

  // --- An enamel mug of coffee ---
  const mug = new THREE.Group();
  mug.position.set(0.3, 0, 0.16);
  group.add(mug);
  disc(0.055, 0.062, 0.12, '#E8E2D0', 0, 0.06, 0, mug, { shininess: 70 });
  add(new THREE.TorusGeometry(0.062, 0.006, 8, 28), material('#2E4F6E'), 0, 0.12, 0, mug).rotation.x = Math.PI / 2;
  disc(0.056, 0.056, 0.004, '#3A2114', 0, 0.116, 0, mug, { shininess: 100 });
  add(new THREE.TorusGeometry(0.033, 0.009, 8, 20), material('#E8E2D0'), 0.066, 0.062, 0, mug);

  // --- Two books ---
  const rng = createRng(5, 'books');
  let y = 0;
  for (const [color, w, turn] of [['#8E3B2E', 0.27, 0.22], ['#3F5A4A', 0.24, -0.12]]) {
    const book = new THREE.Group();
    book.position.set(0.42, y, -0.13);
    book.rotation.y = turn;
    group.add(book);
    const d = lerp(0.17, 0.2, rng());
    box(w, 0.011, d, 0.003, color, 0, 0.006, 0, book);
    box(w - 0.016, 0.03, d - 0.016, 0.002, '#EDE3C8', 0.004, 0.027, 0, book);
    box(w, 0.011, d, 0.003, color, 0, 0.048, 0, book);
    box(0.014, 0.053, d, 0.004, color, -w / 2 + 0.004, 0.027, 0, book); // spine
    y += 0.055;
  }

  return group;
}

// The map's face: contour lines, a lake, the trail as a dashed red line
function drawMap(palette) {
  const w = 768;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = createRng(9, 'desk-map');
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(122, 92, 52, 0.45)';
  ctx.lineWidth = 2;
  for (const [cx, cy, rings] of [[180, 130, 6], [590, 340, 7], [650, 100, 4]]) {
    for (let r = 1; r <= rings; r++) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const k = r * 22 * (1 + 0.18 * Math.sin(a * 3 + cx) + 0.08 * Math.sin(a * 5 + r));
        ctx.lineTo(cx + Math.cos(a) * k * 1.3, cy + Math.sin(a) * k);
      }
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#8FB3BC';
  ctx.beginPath();
  ctx.ellipse(470, 130, 90, 55, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6E8456';
  for (let i = 0; i < 90; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.beginPath();
    ctx.moveTo(x, y - 11);
    ctx.lineTo(x + 7, y + 5);
    ctx.lineTo(x - 7, y + 5);
    ctx.fill();
  }
  ctx.strokeStyle = '#A8381C';
  ctx.lineWidth = 7;
  ctx.setLineDash([18, 11]);
  ctx.beginPath();
  ctx.moveTo(90, 430);
  ctx.bezierCurveTo(330, 450, 160, 270, 340, 280);
  ctx.bezierCurveTo(520, 290, 330, 190, 450, 215);
  ctx.bezierCurveTo(560, 235, 540, 170, 590, 120);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(575, 80);
  ctx.lineTo(615, 120);
  ctx.moveTo(615, 80);
  ctx.lineTo(575, 120);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(58, 42, 28, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = '#3A2A1C';
  ctx.font = "34px 'Alfa Slab One', Georgia, serif";
  ctx.fillText("Rohan's Woods", 34, 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
