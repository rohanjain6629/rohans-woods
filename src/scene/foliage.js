import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../config.js';
import { createRng, hash2, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { buildInstances, displace, fromTriangles, hashPoint, paint, prepare } from '../utils/geometry.js';
import { aspenWeight } from './zones.js';
import { getFlatMaterial } from './textures.js';
import { scatterAlongTrail } from './trees/scatter.js';
import { buildChunked } from './chunks.js';
import { woodsParts } from './assets.js';

const TAU = Math.PI * 2;

// The soft clutter of the forest floor: grass clumps, ferns, shrubs and small
// wildflowers along the trail's edges and off into the trees. Everything is
// instanced; grass, ferns and flowers sway in a shared wind.

export const windUniforms = {
  uTime: { value: 0 },
  uWind: { value: config.wind.strength },
};

// Make an instanced material sway: vertices swing further the higher they sit
// in the plant, in gusts that roll across the ground.
export function swaying(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
          float gust = sin(uTime * 1.7 + root.x * 0.35 + root.z * 0.27)
            + 0.5 * sin(uTime * 3.1 + root.x * 0.9 - root.z * 0.6);
          float bend = position.y * position.y * uWind * gust;
          transformed.x += bend;
          transformed.z += bend * 0.6;
        #endif`,
      );
  };
  return material;
}

// Unlit, vertex-colored, swaying: for grass and flowers, whose thin blades
// would shade unevenly if lit.
export function createBladeMaterial() {
  const material = swaying(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  blades.push(material);
  return material;
}

const blades = [];

// Being unlit, blades don't see the light change through the day: tint them to match
export function tintBlades(color) {
  for (const material of blades) material.color.copy(color);
}

function coloredGeometry(positions, colors) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

// A tuft of grass, one unit tall: single-triangle blades fanning out of a
// small patch, dark at the root and light at the tip.
export function buildTuft(rng, { blades, radius, lean, base, tip }) {
  const positions = [];
  const colors = [];
  const root = new THREE.Color();
  const top = new THREE.Color();

  for (let b = 0; b < blades; b++) {
    const angle = rng() * TAU;
    const r = rng() * radius;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const h = lerp(0.55, 1, rng());
    const w = lerp(0.028, 0.055, rng());
    const dir = angle + (rng() - 0.5) * 1.5;
    const reach = lean * h * rng();
    const px = -Math.sin(dir) * w;
    const pz = Math.cos(dir) * w;
    positions.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(dir) * reach, h, cz + Math.sin(dir) * reach);

    const shade = lerp(0.8, 1.15, rng());
    root.copy(base).multiplyScalar(shade);
    top.copy(tip).multiplyScalar(shade);
    colors.push(root.r, root.g, root.b, root.r, root.g, root.b, top.r, top.g, top.b);
  }
  return coloredGeometry(positions, colors);
}

// A little cluster of wildflowers, one unit tall: thin stems with faceted
// white heads. The instance color tints the heads.
export function buildFlowers(rng, palette) {
  const positions = [];
  const colors = [];
  // Pale stems: the instance color tints them too, and a dark stem would go black
  const stem = new THREE.Color(0.55, 0.75, 0.4);
  const head = new THREE.OctahedronGeometry(0.06, 0).attributes.position;

  for (let k = 0; k < 5; k++) {
    const ox = (rng() - 0.5) * 0.7;
    const oz = (rng() - 0.5) * 0.7;
    const h = lerp(0.6, 1, rng());
    positions.push(ox - 0.01, 0, oz, ox + 0.01, 0, oz, ox, h, oz);
    for (let i = 0; i < 3; i++) colors.push(stem.r, stem.g, stem.b);

    for (let i = 0; i < head.count; i++) {
      positions.push(head.getX(i) + ox, head.getY(i) + h, head.getZ(i) + oz);
      const shade = lerp(0.82, 1, hash2(Math.floor(i / 3), k, 3));
      colors.push(shade, shade, shade);
    }
  }
  return coloredGeometry(positions, colors);
}

// A fern: arching, tapering fronds radiating from the root
function buildFern(rng, palette) {
  const dark = new THREE.Color(palette.fern);
  const light = new THREE.Color(palette.fernLight);
  const corners = [];
  const fronds = 7;
  const steps = 4;

  for (let f = 0; f < fronds; f++) {
    const angle = (f / fronds) * TAU + (rng() - 0.5) * 0.5;
    const length = lerp(0.8, 1.25, rng());
    const rise = lerp(0.35, 0.6, rng());
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const at = (t, sideSign) => {
      const out = t * length;
      const w = (0.17 * (1 - t) + 0.015) * sideSign;
      return [dx * out - dz * w, Math.sin(t * Math.PI * 0.85) * rise, dz * out + dx * w];
    };
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      corners.push(...at(t0, -1), ...at(t0, 1), ...at(t1, -1), ...at(t0, 1), ...at(t1, 1), ...at(t1, -1));
    }
  }

  const g = fromTriangles(corners);
  paint(g, (v, c, i) => {
    const reach = Math.min(1, Math.hypot(v.x, v.z));
    c.copy(dark).lerp(light, reach * 0.7 + hash2(Math.floor(i / 3), 1, 5) * 0.3);
  });
  g.computeVertexNormals();
  return g;
}

// A shrub: a few squashed, faceted blobs, lighter on top
function buildShrub(rng, palette) {
  const dark = new THREE.Color(palette.shrub);
  const light = new THREE.Color(palette.shrubLight);
  const parts = [];

  for (let k = 0; k < 4; k++) {
    const seed = 100 + k * 13;
    const blob = prepare(new THREE.IcosahedronGeometry(1, 0));
    displace(blob, (v) => v.multiplyScalar(lerp(0.78, 1.2, hashPoint(v, seed))));
    paint(blob, (v, c, i) => {
      const face = hash2(Math.floor(i / 3), 2, seed);
      c.copy(dark).lerp(light, smoothstep(-0.6, 0.9, v.y) * 0.75 + face * 0.25);
    });
    blob.scale(lerp(0.45, 0.75, rng()), lerp(0.35, 0.6, rng()), lerp(0.45, 0.75, rng()));
    blob.rotateY(rng() * TAU);
    blob.translate((rng() - 0.5) * 0.9, lerp(0.25, 0.55, rng()), (rng() - 0.5) * 0.9);
    parts.push(blob);
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

export function createFoliage(world, tier) {
  const { palette } = world;
  const f = config.foliage;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'foliage');
  const group = new THREE.Group();
  const n = (count) => Math.round(count * density);
  const blades = createBladeMaterial();

  const flowerColors = palette.flowers.map((hex) => new THREE.Color(hex));
  const gray = (min, max) => {
    const v = lerp(min, max, rng());
    return new THREE.Color(v, v, v);
  };

  // (The grass itself is scene/grass.js)

  // --- Wildflowers: sparse little clusters, one color each ---
  const flowers = [];
  scatterAlongTrail(world, rng, { count: n(f.flowers), minDist: 1.6, maxDist: 20, falloff: 1.8, avoidProps: false }, (s) => {
    const size = lerp(0.35, 0.6, rng()) * lerp(1, 1.5, aspenWeight(s.u));
    const color = flowerColors[Math.floor(rng() * flowerColors.length)];
    flowers.push({ x: s.x, y: s.y - 0.02, z: s.z, sx: size * 1.4, sy: size, sz: size * 1.4, ry: rng() * TAU, color });
  });
  group.add(buildInstances(buildFlowers(createRng(config.seed, 'flowers'), palette), blades, flowers));

  if (world.assets && tier !== 'low') {
    addModelCover(world, rng, group, n);
    return group;
  }

  // --- Ferns ---
  const ferns = [];
  scatterAlongTrail(world, rng, { count: n(f.ferns), minDist: 2.1, maxDist: 26, falloff: 2 }, (s) => {
    ferns.push({ x: s.x, y: s.y, z: s.z, s: lerp(0.7, 1.5, rng()), ry: rng() * TAU, color: gray(0.8, 1.15) });
  });
  const fernMaterial = swaying(getFlatMaterial().clone());
  group.add(buildInstances(buildFern(createRng(config.seed, 'fern'), palette), fernMaterial, ferns));

  // --- Shrubs ---
  const shrubs = [];
  scatterAlongTrail(world, rng, { count: n(f.shrubs), minDist: 3.1, maxDist: 36, falloff: 1.6 }, (s) => {
    const size = lerp(0.6, 1.6, rng());
    shrubs.push({ x: s.x, y: s.y - 0.1, z: s.z, sx: size, sy: size * lerp(0.8, 1.2, rng()), sz: size, ry: rng() * TAU, color: gray(0.8, 1.15) });
  });
  group.add(buildInstances(buildShrub(createRng(config.seed, 'shrub'), palette), getFlatMaterial(), shrubs));

  return group;
}

// The downloaded ground cover (public/models/woods.glb): fern beds, bushes and
// leafy plants, tall and dry grass clumps at the trail's sunny edges, and dry
// branches on the forest floor. Each list is spread across its models.
function addModelCover(world, rng, group, n) {
  const { assets } = world;
  const c = config.cover;
  const value = (min, max, warm = 0) => {
    const v = lerp(min, max, rng());
    return new THREE.Color(v * (1 + warm), v, v * (1 - warm));
  };
  const swayed = new Set();

  function place(names, items, { sway = false, shadow = false } = {}) {
    const models = names.map((name) => assets.get(name)).filter(Boolean);
    if (!models.length) return;
    const lists = models.map(() => []);
    for (const item of items) lists[Math.floor(rng() * models.length)].push(item);
    models.forEach((model, i) => {
      const parts = woodsParts(model);
      if (sway) for (const part of parts) if (!swayed.has(part.material)) (swaying(part.material), swayed.add(part.material));
      group.add(buildChunked(parts, lists[i], { size: c.chunk, castShadow: shadow && world.shadows }));
    });
  }

  // Fern beds: in drifts under the trees, thickest among the pines
  const ferns = [];
  scatterAlongTrail(world, rng, { count: n(c.ferns), minDist: 2, maxDist: 28, falloff: 1.8 }, (s) => {
    const drift = valueNoise(s.x * 0.08, s.z * 0.08, 91);
    if (rng() > lerp(0.25, 1, drift) * lerp(1, 0.55, aspenWeight(s.u))) return;
    ferns.push({ x: s.x, y: s.y - 0.02, z: s.z, s: lerp(c.fernSize[0], c.fernSize[1], rng()), ry: rng() * TAU, color: value(0.95, 1.3) });
  });
  place(c.fernModels, ferns, { sway: true });

  // Bushes and leafy plants: the middle layer between the trees
  const bushes = [];
  scatterAlongTrail(world, rng, { count: n(c.bushes), minDist: 2.8, maxDist: 36, falloff: 1.5 }, (s) => {
    const size = lerp(c.bushSize[0], c.bushSize[1], rng());
    bushes.push({ x: s.x, y: s.y - 0.05, z: s.z, sx: size, sy: size * lerp(0.85, 1.2, rng()), sz: size, ry: rng() * TAU, color: value(0.85, 1.1, 0.04).multiplyScalar(c.bushTint) });
  });
  place(c.bushModels, bushes, { shadow: true });

  // Tall green grass clumps, and dry yellow wisps on the sunny edges
  const tall = [];
  const dry = [];
  scatterAlongTrail(world, rng, { count: n(c.clumps), minDist: 2, maxDist: 16, falloff: 1.6, where: 'any', avoidProps: false }, (s) => {
    if (world.keepClear.some((k) => Math.hypot(s.x - k.x, s.z - k.z) < k.r)) return; // not over a sign or a stone stack
    if (world.meadow.lake.falls.sightline(s.x, s.z) > 0.5) return;
    const sunny = Math.max(aspenWeight(s.u), smoothstep(10, -10, world.meadow.signedDist(s.x, s.z)));
    const size = lerp(c.clumpSize[0], c.clumpSize[1], rng()) * lerp(0.7, 1, smoothstep(2, 5, s.dist));
    const item = { x: s.x, y: s.y - 0.03, z: s.z, s: size, ry: rng() * TAU, color: value(0.9, 1.15) };
    // In the meadow they're all dry; elsewhere more of them the sunnier it is
    if (world.meadow.signedDist(s.x, s.z) < 0 || rng() < lerp(0.25, 0.65, sunny)) dry.push(item);
    else tall.push({ ...item, color: item.color.multiplyScalar(c.tallTint) });
  });
  place(c.tallModels, tall, { sway: true });
  place(c.dryModels, dry, { sway: true });

  // Saplings: young pines (and birches in the aspen grove) at eye level
  const pines = [];
  const birches = [];
  scatterAlongTrail(world, rng, { count: n(c.saplings), minDist: 3.2, maxDist: 30, falloff: 1.4 }, (s) => {
    const birch = rng() < aspenWeight(s.u);
    const names = birch ? config.trees.models.aspens : config.trees.models.pines;
    const model = assets.get(names[Math.floor(rng() * names.length)]);
    if (!model) return;
    const height = lerp(c.saplingHeight[0], c.saplingHeight[1], rng() ** 1.4);
    (birch ? birches : pines).push({ x: s.x, y: s.y - 0.05, z: s.z, s: height / model.size.y, ry: rng() * TAU, color: value(0.85, 1.1), name: model });
  });
  for (const list of [pines, birches]) {
    const byModel = new Map();
    for (const item of list) {
      if (!byModel.has(item.name)) byModel.set(item.name, []);
      byModel.get(item.name).push(item);
    }
    for (const [model, items] of byModel) group.add(buildChunked(woodsParts(model), items, { size: c.chunk, castShadow: world.shadows }));
  }

  // Dry branches on the forest floor
  const branches = [];
  scatterAlongTrail(world, rng, { count: n(c.branches), minDist: 1.8, maxDist: 24, falloff: 1.5 }, (s) => {
    const size = lerp(c.branchSize[0], c.branchSize[1], rng());
    branches.push({ x: s.x, y: s.y + 0.01, z: s.z, s: size, ry: rng() * TAU, color: value(0.8, 1.05) });
  });
  place(c.branchModels, branches);
}

// Advance the wind. Call once per frame.
export function updateWind(time) {
  windUniforms.uTime.value = time * config.wind.speed;
  windUniforms.uWind.value = config.wind.strength;
}
