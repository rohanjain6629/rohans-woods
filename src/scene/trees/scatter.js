import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng, lerp } from '../../utils/random.js';
import { buildInstances } from '../../utils/geometry.js';
import { aspenWeight, treeDensity } from '../zones.js';
import { getSoftMaterial } from '../textures.js';
import { buildPineGeometry } from './pine.js';
import { buildAspenGeometry } from './aspen.js';

const TAU = Math.PI * 2;
// Shared between calls: copy what you need inside place()
const spot = { x: 0, y: 0, z: 0, u: 0, dist: 0 };

function offer(world, x, z, u, minDist, place, avoidProps = true) {
  const { trail, terrain } = world;
  if (avoidProps) {
    // Keep stop props, and the view of them from their stops, unobstructed
    for (const c of world.keepClear) if (Math.hypot(x - c.x, z - c.z) < c.r) return;
  }
  if (x < terrain.xMin + 2 || x > terrain.xMax - 2 || z < terrain.zMin + 2 || z > terrain.zMax - 2) return;
  if (world.meadow.lake.signedDist(x, z) < config.lake.margin) return; // nothing grows in the lake
  const dist = trail.clearance(x, z);
  if (dist < minDist) return; // inside the trail corridor (true distance, so bends stay clear)
  spot.x = x;
  spot.z = z;
  spot.y = terrain.heightAt(x, z);
  spot.u = u;
  spot.dist = dist;
  place(spot);
}

// Random spots beside the trail, crowding it more as `falloff` rises.
// where: 'forest' skips the meadow clearing, 'meadow' keeps only it, 'any' takes both.
// zFrom / zTo narrow the stretch of trail covered (defaults: the whole ground).
export function scatterAlongTrail(world, rng, opts, place) {
  const { trail, terrain, meadow } = world;
  const { count, minDist, maxDist, falloff = 1, where = 'forest', zFrom = terrain.zMax, zTo = terrain.zMin, avoidProps } = opts;
  for (let i = 0; i < count; i++) {
    const z = lerp(zFrom, zTo, rng());
    const sideSign = rng() < 0.5 ? -1 : 1;
    const lateral = minDist + Math.pow(rng(), falloff) * (maxDist - minDist);
    const s = trail.sampleAtZ(z);
    const x = s.x + sideSign * lateral;
    if (where !== 'any' && meadow.signedDist(x, z) < 0 !== (where === 'meadow')) continue;
    offer(world, x, z, s.u, minDist, place, avoidProps);
  }
}

// Random spots inside the meadow clearing. `falloff` > 1 crowds the center.
export function scatterInMeadow(world, rng, { count, minDist, falloff = 1, inset = 4 }, place) {
  const { trail, meadow } = world;
  for (let i = 0; i < count; i++) {
    const angle = rng() * TAU;
    const r = Math.pow(rng(), falloff * 0.5) * (meadow.radiusAt(angle) - inset);
    const x = meadow.center.x + Math.cos(angle) * r;
    const z = meadow.center.z + Math.sin(angle) * r;
    offer(world, x, z, trail.sampleAtZ(z).u, minDist, place);
  }
}

// Random spots in the ring just outside the clearing: the treeline.
export function scatterRing(world, rng, { count, width, minDist, falloff = 1.4 }, place) {
  const { trail, meadow } = world;
  for (let i = 0; i < count; i++) {
    const angle = rng() * TAU;
    const r = meadow.radiusAt(angle) + 1 + Math.pow(rng(), falloff) * width;
    const x = meadow.center.x + Math.cos(angle) * r;
    const z = meadow.center.z + Math.sin(angle) * r;
    offer(world, x, z, trail.sampleAtZ(z).u, minDist, place);
  }
}

// Every tree: pines and aspens by zone along the trail, the treeline ringing
// the meadow, the meadow's lone trees, and a blob shadow under each.
export function createForest(world, tier) {
  const { terrain, meadow, palette } = world;
  const t = config.trees;
  const rng = createRng(config.seed, 'trees');
  const group = new THREE.Group();

  const species = {
    pine: { cfg: t.pine, build: buildPineGeometry },
    aspen: { cfg: t.aspen, build: buildAspenGeometry },
  };
  for (const [name, sp] of Object.entries(species)) {
    sp.geometries = [];
    sp.lists = [];
    for (let v = 0; v < t.variants; v++) {
      sp.geometries.push(sp.build(createRng(config.seed, `${name}-${v}`), palette));
      sp.lists.push([]);
    }
  }

  const shadows = [];

  function plant(kind, x, z, scale) {
    const sp = species[kind];
    const y = terrain.heightAt(x, z);
    const variant = Math.floor(rng() * t.variants);
    const value = lerp(0.82, 1.12, rng());
    const warmth = (rng() - 0.5) * 0.14;
    sp.lists[variant].push({
      x,
      y: y - 0.15,
      z,
      s: scale,
      ry: rng() * TAU,
      color: new THREE.Color(value * (1 + warmth), value, value * (1 - warmth)),
    });
    shadows.push({ x, z, radius: sp.cfg.shadow * scale * lerp(0.85, 1.15, rng()) });
  }

  const sizeOf = (kind) => lerp(species[kind].cfg.scaleMin, species[kind].cfg.scaleMax, rng());

  const total = config.quality[tier].trees;
  const ringCount = Math.round(total * t.ringShare);

  // Along the trail
  scatterAlongTrail(
    world,
    rng,
    { count: total - ringCount, minDist: t.corridor, maxDist: t.corridor + t.spread, falloff: t.falloff },
    (s) => {
      const keep = rng() < treeDensity(s.u);
      const kind = rng() < aspenWeight(s.u) ? 'aspen' : 'pine';
      // Pines right beside the trail roof it over with their lowest boughs: keep fewer
      const roofs = kind === 'pine' && s.dist < t.corridor + 3 && rng() > t.pine.nearThin;
      if (keep && !roofs) plant(kind, s.x, s.z, sizeOf(kind));
    },
  );

  // The meadow's treeline, left thinner on the side the trail comes in from
  const entryZ = meadow.center.z + config.meadow.radius * 0.7;
  scatterRing(world, rng, { count: ringCount, width: config.meadow.treelineWidth, minDist: t.corridor }, (s) => {
    const keep = s.z < entryZ || rng() < 0.4;
    const kind = rng() < t.ringAspens ? 'aspen' : 'pine';
    if (keep) plant(kind, s.x, s.z, sizeOf(kind) * 1.1);
  });

  // Lone trees out in the meadow
  for (const lone of config.meadow.loneTrees) {
    plant(lone.kind, meadow.center.x + lone.dx, meadow.center.z + lone.dz, lone.scale);
  }

  const material = getSoftMaterial();
  for (const sp of Object.values(species)) {
    sp.geometries.forEach((geometry, v) => group.add(buildInstances(geometry, material, sp.lists[v])));
  }

  const blobs = createBlobShadows(terrain, shadows, palette);
  group.add(blobs);

  return { group, blobMaterial: blobs.material, count: shadows.length };
}

// Blob shadows: there are no real-time shadows, so a soft dark decal grounds
// each tree. Every decal is draped on the ground mesh and fades out at its
// rim; all of them share one geometry and one draw call.
function createBlobShadows(terrain, shadows, palette) {
  const segments = 10;
  const rings = [
    { reach: 0.55, alpha: 0.9 },
    { reach: 1, alpha: 0 },
  ];
  const perBlob = 1 + rings.length * segments;
  const positions = new Float32Array(shadows.length * perBlob * 3);
  const colors = new Float32Array(shadows.length * perBlob * 4);
  const indices = [];
  const tint = new THREE.Color(palette.shadow);
  const lift = 0.08;

  shadows.forEach(({ x, z, radius }, b) => {
    const first = b * perBlob;
    let v = first;
    const put = (px, pz, alpha) => {
      positions.set([px, terrain.heightAt(px, pz) + lift, pz], v * 3);
      colors.set([tint.r, tint.g, tint.b, alpha], v * 4);
      v++;
    };

    put(x, z, 1);
    for (const ring of rings) {
      for (let s = 0; s < segments; s++) {
        const angle = (s / segments) * TAU;
        put(x + Math.cos(angle) * radius * ring.reach, z + Math.sin(angle) * radius * ring.reach, ring.alpha);
      }
    }

    for (let s = 0; s < segments; s++) {
      const next = (s + 1) % segments;
      const inner = first + 1;
      const outer = inner + segments;
      indices.push(first, inner + next, inner + s);
      indices.push(inner + s, inner + next, outer + next, inner + s, outer + next, outer + s);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setIndex(indices);

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: config.trees.shadowOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}
