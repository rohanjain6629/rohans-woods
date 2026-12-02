import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, clamp, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { aspenWeight } from './zones.js';
import { getGrainTexture } from './textures.js';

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

  // The designed ground height (before facet jitter)
  function shapeAt(x, z) {
    const s = trail.sampleAtZ(z);
    const md = meadow.signedDist(x, z);
    const open = Math.min(Math.abs(x - s.x), Math.max(0, md));
    const rise = smoothstep(t.valleyStart, t.valleyEnd, open) * t.valleyRise;
    const calm = lerp(1, t.meadowHillScale, smoothstep(10, -10, md));
    let off = s.y + hillHeight(x, z) * calm + meadow.hillAt(x, z) + rise;

    // The lake: a bank sloping down to the water, then a basin under it
    const b = lake.bounds;
    if (carve && x > b.xMin && x < b.xMax && z > b.zMin && z < b.zMax) {
      const ld = lake.signedDist(x, z);
      const brim = lake.level + 0.25;
      if (ld < 0) off = brim - (L.depth + 0.25) * smoothstep(0, -8, ld);
      else if (ld < L.bank) off = Math.max(lerp(brim, off, smoothstep(0, L.bank, ld)), ld < 3 ? lake.level + 0.12 : -Infinity);
    }

    trail.nearest(x, z, near);
    if (near.dist === Infinity) {
      blend = 1;
      return off;
    }
    blend = smoothstep(t.flatRadius, t.blendRadius, near.dist);
    return lerp(near.y, off, blend);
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

  function faceColor(x, z) {
    const u = trail.sampleAtZ(z).u;
    const fine = rng();
    const patch = valueNoise(x * 0.07, z * 0.07, 11);

    // Pine floor: dark green with patches of needle litter
    color.copy(floorPine).lerp(floorPineLight, patch * 0.82 + fine * 0.14);
    const needles = valueNoise(x * 0.13, z * 0.13, 5);
    color.lerp(litter, smoothstep(0.5, 0.85, needles) * 0.7);

    // Aspen grove: brighter grass
    other.copy(floorAspen).lerp(floorAspenLight, patch * 0.8 + fine * 0.16);
    color.lerp(other, aspenWeight(u));

    // Meadow: golden-green, in broad drifts
    other.copy(meadowGrass).lerp(meadowGold, valueNoise(x * 0.04, z * 0.04, 23) * 0.85 + fine * 0.13);
    color.lerp(other, smoothstep(12, -8, meadow.signedDist(x, z)));

    // A band of wet mud and sand at the water's edge
    const ld = lake.signedDist(x, z);
    if (ld < 4) color.lerp(other.copy(shore).multiplyScalar(lerp(0.85, 1.1, fine)), smoothstep(4, 0.5, ld) * 0.85);
    return color;
  }

  // Unshared vertices so every triangle gets its own flat color
  const positions = new Float32Array(nx * nz * 18);
  const colors = new Float32Array(nx * nz * 18);
  const uvs = new Float32Array(nx * nz * 12);
  let o = 0;
  let ou = 0;

  const push = (ix, iz) => {
    const x = x0 + ix * dx;
    const z = zMin + iz * dz;
    positions[o] = x;
    positions[o + 1] = heights[iz * (nx + 1) + ix];
    positions[o + 2] = z;
    // The face's own color, fading per vertex into the dirt verge beside the
    // trail (per vertex, so the verge never shows up as square blocks)
    const dirt = verges[iz * (nx + 1) + ix];
    colors[o] = lerp(color.r, verge.r, dirt);
    colors[o + 1] = lerp(color.g, verge.g, dirt);
    colors[o + 2] = lerp(color.b, verge.b, dirt);
    uvs[ou] = x * t.uvScale;
    uvs[ou + 1] = z * t.uvScale;
    o += 3;
    ou += 2;
  };

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = x0 + ix * dx;
      const z = zMin + iz * dz;

      faceColor(x + dx / 3, z + dz / 3);
      push(ix, iz);
      push(ix, iz + 1);
      push(ix + 1, iz);

      faceColor(x + (dx * 2) / 3, z + (dz * 2) / 3);
      push(ix + 1, iz);
      push(ix, iz + 1);
      push(ix + 1, iz + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: getGrainTexture() }),
  );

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
  const across = [-1, -0.55, 0.55, 1]; // edge, shoulder, shoulder, edge
  const rows = ribbonSegments + 1 + runoutRows;

  const positions = new Float32Array(rows * across.length * 3);
  const colors = new Float32Array(rows * across.length * 3);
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
      const edge = Math.abs(a) === 1;
      const offset = (width / 2) * a * (edge ? 0.85 + rng() * 0.35 : 1);
      const v = i * across.length + s;
      const x = point.x + side.x * offset;
      const z = point.z + side.z * offset;
      positions[v * 3] = x;
      positions[v * 3 + 1] = terrain.heightAt(x, z) + (edge ? lift * 0.5 : lift);
      positions[v * 3 + 2] = z;
      color.copy(base).lerp(dark, edge ? 0.75 + rng() * 0.25 : rng() * 0.35);
      colors[v * 3] = color.r;
      colors[v * 3 + 1] = color.g;
      colors[v * 3 + 2] = color.b;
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
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: getGrainTexture(),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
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
