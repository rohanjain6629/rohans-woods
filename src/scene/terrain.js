import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, clamp, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { aspenWeight } from './zones.js';
import { createGroundMaterial } from './textures.js';

// Rolling hills, before the trail flattens its own path through them.
export function hillHeight(x, z) {
  const { hillHeight: h, hillScale: s } = config.terrain;
  return (
    h *
    (0.6 * Math.sin(x * s + 1.3) * Math.cos(z * s * 0.8 + 0.4) +
      0.3 * Math.sin(x * s * 2.3 + z * s * 1.7 + 2.1) +
      0.1 * Math.sin(z * s * 3.1 - x * s * 2.7))
  );
}

// Ground mesh: level along the trail, rolling beside it, calmer across the
// meadow, and rising into a shallow valley wall far from both so the horizon
// is hills rather than an edge. Colored per face by zone.
export function createTerrain(trail, meadow, palette) {
  const t = config.terrain;
  const rng = createRng(config.seed, 'terrain');
  const near = { dist: 0, y: 0, u: 0 };
  let blend = 1; // how far the last shapeAt() point had left the trail's level path

  const lake = meadow.lake;
  const L = config.lake;
  let carve = false; // off while the water's level is being found
  const flowAt = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };

  // The designed ground height (before facet jitter)
  function shapeAt(x, z) {
    const s = trail.sampleAtZ(z);
    const md = meadow.signedDist(x, z);
    const open = Math.min(Math.abs(x - s.x), Math.max(0, md));
    const rise = smoothstep(t.valleyStart, t.valleyEnd, open) * t.valleyRise;
    const calm = lerp(1, t.meadowHillScale, smoothstep(10, -10, md));
    const off = s.y + hillHeight(x, z) * calm + meadow.hillAt(x, z) + rise;

    trail.nearest(x, z, near);
    let h;
    if (near.dist === Infinity) {
      blend = 1;
      h = off;
    } else {
      blend = smoothstep(t.flatRadius, t.blendRadius, near.dist);
      h = lerp(near.y, off, blend);
    }

    // The lake and river: a bank sloping down to the water, then a basin under
    // it. After the trail's leveling, so the river can cut across the trail.
    const b = lake.bounds;
    if (carve && x > b.xMin && x < b.xMax && z > b.zMin && z < b.zMax) {
      const ld = lake.poolDist(x, z);
      const brim = lake.level + 0.25;
      if (ld < 0) h = brim - (L.depth + 0.25) * smoothstep(0, -8, ld);
      else if (ld < L.bank) h = Math.max(lerp(brim, h, smoothstep(0, L.bank, ld)), ld < 3 ? lake.level + 0.12 : -Infinity);

      // The river: a shallow bed at each step's water level, banks rising
      // gently from it. It only ever lowers the ground, and leaves the trail
      // alone except at the crossing.
      const e = lake.river.dist(x, z);
      if (e < 12) {
        const sv = lake.river.coords(x, z, flowAt).s;
        const level = lake.falls.levelOf(lake.falls.step(sv));
        const target = e < 0 ? level + 0.1 - Math.min(1, -e * 0.7) : level + 0.1 + e * config.river.bankSlope;
        if (target < h) {
          const atCrossing = 1 - smoothstep(4, 7, Math.abs(sv - lake.river.crossS));
          // (ground points this close to the trail belong to triangles under it)
          const offTrail = smoothstep(3, 4, trail.clearance(x, z));
          // At the crossing the river cuts through the trail, but its banks on
          // the trail stay at the trail's height, so it meets the stones cleanly
          h = lerp(h, target, e < 0 ? Math.max(atCrossing, offTrail) : offTrail);
        }
      }
    }
    return h;
  }

  // The water sits just below the lowest point of its shoreline, so it never spills
  {
    const b = lake.bounds;
    let low = Infinity;
    for (let z = b.zMin; z <= b.zMax; z += 1.5) {
      for (let x = b.xMin; x <= b.xMax; x += 1.5) {
        if (Math.abs(lake.signedDist(x, z)) < 1) low = Math.min(low, shapeAt(x, z));
      }
    }
    lake.level = low - 0.35;
    // The river crossing sets it instead, just under the stepping stones'
    // tops (the bank carving below lifts any shore this would flood)
    if (lake.river) lake.level = Math.max(lake.level, trail.curve.getPointAt(lake.river.u).y - config.river.below);
    carve = true;
  }

  const zMax = trail.startZ + t.marginStart;
  const zMin = trail.endZ - t.marginEnd;
  const x0 = -t.width / 2;
  const nx = Math.ceil(t.width / t.cellSize);
  const nz = Math.ceil((zMax - zMin) / t.cellSize);
  const dx = t.width / nx;
  const dz = (zMax - zMin) / nz;

  // Height grid, with a little jitter away from the trail
  const heights = new Float32Array((nx + 1) * (nz + 1));
  // How much bare dirt shows at each grid point: 1 beside the trail, fading out
  const verges = new Float32Array((nx + 1) * (nz + 1));
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const i = iz * (nx + 1) + ix;
      const h = shapeAt(x0 + ix * dx, zMin + iz * dz);
      heights[i] = h + (rng() - 0.5) * t.roughness * blend;
      verges[i] = near.dist === Infinity ? 0 : smoothstep(t.vergeWidth, 1.3, near.dist) * t.vergeStrength;
    }
  }

  // Exact height of the mesh surface, so everything planted sits on it
  function heightAt(x, z) {
    const gx = clamp((x - x0) / dx, 0, nx - 1e-4);
    const gz = clamp((z - zMin) / dz, 0, nz - 1e-4);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const row = iz * (nx + 1) + ix;
    const h00 = heights[row];
    const h10 = heights[row + 1];
    const h01 = heights[row + nx + 1];
    const h11 = heights[row + nx + 2];
    return fx + fz <= 1
      ? h00 + (h10 - h00) * fx + (h01 - h00) * fz
      : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  // Surface normal, for laying decals on slopes
  function normalAt(x, z, out) {
    const e = 0.6;
    return out
      .set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e))
      .normalize();
  }

  // --- Ground colors, by zone ---
  const c = (hex) => new THREE.Color(hex);
  const floorPine = c(palette.floorPine);
  const floorPineLight = c(palette.floorPineLight);
  const litter = c(palette.litter);
  const floorAspen = c(palette.floorAspen);
  const floorAspenLight = c(palette.floorAspenLight);
  const meadowGrass = c(palette.meadowGrass);
  const meadowGold = c(palette.meadowGold);
  const verge = c(palette.trailDark);
  const shore = c(palette.shore);
  const color = new THREE.Color();
  const other = new THREE.Color();

  let grassy = 0; // how grassy the last faceColor() point is (0 = pine litter, 1 = grass), for the photo blend
  function faceColor(x, z, fine) {
    const u = trail.sampleAtZ(z).u;
    const patch = valueNoise(x * 0.07, z * 0.07, 11);

    // Pine floor: dark green with patches of needle litter
    color.copy(floorPine).lerp(floorPineLight, patch * 0.82 + fine * 0.14);
    const needles = valueNoise(x * 0.13, z * 0.13, 5);
    color.lerp(litter, smoothstep(0.5, 0.85, needles) * 0.7);

    // Aspen grove: brighter grass
    other.copy(floorAspen).lerp(floorAspenLight, patch * 0.8 + fine * 0.16);
    const aspen = aspenWeight(u);
    color.lerp(other, aspen);

    // Meadow: golden-green, in broad drifts
    other.copy(meadowGrass).lerp(meadowGold, valueNoise(x * 0.04, z * 0.04, 23) * 0.85 + fine * 0.13);
    const open = smoothstep(12, -8, meadow.signedDist(x, z));
    color.lerp(other, open);
    grassy = Math.max(aspen, open) * lerp(0.75, 1, patch);

    // A band of wet mud and sand at the water's edge
    const ld = lake.signedDist(x, z);
    if (ld < 4) color.lerp(other.copy(shore).multiplyScalar(lerp(0.85, 1.1, fine)), smoothstep(4, 0.5, ld) * 0.85);
    return color;
  }

  // Colors per grid point, blended smoothly across the triangles (the photo
  // texture brings the fine detail), and the ground's true normals so it
  // shades as rolling ground rather than facets
  const count = (nx + 1) * (nz + 1);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const blends = new Float32Array(count);
  const normals = new Float32Array(count * 3);
  const normal = new THREE.Vector3();
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const i = iz * (nx + 1) + ix;
      const x = x0 + ix * dx;
      const z = zMin + iz * dz;
      faceColor(x, z, rng());
      // Fading into the dirt verge beside the trail
      const dirt = verges[i];
      positions.set([x, heights[i], z], i * 3);
      colors.set([lerp(color.r, verge.r, dirt), lerp(color.g, verge.g, dirt), lerp(color.b, verge.b, dirt)], i * 3);
      blends[i] = grassy * (1 - dirt);
      normalAt(x, z, normal);
      normals.set([normal.x, normal.y, normal.z], i * 3);
    }
  }
  const indices = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      const b = a + nx + 1;
      // Same split as heightAt: (a, b, a + 1) then (a + 1, b, b + 1)
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('blend', new THREE.BufferAttribute(blends, 1));
  geometry.setIndex(indices);

  const g = config.ground;
  const mesh = new THREE.Mesh(geometry, createGroundMaterial({ a: 'ground-needles', b: 'ground-grass', scale: g.scale, detail: g.detail }));
  mesh.receiveShadow = true;

  return { mesh, heightAt, normalAt, zMin, zMax, xMin: x0, xMax: -x0 };
}

// The dirt trail: a lighter ribbon following the curve, darker and ragged at
// its edges, draped on the ground mesh.
export function createTrailRibbon(trail, terrain, palette) {
  const { width, ribbonSegments, lift, runout } = config.trail;
  const runoutStep = trail.length / ribbonSegments;
  const runoutRows = Math.round(runout / runoutStep);
  const { uvScale } = config.terrain;
  const rng = createRng(config.seed, 'ribbon');
  // Across the trail: a feathered fringe, the edge, two worn ruts and a crown
  const across = [-1.55, -1.02, -0.55, 0, 0.55, 1.02, 1.55];
  const alpha = [0, 0.82, 1, 1, 1, 0.82, 0];
  const shade = [0.8, 0.75, 0.42, 0.08, 0.42, 0.75, 0.8]; // how far toward the darker soil
  const rows = ribbonSegments + 1 + runoutRows;

  const positions = new Float32Array(rows * across.length * 3);
  const colors = new Float32Array(rows * across.length * 4);
  const uvs = new Float32Array(rows * across.length * 2);
  const indices = [];

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const base = new THREE.Color(palette.trail);
  const dark = new THREE.Color(palette.trailDark);
  const color = new THREE.Color();

  for (let i = 0; i < rows; i++) {
    // The last rows run straight on past the end of the curve
    const past = Math.max(0, i - ribbonSegments) * runoutStep;
    const u = Math.min(i / ribbonSegments, 1);
    trail.curve.getPointAt(u, point);
    trail.curve.getTangentAt(u, tangent);
    point.addScaledVector(tangent, past);
    side.crossVectors(tangent, up).normalize();

    across.forEach((a, s) => {
      const edge = Math.abs(a) >= 1;
      const offset = (width / 2) * a * (edge ? 0.82 + rng() * 0.4 : 1);
      const v = i * across.length + s;
      const x = point.x + side.x * offset;
      const z = point.z + side.z * offset;
      positions[v * 3] = x;
      positions[v * 3 + 1] = terrain.heightAt(x, z) + (edge ? lift * 0.6 : lift);
      positions[v * 3 + 2] = z;
      color.copy(base).lerp(dark, Math.min(1, shade[s] + rng() * 0.22));
      colors.set([color.r, color.g, color.b, alpha[s]], v * 4);
      uvs[v * 2] = x * uvScale * 2;
      uvs[v * 2 + 1] = z * uvScale * 2;
    });

    if (i < rows - 1) {
      for (let s = 0; s < across.length - 1; s++) {
        const a = i * across.length + s;
        const b = a + across.length;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('blend', new THREE.BufferAttribute(new Float32Array(rows * across.length), 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const g = config.ground;
  const material = createGroundMaterial({ a: 'ground-trail', scale: g.trailScale, detail: g.trailDetail });
  Object.assign(material, { transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Distant ridgeline: two layered low-poly silhouettes that follow the camera
// like the sky. Unfogged, but each fades to the horizon color at its base so
// it sits behind the fogged treeline.
export function createRidgeline(palette) {
  const r = config.ridge;
  const group = new THREE.Group();
  const horizon = new THREE.Color(palette.horizon);

  const layers = [
    { ...r.far, radius: r.radius, color: palette.ridgeFar, seed: 31 },
    { ...r.near, radius: r.radius * 0.94, color: palette.ridgeNear, seed: 47 },
  ];

  const painted = []; // per layer: its color attribute, to repaint when the horizon changes

  for (const layer of layers) {
    const crest = new THREE.Color(layer.color).lerp(horizon, layer.fade);
    const levels = [-40, 10]; // below these the ridge is pure horizon color
    const positions = [];
    const colors = [];
    const indices = [];

    for (let i = 0; i <= r.segments; i++) {
      const angle = (i / r.segments) * Math.PI * 2;
      const cx = Math.cos(angle);
      const cz = Math.sin(angle);
      // Noise sampled around a circle, so the profile closes on itself
      const profile =
        valueNoise(cx * 2.2 + 9, cz * 2.2 + 9, layer.seed) * 0.65 +
        valueNoise(cx * 7 + 9, cz * 7 + 9, layer.seed + 1) * 0.35;
      const heights = [...levels, layer.height + layer.variation * (profile - 0.5) * 2];

      heights.forEach((y, row) => {
        positions.push(cx * layer.radius, y, cz * layer.radius);
        const tint = row === 2 ? crest : horizon;
        colors.push(tint.r, tint.g, tint.b);
      });

      if (i < r.segments) {
        const a = i * 3;
        for (let row = 0; row < 2; row++) {
          indices.push(a + row, a + row + 1, a + row + 3, a + row + 1, a + row + 4, a + row + 3);
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);

    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }),
    );
    mesh.frustumCulled = false;
    group.add(mesh);
    painted.push({ attribute: geometry.attributes.color, layer });
  }

  function update(camera) {
    group.position.set(camera.position.x, 0, camera.position.z);
  }

  // The time of day changes the horizon: both ridges fade toward the new color
  const crest = new THREE.Color();
  function setHorizon(color) {
    for (const { attribute, layer } of painted) {
      crest.set(layer.color).lerp(color, layer.fade);
      for (let i = 0; i < attribute.count; i++) {
        const tint = i % 3 === 2 ? crest : color;
        attribute.setXYZ(i, tint.r, tint.g, tint.b);
      }
      attribute.needsUpdate = true;
    }
  }

  return { group, update, setHorizon };
}
