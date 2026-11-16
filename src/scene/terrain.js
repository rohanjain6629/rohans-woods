import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep } from '../utils/random.js';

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

// Ground mesh: level along the trail, rolling beside it, rising into a
// shallow valley wall far out so the horizon is hills rather than an edge.
export function createTerrain(trail, palette) {
  const t = config.terrain;
  const rng = createRng(config.seed, 'terrain');

  // How much the ground has left the trail's level path (0 on the trail, 1 away from it)
  const blendAt = (dist) => smoothstep(t.flatRadius, t.blendRadius, dist);

  function heightAt(x, z) {
    const s = trail.sampleAtZ(z);
    const dist = Math.abs(x - s.x);
    const rise = smoothstep(t.valleyStart, t.valleyEnd, dist) * t.valleyRise;
    return lerp(s.y, hillHeight(x, z), blendAt(dist)) + rise;
  }

  const zMax = trail.startZ + t.marginStart;
  const zMin = trail.endZ - t.marginEnd;
  const nx = Math.ceil(t.width / t.cellSize);
  const nz = Math.ceil((zMax - zMin) / t.cellSize);
  const dx = t.width / nx;
  const dz = (zMax - zMin) / nz;

  // Height grid, with a little jitter away from the trail
  const heights = new Float32Array((nx + 1) * (nz + 1));
  for (let iz = 0; iz <= nz; iz++) {
    const z = zMin + iz * dz;
    const trailX = trail.sampleAtZ(z).x;
    for (let ix = 0; ix <= nx; ix++) {
      const x = -t.width / 2 + ix * dx;
      const jitter = (rng() - 0.5) * t.roughness * blendAt(Math.abs(x - trailX));
      heights[iz * (nx + 1) + ix] = heightAt(x, z) + jitter;
    }
  }

  // Unshared vertices so every triangle gets its own flat color
  const positions = new Float32Array(nx * nz * 18);
  const colors = new Float32Array(nx * nz * 18);
  const dark = new THREE.Color(palette.groundDark);
  const light = new THREE.Color(palette.groundLight);
  const color = new THREE.Color();
  let o = 0;

  const push = (ix, iz) => {
    positions[o] = -t.width / 2 + ix * dx;
    positions[o + 1] = heights[iz * (nx + 1) + ix];
    positions[o + 2] = zMin + iz * dz;
    colors[o] = color.r;
    colors[o + 1] = color.g;
    colors[o + 2] = color.b;
    o += 3;
  };

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      color.copy(dark).lerp(light, rng());
      push(ix, iz);
      push(ix, iz + 1);
      push(ix + 1, iz);

      color.copy(dark).lerp(light, rng());
      push(ix + 1, iz);
      push(ix, iz + 1);
      push(ix + 1, iz + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );

  return { mesh, heightAt, zMin, zMax };
}

// The dirt trail: a lighter ribbon following the curve.
export function createTrailRibbon(trail, palette) {
  const { width, ribbonSegments, lift } = config.trail;
  const rng = createRng(config.seed, 'ribbon');

  const positions = new Float32Array((ribbonSegments + 1) * 6);
  const colors = new Float32Array((ribbonSegments + 1) * 6);
  const indices = [];

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const base = new THREE.Color(palette.trail);
  const dark = new THREE.Color(palette.trailDark);
  const color = new THREE.Color();

  for (let i = 0; i <= ribbonSegments; i++) {
    const u = i / ribbonSegments;
    trail.curve.getPointAt(u, point);
    trail.curve.getTangentAt(u, tangent);
    side.crossVectors(tangent, up).normalize();

    for (let s = 0; s < 2; s++) {
      const half = (width / 2) * (0.9 + rng() * 0.2) * (s === 0 ? -1 : 1);
      const o = (i * 2 + s) * 3;
      positions[o] = point.x + side.x * half;
      positions[o + 1] = point.y + lift;
      positions[o + 2] = point.z + side.z * half;
      color.copy(base).lerp(dark, rng());
      colors[o] = color.r;
      colors[o + 1] = color.g;
      colors[o + 2] = color.b;
    }

    if (i < ribbonSegments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
}
