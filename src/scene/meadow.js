import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { buildInstances } from '../utils/geometry.js';
import { buildFlowers, createBladeMaterial } from './foliage.js';
import { scatterAlongTrail, scatterInMeadow } from './trees/scatter.js';

// The meadow: a large irregular clearing at the end of the trail, with the
// lookout's low hill inside it. Terrain, scatter and foliage all ask this
// shape where the clearing is.
export function createMeadowShape(trail) {
  const m = config.meadow;
  const rng = createRng(config.seed, 'meadow');
  const phases = m.wobble.map(() => rng() * Math.PI * 2);
  const lobes = [3, 5, 8];

  const center = trail.curve.getPointAt(m.centerU);
  const end = trail.curve.getPointAt(1);
  const tangent = trail.curve.getTangentAt(1);
  // Where the lookout tower stands: just past the end of the trail
  const lookout = end.clone().addScaledVector(tangent, config.stops.lookoutDistance);

  function radiusAt(angle) {
    let r = 1;
    for (let i = 0; i < lobes.length; i++) r += m.wobble[i] * Math.sin(lobes[i] * angle + phases[i]);
    return m.radius * r;
  }

  // Distance to the clearing's edge: negative inside, positive outside
  function signedDist(x, z) {
    const dx = x - center.x;
    const dz = z - center.z;
    return Math.hypot(dx, dz) - radiusAt(Math.atan2(dz, dx));
  }

  // Extra ground height from the lookout hill
  function hillAt(x, z) {
    const d = Math.hypot(x - lookout.x, z - lookout.z);
    return m.hillHeight * smoothstep(m.hillRadius, 0, d);
  }

  return { center, lookout, lookoutFacing: tangent, radiusAt, signedDist, hillAt, lake: createLakeShape(trail, lookout) };
}

// The lake's shoreline: a few round pools melted together, roughened with
// noise, and kept back from the tower and the trail. A river leaves the first
// pool and runs across the trail (config.river), so the water shape is the
// pools and the river's channel melted together the same way.
function createLakeShape(trail, lookout) {
  const l = config.lake;
  const pools = l.pools.map(([dx, dz, r]) => ({ x: lookout.x + dx, z: lookout.z + dz, r }));
  const k = l.blend;
  const river = createRiver(trail, pools[0]);

  const smin = (a, b, blend) => {
    const h = Math.max(blend - Math.abs(a - b), 0) / blend;
    return Math.min(a, b) - h * h * blend * 0.25;
  };

  // The same, for the lake's pools alone (without the river)
  function poolDist(x, z) {
    let d = Infinity;
    for (const p of pools) d = smin(d, Math.hypot(x - p.x, z - p.z) - p.r, k);
    d += (valueNoise(x * 0.06, z * 0.06, 41) - 0.5) * l.wobble;
    if (d < l.trailClear) d = Math.max(d, l.trailClear - trail.clearance(x, z));
    return Math.max(d, l.towerClear - Math.hypot(x - lookout.x, z - lookout.z));
  }

  // Distance to the shore: negative over the water, positive on land
  function signedDist(x, z) {
    let d = poolDist(x, z);
    // The river is allowed across the trail: that's the crossing
    d = smin(d, river.dist(x, z), 4);
    d = Math.max(d, l.towerClear - Math.hypot(x - lookout.x, z - lookout.z));
    return d;
  }

  const bounds = pools.reduce(
    (b, p) => ({
      xMin: Math.min(b.xMin, p.x - p.r - 8),
      xMax: Math.max(b.xMax, p.x + p.r + 8),
      zMin: Math.min(b.zMin, p.z - p.r - 8),
      zMax: Math.max(b.zMax, p.z + p.r + 8),
    }),
    { ...river.bounds },
  );

  const lakeShape = { pools, river, signedDist, poolDist, bounds, level: 0 };
  lakeShape.falls = createFalls(river, lakeShape);
  // level: the water's height, set by the terrain once it knows the ground
  return lakeShape;
}

// The river's channel: a smooth curve through config.river.path (given across
// and along the trail from the crossing), starting at the lake's first pool.
// dist(x, z) is the distance to its bank (negative in the water).
function createRiver(trail, pool) {
  const r = config.river;
  const u = trail.sampleAtZ(-r.distance).u; // the trail runs down -z, so distance d is z = -d
  const cross = trail.curve.getPointAt(u);
  const along = trail.curve.getTangentAt(u).setY(0).normalize();
  const side = new THREE.Vector3(-along.z, 0, along.x);
  // "Right of the trail" is whichever side the lake is on
  if ((pool.x - cross.x) * side.x + (pool.z - cross.z) * side.z < 0) side.negate();

  const points = [new THREE.Vector3(pool.x, 0, pool.z)];
  for (const [s, a] of r.path) points.push(cross.clone().addScaledVector(side, s).addScaledVector(along, a).setY(0));
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const samples = curve.getSpacedPoints(220);
  const n = samples.length - 1;
  // Half the width along its length: full most of the way, narrowing at its source
  const half = samples.map((_, i) => (r.width / 2) * lerp(1, 0.25, smoothstep(1 - r.taper, 1, i / n)));

  const bounds = { xMin: Infinity, xMax: -Infinity, zMin: Infinity, zMax: -Infinity };
  for (const p of samples) {
    bounds.xMin = Math.min(bounds.xMin, p.x - r.width - 10);
    bounds.xMax = Math.max(bounds.xMax, p.x + r.width + 10);
    bounds.zMin = Math.min(bounds.zMin, p.z - r.width - 10);
    bounds.zMax = Math.max(bounds.zMax, p.z + r.width + 10);
  }

  // A lookup grid: each cell lists the segments that pass within REACH of it,
  // so a distance check only looks at a few. Beyond REACH it reports REACH.
  const CELL = 6;
  const REACH = 20;
  const cols = Math.ceil((bounds.xMax - bounds.xMin) / CELL) + 1;
  const rows = Math.ceil((bounds.zMax - bounds.zMin) / CELL) + 1;
  const grid = Array.from({ length: cols * rows }, () => []);
  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const pad = REACH + half[i] + CELL;
    const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad - bounds.xMin) / CELL));
    const c1 = Math.min(cols - 1, Math.floor((Math.max(a.x, b.x) + pad - bounds.xMin) / CELL));
    const r0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - pad - bounds.zMin) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((Math.max(a.z, b.z) + pad - bounds.zMin) / CELL));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) grid[row * cols + col].push(i);
  }

  function dist(x, z) {
    if (x < bounds.xMin || x > bounds.xMax || z < bounds.zMin || z > bounds.zMax) return REACH;
    const cell = grid[Math.floor((z - bounds.zMin) / CELL) * cols + Math.floor((x - bounds.xMin) / CELL)];
    if (!cell.length) return REACH;
    let best = REACH;
    for (const i of cell) {
      const a = samples[i];
      const b = samples[i + 1];
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)));
      const d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t) - lerp(half[i], half[i + 1], t);
      if (d < best) best = d;
    }
    return Math.min(REACH, best + (valueNoise(x * 0.2, z * 0.2, 43) - 0.5) * r.wobble);
  }

  // Downstream runs out of the lake (the first sample), across the trail, over
  // the falls and off into the trees (the last): `s` is metres from the lake.
  const cum = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + samples[i].distanceTo(samples[i + 1]);
  const length = cum[n];

  // River coordinates at (x, z), for the water's flow: s (metres downstream
  // from the lake), t (signed metres across), w (1 in the channel, 0 out in
  // the lake or off the river), and dx, dz (the downstream direction).
  function coords(x, z, out) {
    out.s = 0;
    out.t = 0;
    out.w = 0;
    out.dx = 0;
    out.dz = 0;
    if (x < bounds.xMin || x > bounds.xMax || z < bounds.zMin || z > bounds.zMax) return out;
    const cell = grid[Math.floor((z - bounds.zMin) / CELL) * cols + Math.floor((x - bounds.xMin) / CELL)];
    let best = Infinity;
    for (const i of cell) {
      const a = samples[i];
      const b = samples[i + 1];
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      const len2 = ex * ex + ez * ez;
      const f = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / len2));
      const px = x - a.x - ex * f;
      const pz = z - a.z - ez * f;
      const d = Math.hypot(px, pz);
      if (d >= best) continue;
      best = d;
      const len = Math.sqrt(len2);
      out.s = cum[i] + len * f;
      out.t = (px * ez - pz * ex) / len; // positive on one bank, negative on the other
      out.dx = ex / len;
      out.dz = ez / len;
      // Full flow in the channel; it eases off where the river widens into the lake
      out.w = (1 - smoothstep(lerp(half[i], half[i + 1], f), lerp(half[i], half[i + 1], f) + 6, d)) * (1 - smoothstep(length - 14, length + 4, out.s));
    }
    return out;
  }

  // How far downstream the trail crossing is
  const crossS = coords(cross.x, cross.z, {}).s;
  const halfAt = (sv) => half[Math.round(Math.min(1, Math.max(0, sv / length)) * n)];
  return { dist, coords, halfAt, length, crossS, bounds, u, cross, along, side, curve };
}

// The waterfall's layout: just downstream of the trail crossing the river
// tips over config.waterfall.steps lips, each dropping `drop`, and runs on as
// a lower river into the trees. Everything is in river coordinates (s, metres
// downstream from the lake), so the falls follow the river's line:
//   step(s):   0 above the first lip, k after the k-th, steps below the last
//   levelOf(k): the water's height at that step (reads lake.level when called)
//   levelAt(x, z): the water's height at a point beside or in the river
function createFalls(river, lake) {
  const f = config.waterfall;
  const lips = Array.from({ length: f.steps }, (_, k) => river.crossS + f.start + k * f.run);
  const step = (s) => {
    let k = 0;
    for (const lip of lips) if (s >= lip) k++;
    return k;
  };
  const levelOf = (k) => lake.level - k * f.drop;
  const c = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };
  const levelAt = (x, z) => levelOf(step(river.coords(x, z, c).s));

  // A point on the river s metres downstream, `across` metres to its left/right, and the flow there
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  function at(sv, across = 0) {
    const u = Math.min(1, Math.max(0, sv / river.length));
    river.curve.getPointAt(u, p);
    river.curve.getTangentAt(u, tangent);
    return { x: p.x - tangent.z * across, z: p.z + tangent.x * across, dx: tangent.x, dz: tangent.z };
  }

  // Keep grass and plants off the falls, the pools below them and their rocks
  function inside(x, z, margin = 0) {
    if (river.dist(x, z) > 1 + margin) return false;
    river.coords(x, z, c);
    return c.s > lips[0] - 2 && c.s < lips[f.steps - 1] + 12;
  }

  // 0..1: how much (x, z) lies between the approaching trail and the falls,
  // where anything tall would hide them
  function sightline(x, z) {
    const dx = x - river.cross.x;
    const dz = z - river.cross.z;
    const right = dx * river.side.x + dz * river.side.z; // negative = left of the trail
    const ahead = dx * river.along.x + dz * river.along.z; // negative = toward the trailhead
    return (
      smoothstep(-20, -16, right) * (1 - smoothstep(-1.5, -0.8, right)) * smoothstep(-36, -30, ahead) * (1 - smoothstep(-3, -1, ahead))
    );
  }

  return { lips, step, levelOf, levelAt, at, inside, sightline };
}

// The clearing's wildflower patches, each a loose drift of one color.
export function createMeadowCover(world, tier) {
  const { meadow, terrain, trail, palette } = world;
  const f = config.foliage;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'meadow-cover');
  const group = new THREE.Group();
  const blades = createBladeMaterial();
  const TAU = Math.PI * 2;

  // (The meadow's grass is scene/grass.js)

  // Wildflower patches: each a loose drift of one color
  const colors = palette.flowers.map((hex) => new THREE.Color(hex));
  const flowers = [];
  scatterInMeadow(world, rng, { count: Math.round(f.flowerPatches * density), minDist: 3, falloff: 1.6 }, (patch) => {
    const px = patch.x;
    const pz = patch.z;
    const color = colors[Math.floor(rng() * colors.length)];
    const radius = lerp(3, 8, rng());
    for (let i = 0; i < f.flowersPerPatch; i++) {
      const angle = rng() * TAU;
      const r = Math.sqrt(rng()) * radius;
      const x = px + Math.cos(angle) * r;
      const z = pz + Math.sin(angle) * r;
      const size = f.meadowGrassHeight * lerp(0.75, 1.05, rng());
      if (trail.clearance(x, z) < 1.7 || meadow.signedDist(x, z) > 0 || meadow.lake.signedDist(x, z) < 1.5 || meadow.lake.falls.inside(x, z, 1) || meadow.lake.falls.sightline(x, z) > 0.5) continue;
      flowers.push({ x, y: terrain.heightAt(x, z), z, sx: size * 1.2, sy: size, sz: size * 1.2, ry: rng() * TAU, color });
    }
  });
  group.add(buildInstances(buildFlowers(createRng(config.seed, 'meadow-flowers'), palette), blades, flowers));

  return group;
}
