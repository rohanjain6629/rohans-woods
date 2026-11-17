import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../../config.js';
import { hash2, lerp } from '../../utils/random.js';
import { fromTriangles, paint, prepare } from '../../utils/geometry.js';
import { getFlatMaterial } from '../textures.js';
import { createPosterTexture } from './poster.js';

// The fire lookout: a wooden cab on stilts with a catwalk, a pyramid roof and
// a stair that wraps once around the tower. The bear climbs it and ends up
// inside the cab, facing the poster wall.
//
// Everything here is in the tower's own space: y = 0 at its base, +z facing
// back down the trail (the bear arrives heading -z), +x on the bear's right.
//
//   stair: foot at the front-right corner, up the right side, across the
//   back, down the left side, across the front, onto the deck at the
//   front-right corner, along the right-hand deck and in through the door.

const UP = new THREE.Vector3(0, 1, 0);

// The few lengths both the model and the climb path need
function plan() {
  const L = config.lookout;
  return {
    H: L.floorHeight,
    half: L.cabHalf,
    deck: L.cabHalf + L.catwalk, // outer edge of the catwalk
    p: L.cabHalf + L.catwalk / 2, // centerline of the stair strip
    pad: L.catwalk / 2, // half a corner landing
  };
}

// Where the tower stands: its center is set to the left of the trail's line so
// the foot of the stair lands dead ahead of the arriving bear.
export function lookoutSpot(meadow) {
  const t = meadow.lookoutFacing;
  const facing = Math.atan2(-t.x, -t.z);
  const { p } = plan();
  return {
    x: meadow.lookout.x - Math.cos(facing) * p,
    z: meadow.lookout.z + Math.sin(facing) * p,
    facing,
  };
}

// The climb, in world space: from the end of the trail up the hill to the
// foot of the stair, once around the tower, and into the cab.
//   points:   control points for the camera's path (the first is the trail's end)
//   approach: how much of that path is on the ground before the stair
//   gaze:     the point on the poster wall the view settles on
//   footY:    ground height at the stair's foot, in tower space
export function createLookoutAscent(trail, terrain, spot) {
  const L = config.lookout;
  const { H, half, p } = plan();
  const baseY = terrain.heightAt(spot.x, spot.z) - 0.1;
  const matrix = new THREE.Matrix4()
    .makeRotationY(spot.facing)
    .setPosition(spot.x, baseY, spot.z);
  const toWorld = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(matrix);

  const end = trail.curve.getPointAt(1);
  const tangent = trail.curve.getTangentAt(1);
  const foot = toWorld(p, 0, p + L.footReach);
  foot.y = terrain.heightAt(foot.x, foot.z);
  const footY = foot.y - baseY;
  const approach = Math.hypot(foot.x - end.x, foot.z - end.z);

  const points = [end];
  for (const f of [0.33, 0.66]) {
    const g = end.clone().addScaledVector(tangent, approach * f);
    g.y = terrain.heightAt(g.x, g.z);
    points.push(g);
  }
  points.push(foot);

  const q = H / 4;
  const narrow = window.innerWidth / window.innerHeight < 0.8;
  const stand = [(narrow ? L.standNarrow : L.stand)[0], H, (narrow ? L.standNarrow : L.stand)[1]];
  const local = [
    [p, lerp(footY, q, 0.55), 0.6],
    [p, q, -p],
    [0, q * 1.5, -p],
    [-p, q * 2, -p],
    [-p, q * 2.5, 0],
    [-p, q * 3, p],
    [0, q * 3.5, p],
    [p, H, p],
    [p, H, 0.35],
    [half - 1.2, H, 0],
    stand,
  ];
  for (const [x, y, z] of local) points.push(toWorld(x, y, z));

  return {
    points,
    approach,
    footY,
    gaze: toWorld(0, H + L.eyeHeight - 0.2, -half),
  };
}

// --- Building kit: every part is painted and collected, then merged into one mesh ---
function createKit(seed) {
  const parts = [];
  const quat = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  const tint = new THREE.Color();

  function add(geometry, color, vary = 0.16) {
    const g = prepare(geometry);
    const id = parts.length;
    tint.set(color);
    // Per-face shade, so boards read as separate pieces of wood
    paint(g, (v, c, i) => c.copy(tint).multiplyScalar(1 - vary + vary * 2 * hash2(Math.floor(i / 6), id, seed)));
    parts.push(g);
    return g;
  }

  const kit = {
    parts,
    add,
    box(w, h, d, x, y, z, color, ry = 0) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      return add(g.translate(x, y, z), color);
    },
    // A square timber from a to b ([x, y, z] each)
    beam(a, b, thickness, color, depth = thickness) {
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const length = dir.length();
      const g = new THREE.BoxGeometry(thickness, length, depth);
      g.applyQuaternion(quat.setFromUnitVectors(UP, dir.normalize()));
      return add(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
    },
    cylinder(radius, height, x, y, z, color, sides = 8, topRadius = radius) {
      return add(new THREE.CylinderGeometry(topRadius, radius, height, sides).translate(x, y + height / 2, z), color);
    },
  };
  return kit;
}

function buildStilts(kit, palette) {
  const L = config.lookout;
  const { H } = plan();
  const halfAt = (y) => lerp(L.legBase, L.legTop, y / H);
  const corners = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];

  for (const [sx, sz] of corners) {
    kit.beam([sx * halfAt(-1.5), -1.5, sz * halfAt(-1.5)], [sx * L.legTop, H, sz * L.legTop], 0.26, palette.post);
  }

  // Girts and cross-braces between each pair of neighbouring stilts
  const levels = [0.3, H * 0.34, H * 0.67, H - 0.2];
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % 4];
    for (let k = 0; k < levels.length; k++) {
      const y = levels[k];
      const h = halfAt(y);
      if (k > 0 && k < levels.length - 1) kit.beam([ax * h, y, az * h], [bx * h, y, bz * h], 0.16, palette.post);
      if (k === levels.length - 1) break;
      const y2 = levels[k + 1];
      const h2 = halfAt(y2);
      kit.beam([ax * h, y, az * h], [bx * h2, y2, bz * h2], 0.1, palette.wood);
      kit.beam([bx * h, y, bz * h], [ax * h2, y2, az * h2], 0.1, palette.wood);
    }
  });
}

function buildDeck(kit, palette) {
  const L = config.lookout;
  const { H, half, deck } = plan();
  const strip = L.catwalk;
  const mid = half + strip / 2;
  const y = H - 0.08;

  // Floor and catwalk. The front strip is left open: the last flight comes up through it.
  kit.box(half * 2, 0.16, half * 2, 0, y, 0, palette.plank);
  kit.box(strip, 0.16, deck * 2, -mid, y, 0, palette.wood);
  kit.box(strip, 0.16, deck * 2, mid, y, 0, palette.wood);
  kit.box(half * 2, 0.16, strip, 0, y, -mid, palette.wood);

  // Joists
  for (const s of [-1, 1]) {
    kit.beam([s * L.legTop, H - 0.28, -deck], [s * L.legTop, H - 0.28, deck], 0.22, palette.post);
    kit.beam([-deck, H - 0.3, s * L.legTop], [deck, H - 0.3, s * L.legTop], 0.22, palette.post);
  }

  // Railings around the catwalk's outer edge
  const e = deck - 0.06;
  const rail = (ax, az, bx, bz) => {
    const length = Math.hypot(bx - ax, bz - az);
    const posts = Math.max(1, Math.round(length / 1.3));
    for (let i = 0; i <= posts; i++) {
      const f = i / posts;
      const x = lerp(ax, bx, f);
      const z = lerp(az, bz, f);
      kit.beam([x, H, z], [x, H + L.railHeight, z], 0.09, palette.post);
    }
    kit.beam([ax, H + L.railHeight, az], [bx, H + L.railHeight, bz], 0.1, palette.wood);
    kit.beam([ax, H + L.railHeight * 0.5, az], [bx, H + L.railHeight * 0.5, bz], 0.06, palette.wood);
  };
  rail(-e, -e, e, -e);
  rail(-e, -e, -e, e);
  rail(e, -e, e, e);
  rail(-e, e, -half, e);
  rail(half, e, e, e);
}

function buildStairs(kit, palette, footY) {
  const L = config.lookout;
  const { H, p, pad, deck } = plan();
  const q = H / 4;
  const w = L.stairWidth;

  // Each flight: centerline from a to b, climbing y0 → y1; `out` points away from the tower
  const flights = [
    { a: [p, p + L.footReach], b: [p, -p + pad], y0: footY - 0.25, y1: q, out: [1, 0] },
    { a: [p - pad, -p], b: [-p + pad, -p], y0: q, y1: q * 2, out: [0, -1] },
    { a: [-p, -p + pad], b: [-p, p - pad], y0: q * 2, y1: q * 3, out: [-1, 0] },
    { a: [-p + pad, p], b: [p - pad, p], y0: q * 3, y1: H, out: [0, 1] },
  ];

  for (const { a, b, y0, y1, out } of flights) {
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    const steps = Math.max(4, Math.round((y1 - y0) / 0.24));
    const tread = run / steps + 0.04;
    for (let i = 0; i < steps; i++) {
      const f = (i + 0.5) / steps;
      const y = lerp(y0, y1, (i + 1) / steps) - 0.035;
      kit.box(alongX ? tread : w, 0.07, alongX ? w : tread, lerp(a[0], b[0], f), y, lerp(a[1], b[1], f), palette.plank);
    }
    // Stringers under both edges, and a handrail on the outside
    for (const s of [-1, 1]) {
      const ox = out[0] * (w / 2 - 0.05) * s;
      const oz = out[1] * (w / 2 - 0.05) * s;
      kit.beam([a[0] + ox, y0 - 0.14, a[1] + oz], [b[0] + ox, y1 - 0.14, b[1] + oz], 0.09, palette.post, 0.2);
    }
    const hx = out[0] * (w / 2);
    const hz = out[1] * (w / 2);
    const top = L.railHeight;
    kit.beam([a[0] + hx, y0 + top, a[1] + hz], [b[0] + hx, y1 + top, b[1] + hz], 0.08, palette.wood);
    for (const f of [0, 0.5, 1]) {
      const x = lerp(a[0], b[0], f) + hx;
      const z = lerp(a[1], b[1], f) + hz;
      const y = lerp(y0, y1, f);
      kit.beam([x, y - 0.1, z], [x, y + top, z], 0.07, palette.post);
    }
  }

  // Corner landings, each on a post down to the ground
  const landings = [
    [p, q, -p],
    [-p, q * 2, -p],
    [-p, q * 3, p],
  ];
  for (const [x, y, z] of landings) {
    kit.box(L.catwalk, 0.12, L.catwalk, x, y - 0.06, z, palette.wood);
    const cx = Math.sign(x) * (deck - 0.12);
    const cz = Math.sign(z) * (deck - 0.12);
    kit.beam([cx, -1.2, cz], [cx, y + L.railHeight, cz], 0.16, palette.post);
    // Guard rails on the landing's two outer edges
    kit.beam([cx, y + L.railHeight, cz], [cx - Math.sign(x) * (L.catwalk - 0.15), y + L.railHeight, cz], 0.08, palette.wood);
    kit.beam([cx, y + L.railHeight, cz], [cx, y + L.railHeight, cz - Math.sign(z) * (L.catwalk - 0.15)], 0.08, palette.wood);
  }
}

// One wall of the cab. `at(s)` maps a position along the wall to [x, z];
// `spans` are its window openings and `solids` its boarded sections.
function buildWall(kit, palette, glass, { at, alongX, inward, sills, spans, solids = [], mullions = [], jambs = [] }) {
  const L = config.lookout;
  const { H } = plan();
  const T = 0.08;
  const panel = (s0, s1, y0, y1, color, thickness = T) => {
    const [x, z] = at((s0 + s1) / 2);
    const length = s1 - s0;
    kit.box(alongX ? length : thickness, y1 - y0, alongX ? thickness : length, x, H + (y0 + y1) / 2, z, color);
  };

  // Paler boards lining the inside, so the cab is lighter than the weathered outside
  const lining = (s0, s1, y0, y1) => {
    const [x, z] = at((s0 + s1) / 2);
    const length = s1 - s0 - 0.1;
    kit.box(alongX ? length : 0.03, y1 - y0, alongX ? 0.03 : length, x + inward[0] * 0.055, H + (y0 + y1) / 2, z + inward[1] * 0.055, palette.lining, 0);
  };

  for (const [s0, s1] of sills) {
    panel(s0, s1, 0, L.sill, palette.wood);
    lining(s0, s1, 0, L.sill);
    panel(s0, s1, L.sill, L.sill + 0.05, palette.post, 0.2); // the ledge
  }
  panel(-L.cabHalf, L.cabHalf, L.lintel, L.wallHeight, palette.wood);
  lining(-L.cabHalf, L.cabHalf, L.lintel + 0.04, L.wallHeight);
  for (const [s0, s1] of solids) panel(s0, s1, L.sill, L.lintel, palette.plank);
  for (const s of mullions) panel(s - 0.045, s + 0.045, L.sill, L.lintel, palette.post, 0.1);
  for (const s of jambs) panel(s - 0.06, s + 0.06, 0, L.lintel, palette.post, 0.14);

  for (const [s0, s1] of spans) {
    const pane = new THREE.PlaneGeometry(s1 - s0, L.lintel - L.sill);
    if (!alongX) pane.rotateY(Math.PI / 2);
    const [x, z] = at((s0 + s1) / 2);
    glass.push(pane.translate(x, H + (L.sill + L.lintel) / 2, z));
  }
}

function buildCab(kit, palette, glass) {
  const L = config.lookout;
  const { H, half } = plan();

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.box(0.18, L.wallHeight, 0.18, sx * half, H + L.wallHeight / 2, sz * half, palette.post);
    }
  }

  const full = [[-half, half]];
  // Far wall: one wide window over the desk, boarded either side for the posters
  buildWall(kit, palette, glass, {
    at: (s) => [s, -half],
    alongX: true,
    inward: [0, 1],
    sills: full,
    spans: [[-1.25, 1.25]],
    solids: [
      [-half, -1.25],
      [1.25, half],
    ],
    mullions: [-1.25, 1.25],
  });
  buildWall(kit, palette, glass, { at: (s) => [s, half], alongX: true, inward: [0, -1], sills: full, spans: full, mullions: [-1.35, 0, 1.35] });
  buildWall(kit, palette, glass, { at: (s) => [-half, s], alongX: false, inward: [1, 0], sills: full, spans: full, mullions: [-1.35, 0, 1.35] });
  // Right wall: the door
  buildWall(kit, palette, glass, {
    at: (s) => [half, s],
    alongX: false,
    inward: [-1, 0],
    sills: [
      [-half, -0.2],
      [0.9, half],
    ],
    spans: [
      [-half, -0.2],
      [0.9, half],
    ],
    mullions: [-1.45],
    jambs: [-0.2, 0.9],
  });

  // Ceiling boards, then the roof: a four-sided pyramid with deep eaves
  const top = H + L.wallHeight;
  kit.box(half * 2 + 0.3, 0.08, half * 2 + 0.3, 0, top + 0.04, 0, palette.lining);
  for (const s of [-1, 0, 1]) kit.beam([-half, top - 0.07, s * 1.6], [half, top - 0.07, s * 1.6], 0.14, palette.post);
  const eave = half + L.roofOverhang;
  kit.add(
    new THREE.ConeGeometry(eave * Math.SQRT2, L.roofRise, 4, 1, true).rotateY(Math.PI / 4).translate(0, top + L.roofRise / 2 + 0.04, 0),
    palette.roof,
    0.1,
  );
  kit.box(eave * 2, 0.1, eave * 2, 0, top + 0.1, 0, palette.roof);
  kit.beam([0, top + L.roofRise, 0], [0, top + L.roofRise + 1.3, 0], 0.06, palette.iron);
}

// The clutter that makes the cab feel lived in
function buildInterior(kit, palette) {
  const L = config.lookout;
  const { H, half } = plan();
  const F = H; // floor
  const far = -half;

  // Desk under the far window
  const deskZ = far + 0.48;
  kit.box(2.3, 0.07, 0.78, 0, F + 0.82, deskZ, palette.wood);
  for (const sx of [-1, 1]) {
    for (const dz of [-0.3, 0.3]) kit.beam([sx * 1.05, F, deskZ + dz], [sx * 1.05, F + 0.8, deskZ + dz], 0.08, palette.post);
  }
  const top = F + 0.855;
  kit.box(0.95, 0.012, 0.56, -0.3, top + 0.006, deskZ + 0.04, palette.paper, 0.12); // a map, spread out
  kit.box(0.3, 0.008, 0.2, -0.42, top + 0.016, deskZ + 0.02, palette.canvas, -0.5);
  kit.box(0.42, 0.27, 0.2, 0.78, top + 0.135, deskZ - 0.14, palette.iron); // radio
  kit.box(0.14, 0.14, 0.02, 0.69, top + 0.15, deskZ - 0.035, palette.paper);
  kit.box(0.1, 0.05, 0.02, 0.88, top + 0.16, deskZ - 0.035, palette.lampGlow);
  kit.beam([0.95, top + 0.27, deskZ - 0.18], [1.02, top + 0.8, deskZ - 0.2], 0.018, palette.iron);
  kit.cylinder(0.05, 0.11, 0.3, top, deskZ + 0.14, palette.paper, 7); // mug
  kit.box(0.26, 0.05, 0.19, 0.42, top + 0.025, deskZ - 0.1, palette.blanket, 0.2); // books
  kit.box(0.24, 0.045, 0.18, 0.42, top + 0.072, deskZ - 0.1, palette.canvas, -0.15);
  for (const s of [-1, 1]) {
    // binoculars
    kit.add(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 7).rotateX(Math.PI / 2).translate(-0.95 + s * 0.05, top + 0.045, deskZ + 0.1), palette.iron);
  }

  // Stool
  kit.cylinder(0.2, 0.05, 0.75, F + 0.46, far + 1.25, palette.wood, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    kit.beam([0.75 + Math.cos(a) * 0.2, F, far + 1.25 + Math.sin(a) * 0.2], [0.75 + Math.cos(a) * 0.1, F + 0.47, far + 1.25 + Math.sin(a) * 0.1], 0.045, palette.post);
  }

  // Cot along the left wall
  const cotX = -half + 0.52;
  kit.box(0.86, 0.1, 2.0, cotX, F + 0.3, 0.55, palette.post);
  for (const dz of [-0.9, 0.9]) {
    for (const dx of [-0.36, 0.36]) kit.beam([cotX + dx, F, 0.55 + dz], [cotX + dx, F + 0.3, 0.55 + dz], 0.07, palette.post);
  }
  kit.box(0.8, 0.12, 1.94, cotX, F + 0.41, 0.55, palette.paper, 0);
  kit.box(0.84, 0.05, 1.2, cotX, F + 0.49, 0.9, palette.blanket, 0);
  kit.box(0.84, 0.05, 0.12, cotX, F + 0.492, 0.36, palette.paper, 0);
  kit.box(0.56, 0.1, 0.34, cotX, F + 0.52, -0.2, palette.aspenBark, 0.1);

  // Wood stove in the corner behind the door, its pipe up through the roof
  const stove = [-half + 0.6, half - 0.6];
  kit.cylinder(0.32, 0.72, stove[0], F + 0.08, stove[1], palette.iron, 8);
  kit.cylinder(0.36, 0.04, stove[0], F + 0.8, stove[1], palette.iron, 8);
  kit.box(0.2, 0.18, 0.02, stove[0] + 0.22, F + 0.42, stove[1] - 0.22, palette.lampGlow, Math.PI / 4);
  kit.cylinder(0.07, L.wallHeight + L.roofRise * 0.7 - 0.8, stove[0], F + 0.84, stove[1], palette.iron, 6);

  // Crate and pack by the door
  kit.box(0.6, 0.45, 0.5, half - 0.5, F + 0.225, half - 0.55, palette.wood, 0.2);
  kit.box(0.36, 0.42, 0.26, half - 0.5, F + 0.66, half - 0.55, palette.canvas, -0.3);
  kit.box(0.38, 0.1, 0.28, half - 0.5, F + 0.9, half - 0.55, palette.blanket, -0.3);

  // Rug
  const stripes = [
    [palette.canvas, 0.14],
    [palette.paper, 0.06],
    [palette.blanket, 1.0],
    [palette.paper, 0.06],
    [palette.canvas, 0.14],
  ];
  let rugZ = -1.0;
  for (const [color, depth] of stripes) {
    kit.box(2.1, 0.02, depth, 0.1, F + 0.012, rugZ + depth / 2, color);
    rugZ += depth;
  }

  // Pennant over the far window (the wall's inside face is at far + 0.04)
  const z = far + 0.06;
  kit.add(fromTriangles([-0.8, F + 2.62, z, -0.8, F + 2.28, z, 0.75, F + 2.45, z]), palette.lampGlow, 0.05);
  kit.add(fromTriangles([-0.8, F + 2.53, z + 0.005, -0.8, F + 2.37, z + 0.005, -0.08, F + 2.45, z + 0.005]), palette.blanket, 0.05);

  // Lantern hanging from the middle rafter
  kit.beam([0, F + L.wallHeight - 0.1, 0.3], [0, F + 2.36, 0.3], 0.02, palette.iron);
  kit.box(0.14, 0.04, 0.14, 0, F + 2.36, 0.3, palette.iron);
  kit.box(0.11, 0.17, 0.11, 0, F + 2.26, 0.3, palette.lampGlow, 0);
  kit.box(0.14, 0.03, 0.14, 0, F + 2.16, 0.3, palette.iron);
}

// The posters: one per link in the lookout stop, pinned to the far wall's boards
function buildPosters(stop, palette) {
  const L = config.lookout;
  const { H, half } = plan();
  const { width, height } = L.poster;
  const slots = [-2.13, -1.58, 1.58, 2.13];
  const geometry = new THREE.PlaneGeometry(width, height);

  return (stop.links ?? []).slice(0, slots.length).map((link, i) => {
    const material = new THREE.MeshLambertMaterial({ map: createPosterTexture(link.label, i, palette) });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(slots[i], H + 1.56 + (hash2(i, 3, config.seed) - 0.5) * 0.12, -half + 0.055);
    mesh.rotation.z = (hash2(i, 7, config.seed) - 0.5) * 0.1;
    mesh.userData.restZ = mesh.position.z;
    return { mesh, link };
  });
}

// The whole tower. `ascent` comes from createLookoutAscent (for the stair's foot).
// Returns the group, with its posters ({ mesh, link }) on group.userData.posters.
export function createLookout(stop, palette, ascent) {
  const L = config.lookout;
  const { H } = plan();
  const group = new THREE.Group();
  const kit = createKit(config.seed % 1000);
  const glass = [];

  buildStilts(kit, palette);
  buildDeck(kit, palette);
  buildStairs(kit, palette, ascent.footY);
  buildCab(kit, palette, glass);
  buildInterior(kit, palette);

  const wood = mergeGeometries(kit.parts);
  wood.computeVertexNormals();
  kit.parts.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(wood, getFlatMaterial()));

  const panes = mergeGeometries(glass);
  glass.forEach((g) => g.dispose());
  const glassMaterial = new THREE.MeshBasicMaterial({
    color: palette.sun,
    transparent: true,
    opacity: L.glass,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const windows = new THREE.Mesh(panes, glassMaterial);
  windows.renderOrder = 2;
  group.add(windows);

  const posters = buildPosters(stop, palette);
  for (const { mesh } of posters) group.add(mesh);

  // The lantern: the only local light in the woods
  const lamp = new THREE.PointLight(palette.lampLight, L.lamp, L.lampReach, 1.6);
  lamp.position.set(0, H + 1.55, 0.3);
  group.add(lamp);

  group.userData.posters = posters;
  group.userData.lamp = lamp;
  group.userData.glass = glassMaterial;
  return group;
}
