import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep } from '../utils/random.js';
import { buildInstances } from '../utils/geometry.js';
import { buildFlowers, buildTuft, createBladeMaterial } from './foliage.js';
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

  return { center, lookout, lookoutFacing: tangent, radiusAt, signedDist, hillAt };
}

// What grows in the clearing: waist-high swaying grass, thickest beside the
// trail, and wildflower patches of one color each.
export function createMeadowCover(world, tier) {
  const { meadow, terrain, trail, palette } = world;
  const f = config.foliage;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'meadow-cover');
  const group = new THREE.Group();
  const blades = createBladeMaterial();
  const TAU = Math.PI * 2;

  const base = new THREE.Color(palette.meadowGrass).multiplyScalar(f.brightness * 0.8);
  const tip = new THREE.Color(palette.meadowGold).multiplyScalar(f.brightness * 1.1);

  const grass = [];
  const addTuft = (s, spread) => {
    // Shorter right at the trail's edge so it frames the path instead of walling it in
    const height = f.meadowGrassHeight * lerp(0.65, 1.15, rng()) * lerp(0.45, 1, smoothstep(1.6, 3.6, s.dist));
    const width = lerp(1, 1.6, rng()) * spread;
    const value = lerp(0.85, 1.15, rng());
    const warmth = (rng() - 0.5) * 0.2;
    grass.push({
      x: s.x,
      y: s.y - 0.03,
      z: s.z,
      sx: width,
      sy: height,
      sz: width,
      ry: rng() * TAU,
      color: new THREE.Color(value * (1 + warmth), value, value * (1 - warmth)),
    });
  };

  // Thick beside the trail, where the camera is...
  const total = Math.round(f.meadowGrass * density);
  const reach = config.meadow.radius * 1.25;
  scatterAlongTrail(
    world,
    rng,
    { count: Math.round(total * 0.5), minDist: 1.6, maxDist: 34, falloff: 1.5, where: 'meadow', zFrom: meadow.center.z + reach, zTo: meadow.center.z - reach },
    (s) => addTuft(s, 1),
  );
  // ...and broader, sparser tufts out to the treeline
  scatterInMeadow(world, rng, { count: Math.round(total * 0.5), minDist: 1.6, inset: -6 }, (s) => addTuft(s, 1.4));

  const tuft = buildTuft(createRng(config.seed, 'meadow-tuft'), { blades: 10, radius: 0.32, lean: 0.4, base, tip });
  group.add(buildInstances(tuft, blades, grass));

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
      if (trail.clearance(x, z) < 1.7 || meadow.signedDist(x, z) > 0) continue;
      flowers.push({ x, y: terrain.heightAt(x, z), z, sx: size * 1.2, sy: size, sz: size * 1.2, ry: rng() * TAU, color });
    }
  });
  group.add(buildInstances(buildFlowers(createRng(config.seed, 'meadow-flowers'), palette), blades, flowers));

  return group;
}
