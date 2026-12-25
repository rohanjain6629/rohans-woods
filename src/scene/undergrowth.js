import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../config.js';
import { createRng, hash2, lerp } from '../utils/random.js';
import { buildInstances, displace, hashPoint, paint, prepare, scaleUv } from '../utils/geometry.js';
import { buildChunked } from './chunks.js';
import { woodsParts } from './assets.js';
import { getFlatMaterial } from './textures.js';
import { scatterAlongTrail, scatterInMeadow } from './trees/scatter.js';

const TAU = Math.PI * 2;

// The hard clutter of the forest floor: rocks, meadow boulders, fallen logs,
// stumps and dead snags. One InstancedMesh per kind.

function merged(parts) {
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  return geometry;
}

// A faceted lump, a third sunk into the ground, mossy on top
function buildRock(palette, seed) {
  const rock = new THREE.Color(palette.rock);
  const dark = new THREE.Color(palette.rockDark);
  const moss = new THREE.Color(palette.moss);
  const g = prepare(new THREE.IcosahedronGeometry(1, 1));
  displace(g, (v) => v.multiplyScalar(lerp(0.7, 1.2, hashPoint(v, seed))));
  displace(g, (v) => {
    v.y = v.y * 0.62 + 0.25;
  });
  paint(g, (v, c, i) => {
    const face = Math.floor(i / 3);
    c.copy(dark).lerp(rock, hash2(face, 1, seed));
    if (v.y > 0.5) c.lerp(moss, hash2(face, 2, seed) * 0.55);
  });
  scaleUv(g, 2, 2);
  g.computeVertexNormals();
  return g;
}

// A streaked cylinder with pale cut ends, lying along x, one unit long
function buildLog(palette, seed) {
  const bark = new THREE.Color(palette.pineBark);
  const barkDark = new THREE.Color(palette.pineBarkDark);
  const cut = new THREE.Color(palette.cutWood);
  const moss = new THREE.Color(palette.moss);
  const sides = 7;

  const shell = prepare(new THREE.CylinderGeometry(0.27, 0.33, 1, sides, 3, true));
  paint(shell, (v, c, i) => {
    const column = Math.round((Math.atan2(v.z, v.x) / TAU) * sides);
    c.copy(barkDark).lerp(bark, hash2(column, 0, seed) * 0.7 + hash2(Math.floor(i / 3), 1, seed) * 0.3);
    if (v.x > 0.12) c.lerp(moss, hash2(Math.floor(i / 3), 2, seed) * 0.5); // +x becomes the top
  });
  scaleUv(shell, 3, 1);

  const cutPaint = (v, c, i) => c.copy(cut).multiplyScalar(lerp(0.75, 1.05, hash2(Math.floor(i / 3), 3, seed)));
  const top = paint(prepare(new THREE.CircleGeometry(0.27, sides)).rotateX(-Math.PI / 2).translate(0, 0.5, 0), cutPaint);
  const bottom = paint(prepare(new THREE.CircleGeometry(0.33, sides)).rotateX(Math.PI / 2).translate(0, -0.5, 0), cutPaint);

  return merged([shell, top, bottom]).rotateZ(Math.PI / 2).translate(0, 0.2, 0);
}

function buildStump(palette, seed) {
  const bark = new THREE.Color(palette.pineBark);
  const barkDark = new THREE.Color(palette.pineBarkDark);
  const cut = new THREE.Color(palette.cutWood);
  const sides = 7;

  const shell = prepare(new THREE.CylinderGeometry(0.36, 0.55, 0.8, sides, 1, true)).translate(0, 0.4, 0);
  paint(shell, (v, c) => {
    const column = Math.round((Math.atan2(v.z, v.x) / TAU) * sides);
    c.copy(barkDark).lerp(bark, 0.45 + hash2(column, 0, seed) * 0.55);
  });
  scaleUv(shell, 3, 0.5);
  const top = prepare(new THREE.CircleGeometry(0.36, sides)).rotateX(-Math.PI / 2).translate(0, 0.8, 0);
  paint(top, (v, c, i) => c.copy(cut).multiplyScalar(lerp(0.75, 1.05, hash2(Math.floor(i / 3), 3, seed))));

  return merged([shell, top]);
}

// A dead, bare, weathered trunk with a few broken branch stubs
function buildSnag(palette, rng) {
  const wood = new THREE.Color(palette.deadWood);
  const dark = new THREE.Color(palette.pineBarkDark);
  const seed = Math.floor(rng() * 1e6);
  const height = 9;
  const sides = 6;
  const bend = (y) => Math.sin((y / height) * 2.2) * 0.35;

  const woodPaint = (v, c, i) => {
    const column = Math.round((Math.atan2(v.z, v.x) / TAU) * sides);
    c.copy(dark).lerp(wood, 0.55 + hash2(column, 0, seed) * 0.3 + hash2(Math.floor(i / 3), 1, seed) * 0.15);
  };

  const trunk = prepare(new THREE.CylinderGeometry(0.05, 0.22, height, sides, 5, true)).translate(0, height / 2, 0);
  paint(trunk, woodPaint);
  displace(trunk, (v) => {
    v.x += bend(v.y);
  });
  scaleUv(trunk, 3, 0.6);
  const parts = [trunk];

  for (let b = 0; b < 5; b++) {
    const y = lerp(3.2, 8, rng());
    const length = lerp(1, 2.4, rng());
    const stub = prepare(new THREE.ConeGeometry(0.07, length, 4, 1, true)).translate(0, length / 2, 0);
    paint(stub, woodPaint);
    stub.rotateZ(-lerp(0.7, 1.3, rng())).rotateY(rng() * TAU).translate(bend(y), y, 0);
    parts.push(stub);
  }
  return merged(parts);
}

// Fallen leaves lying flat on the forest floor, thickest at the trail's edges
function createLitter(world, rng, count) {
  const leaf = new THREE.BufferGeometry();
  // A pointed oval, curled up a little at its edges
  const rim = [[0, -0.09], [0.026, -0.045], [0.034, 0.01], [0.018, 0.055], [0, 0.1], [-0.018, 0.055], [-0.034, 0.01], [-0.026, -0.045]];
  const points = [];
  rim.forEach(([x, z], i) => {
    const [nx, nz] = rim[(i + 1) % rim.length];
    points.push(0, 0, 0, nx, Math.abs(nx) * 0.25, nz, x, Math.abs(x) * 0.25, z);
  });
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  leaf.computeVertexNormals();
  const colors = config.undergrowth.litterColors.map((hex) => new THREE.Color(hex));
  const items = [];
  scatterAlongTrail(world, rng, { count, minDist: 0.9, maxDist: 10, falloff: 1.9, avoidProps: false }, (s) => {
    items.push({
      x: s.x,
      y: s.y + (s.dist < 1.5 ? 0.09 : 0.045),
      z: s.z,
      s: lerp(0.6, 1.15, rng()),
      rx: (rng() - 0.5) * 0.3,
      ry: rng() * TAU,
      color: colors[Math.floor(rng() * colors.length)],
    });
  });
  return buildChunked([{ geometry: leaf, material: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) }], items, { size: 30 });
}

export function createUndergrowth(world, tier) {
  const { palette } = world;
  const u = config.undergrowth;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'undergrowth');
  const material = getFlatMaterial();
  const group = new THREE.Group();
  const n = (count) => Math.round(count * density);

  const tint = () => {
    const v = lerp(0.8, 1.12, rng());
    return new THREE.Color(v, v, v);
  };

  // Rocks: small beside the trail, larger further out
  const rocks = [];
  // glow lifts boulders that sit backlit in the open meadow
  const addRock = (s, size, glow = 1) => {
    rocks.push({
      x: s.x,
      y: s.y - size * 0.1,
      z: s.z,
      sx: size * lerp(0.8, 1.4, rng()),
      sy: size * lerp(0.7, 1.2, rng()),
      sz: size * lerp(0.8, 1.4, rng()),
      ry: rng() * TAU,
      color: tint().multiplyScalar(glow),
    });
  };
  scatterAlongTrail(world, rng, { count: n(u.rocks), minDist: 2, maxDist: 42, falloff: 1.8 }, (s) => {
    addRock(s, Math.min(lerp(0.25, 1.3, rng() ** 2), (s.dist - 1.3) * 0.8));
  });
  // Boulders scattered across the meadow
  scatterInMeadow(world, rng, { count: n(u.boulders), minDist: 6 }, (s) => {
    addRock(s, Math.min(lerp(1.2, 3.2, rng() ** 1.5), (s.dist - 2.5) * 0.6), 1.35);
  });
  // The downloaded rocks and logs where there are models (not on the low tier)
  const models = world.assets && tier !== 'low' ? world.assets : null;
  // Spread items over models, scaling each so `size(item)` is its height (or length, for logs)
  const asModels = (names, items, size, along = 'y') => {
    const list = names.map((name) => models.get(name)).filter(Boolean);
    const lists = list.map(() => []);
    for (const item of items) {
      const k = Math.floor(rng() * list.length);
      const model = list[k];
      const native = along === 'y' ? model.size.y : Math.max(model.size.x, model.size.z);
      const f = size(item) / native;
      const jitter = (axis) => (item[axis] / (item.sy || 1)) ** 0.5;
      lists[k].push({ ...item, sx: f * jitter('sx'), sy: f, sz: f * jitter('sz') });
    }
    list.forEach((model, k) => group.add(buildChunked(woodsParts(model), lists[k], { size: 48, castShadow: Boolean(world.shadows) })));
  };
  if (models) asModels(config.undergrowth.rockModels, rocks, (r) => r.sy * 0.9);
  else group.add(buildInstances(buildRock(palette, 7), material, rocks));

  // Fallen logs: far enough out that neither end reaches the trail
  const logs = [];
  scatterAlongTrail(world, rng, { count: n(u.logs), minDist: 8.5, maxDist: 42, falloff: 1.4 }, (s) => {
    const thickness = lerp(0.8, 1.4, rng());
    logs.push({ x: s.x, y: s.y, z: s.z, sx: lerp(4, 7.5, rng()), sy: thickness, sz: thickness, ry: rng() * TAU, color: tint() });
  });
  if (models) asModels(config.undergrowth.logModels, logs.map((l) => ({ ...l, sy: l.sx, sx: l.sx, sz: l.sx })), (l) => l.sy, 'length');
  else group.add(buildInstances(buildLog(palette, 11), material, logs));

  const stumps = [];
  scatterAlongTrail(world, rng, { count: n(u.stumps), minDist: 5, maxDist: 38, falloff: 1.4 }, (s) => {
    const size = lerp(0.7, 1.2, rng());
    stumps.push({ x: s.x, y: s.y - 0.1, z: s.z, sx: size, sy: lerp(0.6, 1.4, rng()), sz: size, ry: rng() * TAU, color: tint() });
  });
  group.add(buildInstances(buildStump(palette, 13), material, stumps));

  // Deadfall close by: short logs and low stumps just off the trail
  const nearLogs = [];
  scatterAlongTrail(world, rng, { count: n(u.nearLogs), minDist: 3.4, maxDist: 11, falloff: 1.3 }, (s) => {
    const size = lerp(1.4, 2.8, rng());
    nearLogs.push({ x: s.x, y: s.y - 0.04, z: s.z, sx: size, sy: size, sz: size, ry: rng() * TAU, color: tint() });
  });
  const nearStumps = [];
  scatterAlongTrail(world, rng, { count: n(u.nearStumps), minDist: 2.7, maxDist: 10, falloff: 1.4 }, (s) => {
    const size = lerp(0.45, 0.85, rng());
    nearStumps.push({ x: s.x, y: s.y - 0.06, z: s.z, sx: size, sy: lerp(0.4, 0.9, rng()), sz: size, ry: rng() * TAU, color: tint() });
  });
  if (models) asModels(u.logModels, nearLogs, (l) => l.sy, 'length');
  else group.add(buildInstances(buildLog(palette, 17), material, nearLogs.map((l) => ({ ...l, sy: 0.7, sz: 0.7 }))));
  group.add(buildInstances(buildStump(palette, 19), material, nearStumps));

  group.add(createLitter(world, rng, n(u.litter)));

  const snags = [];
  scatterAlongTrail(
    world,
    rng,
    { count: n(u.snags), minDist: config.trees.corridor + 2.5, maxDist: 55, falloff: 1.3 },
    (s) => {
      snags.push({ x: s.x, y: s.y - 0.15, z: s.z, s: lerp(0.75, 1.35, rng()), ry: rng() * TAU, rz: (rng() - 0.5) * 0.2, color: tint() });
    },
  );
  group.add(buildInstances(buildSnag(palette, createRng(config.seed, 'snag')), material, snags));

  return group;
}
