import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../../config.js';
import { clamp, hash2, lerp } from '../../utils/random.js';
import { displace, paint, prepare, scaleUv, softNormals } from '../../utils/geometry.js';

const TAU = Math.PI * 2;

// One pine as a single merged geometry, standing on y = 0: a streaked,
// flared trunk and a stack of ragged, drooping bough cones.
export function buildPineGeometry(rng, palette) {
  const p = config.trees.pine;
  const height = lerp(p.heightMin, p.heightMax, rng());
  const radius = lerp(p.trunkMin, p.trunkMax, rng());
  const seed = Math.floor(rng() * 1e6);

  const bark = new THREE.Color(palette.pineBark);
  const barkDark = new THREE.Color(palette.pineBarkDark);
  const deep = new THREE.Color(palette.pineDeep);
  const sunlit = deep.clone().lerp(new THREE.Color(palette.pineSage), p.sunlit);
  const parts = [];

  // --- Trunk: flared at the root, with bark streaks running up its columns ---
  const sides = 7;
  const trunk = prepare(new THREE.CylinderGeometry(radius * 0.2, radius, height, sides, 6, true));
  trunk.translate(0, height / 2, 0);
  paint(trunk, (v, c, i) => {
    const column = Math.round((Math.atan2(v.z, v.x) / TAU) * sides);
    const streak = hash2(column, 0, seed);
    const face = hash2(Math.floor(i / 3), 1, seed);
    c.copy(barkDark).lerp(bark, streak * 0.85 + face * 0.08);
  });
  displace(trunk, (v) => {
    const flare = 1 + Math.max(0, 1 - v.y / 1.2) * 0.7;
    v.x *= flare;
    v.z *= flare;
  });
  scaleUv(trunk, 3, 0.6);
  // Round, not faceted: normals straight out from the trunk's axis
  softNormals(trunk, (v, n) => n.set(v.x, 0.1, v.z), 0.05);
  parts.push(trunk);

  // --- Boughs: stacked open cones, widest at the bottom ---
  const tiers = p.tiers + (rng() < 0.5 ? 1 : 0);
  const crown = height * lerp(p.crownMin, p.crownMax, rng());
  const tierHeight = ((height - crown) / tiers) * 2;
  const segments = 9;

  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const tierRadius = lerp(p.boughRadius, p.boughRadius * 0.28, f) * lerp(0.88, 1.12, rng());
    const tierSeed = seed + (i + 1) * 31;
    const cone = prepare(new THREE.ConeGeometry(tierRadius, tierHeight, segments, 1, true));

    // Ragged skirt: every rim corner gets its own reach and droop
    displace(cone, (v) => {
      if (v.y > 0) return; // the tip
      const corner = Math.round((Math.atan2(v.z, v.x) / TAU) * segments);
      const reach = lerp(0.66, 1.12, hash2(corner, 2, tierSeed));
      v.x *= reach;
      v.z *= reach;
      v.y -= hash2(corner, 3, tierSeed) * tierHeight * 0.22;
    });
    // Sunlit at the rim, deep green up under the tier above
    paint(cone, (v, c, index) => {
      const up = clamp((v.y + tierHeight / 2) / tierHeight, 0, 1);
      const face = hash2(Math.floor(index / 3), 4, tierSeed);
      c.copy(sunlit).lerp(deep, Math.min(1, up * 1.3)).multiplyScalar(lerp(0.96, 1.04, face));
    });
    scaleUv(cone, 4, 2);
    // Each tier shades as one soft mass: normals out from the trunk and up
    softNormals(cone, (v, n) => {
      const out = Math.hypot(v.x, v.z) || 1;
      n.set(v.x / out, p.canopyLift, v.z / out);
    });

    cone.rotateZ((rng() - 0.5) * 0.14);
    cone.rotateY(rng() * TAU);
    cone.translate(
      (rng() - 0.5) * 0.35,
      lerp(crown, height * 0.84, f) + tierHeight / 2,
      (rng() - 0.5) * 0.35,
    );
    parts.push(cone);
  }

  // The parts carry their own normals
  return mergeGeometries(parts);
}
