import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../config.js';
import { createRng, hash2, lerp, smoothstep } from '../utils/random.js';
import { buildInstances, displace, fromTriangles, hashPoint, paint, prepare } from '../utils/geometry.js';
import { aspenWeight } from './zones.js';
import { getFlatMaterial } from './textures.js';
import { scatterAlongTrail } from './trees/scatter.js';

const TAU = Math.PI * 2;

// The soft clutter of the forest floor: grass clumps, ferns, shrubs and small
// wildflowers along the trail's edges and off into the trees. Everything is
// instanced; grass, ferns and flowers sway in a shared wind.

const windUniforms = {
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

  const grassBase = new THREE.Color(palette.grass).multiplyScalar(f.brightness);
  const grassTip = new THREE.Color(palette.grassTip).multiplyScalar(f.brightness);
  const flowerColors = palette.flowers.map((hex) => new THREE.Color(hex));
  const gray = (min, max) => {
    const v = lerp(min, max, rng());
    return new THREE.Color(v, v, v);
  };

  // --- Grass clumps along the trail's edges: short under the pines, tall in the aspens ---
  const grass = [];
  scatterAlongTrail(world, rng, { count: n(f.grass), minDist: 1.55, maxDist: 26, falloff: 2.2, avoidProps: false }, (s) => {
    const aspen = aspenWeight(s.u);
    const keep = rng() < lerp(0.75, 1, aspen);
    const height = lerp(0.3, 0.6, rng()) * lerp(1, 1.8, aspen);
    const width = lerp(0.9, 1.5, rng());
    const value = lerp(0.6, 0.8, rng()) * lerp(1, 1.35, aspen);
    if (keep) {
      grass.push({ x: s.x, y: s.y - 0.03, z: s.z, sx: width, sy: height, sz: width, ry: rng() * TAU, color: new THREE.Color(value, value, value * 0.9) });
    }
  });
  const tuft = buildTuft(createRng(config.seed, 'tuft'), { blades: 10, radius: 0.24, lean: 0.45, base: grassBase, tip: grassTip });
  group.add(buildInstances(tuft, blades, grass));

  // --- Wildflowers: sparse little clusters, one color each ---
  const flowers = [];
  scatterAlongTrail(world, rng, { count: n(f.flowers), minDist: 1.6, maxDist: 20, falloff: 1.8, avoidProps: false }, (s) => {
    const size = lerp(0.35, 0.6, rng()) * lerp(1, 1.5, aspenWeight(s.u));
    const color = flowerColors[Math.floor(rng() * flowerColors.length)];
    flowers.push({ x: s.x, y: s.y - 0.02, z: s.z, sx: size * 1.4, sy: size, sz: size * 1.4, ry: rng() * TAU, color });
  });
  group.add(buildInstances(buildFlowers(createRng(config.seed, 'flowers'), palette), blades, flowers));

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

// Advance the wind. Call once per frame.
export function updateWind(time) {
  windUniforms.uTime.value = time * config.wind.speed;
  windUniforms.uWind.value = config.wind.strength;
}
