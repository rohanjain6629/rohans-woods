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
// noise, and kept back from the tower and the trail.
function createLakeShape(trail, lookout) {
  const l = config.lake;
  const pools = l.pools.map(([dx, dz, r]) => ({ x: lookout.x + dx, z: lookout.z + dz, r }));
  const k = l.blend;

  // Distance to the shore: negative over the water, positive on land
  function signedDist(x, z) {
    let d = Infinity;
    for (const p of pools) {
      const di = Math.hypot(x - p.x, z - p.z) - p.r;
      // Smooth minimum, so the pools join without a crease
      const h = Math.max(k - Math.abs(d - di), 0) / k;
      d = Math.min(d, di) - h * h * k * 0.25;
    }
    d += (valueNoise(x * 0.06, z * 0.06, 41) - 0.5) * l.wobble;
    d = Math.max(d, l.towerClear - Math.hypot(x - lookout.x, z - lookout.z));
    if (d < l.trailClear) d = Math.max(d, l.trailClear - trail.clearance(x, z));
    return d;
  }

  const bounds = pools.reduce(
    (b, p) => ({
      xMin: Math.min(b.xMin, p.x - p.r - 8),
      xMax: Math.max(b.xMax, p.x + p.r + 8),
      zMin: Math.min(b.zMin, p.z - p.r - 8),
      zMax: Math.max(b.zMax, p.z + p.r + 8),
    }),
    { xMin: Infinity, xMax: -Infinity, zMin: Infinity, zMax: -Infinity },
  );

  // level: the water's height, set by the terrain once it knows the ground
  return { pools, signedDist, bounds, level: 0 };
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
      if (trail.clearance(x, z) < 1.7 || meadow.signedDist(x, z) > 0 || meadow.lake.signedDist(x, z) < 1.5) continue;
      flowers.push({ x, y: terrain.heightAt(x, z), z, sx: size * 1.2, sy: size, sz: size * 1.2, ry: rng() * TAU, color });
    }
  });
  group.add(buildInstances(buildFlowers(createRng(config.seed, 'meadow-flowers'), palette), blades, flowers));

  return group;
}
