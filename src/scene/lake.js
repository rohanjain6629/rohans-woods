import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { buildInstances } from '../utils/geometry.js';
import { buildTuft, createBladeMaterial } from './foliage.js';

const TAU = Math.PI * 2;

// The lake beside the lookout: a sheet of flat-shaded facets that rise and
// fall slowly, so the light glints off them, colored by the sky's horizon so
// it turns gold at dusk with everything else. Reeds crowd the shore and lily
// pads drift in a few sheltered patches.
export function createLake(world, tier) {
  const { meadow, terrain, palette } = world;
  const l = config.lake;
  const lake = meadow.lake;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'lake');
  const group = new THREE.Group();

  // --- The water: a grid over the lake, kept where it's water or just under the bank ---
  const { xMin, xMax, zMin, zMax } = lake.bounds;
  const nx = Math.ceil((xMax - xMin) / l.cell);
  const nz = Math.ceil((zMax - zMin) / l.cell);
  const dx = (xMax - xMin) / nx;
  const dz = (zMax - zMin) / nz;
  const index = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const verts = [];
  const colors = [];
  const phases = [];
  const deep = new THREE.Color(palette.waterDeep);
  const shallow = new THREE.Color(palette.water);
  const color = new THREE.Color();

  const vertex = (ix, iz) => {
    const key = iz * (nx + 1) + ix;
    if (index[key] >= 0) return index[key];
    // Jittered off the grid so the facets aren't all the same shape
    const edge = ix === 0 || iz === 0 || ix === nx || iz === nz;
    const x = xMin + (ix + (edge ? 0 : (rng() - 0.5) * 0.6)) * dx;
    const z = zMin + (iz + (edge ? 0 : (rng() - 0.5) * 0.6)) * dz;
    const d = lake.signedDist(x, z);
    // Darker out in the middle, lighter over the shallows
    color.copy(deep).lerp(shallow, smoothstep(-14, -1, d) * 0.8 + rng() * 0.2);
    index[key] = verts.length / 3;
    verts.push(x, lake.level, z);
    colors.push(color.r, color.g, color.b);
    phases.push(valueNoise(x * 0.15, z * 0.15, 7) * TAU, lerp(0.7, 1.3, rng()));
    return index[key];
  };

  const indices = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const cx = xMin + (ix + 0.5) * dx;
      const cz = zMin + (iz + 0.5) * dz;
      if (lake.signedDist(cx, cz) > 2.2) continue;
      const a = vertex(ix, iz);
      const b = vertex(ix + 1, iz);
      const c = vertex(ix, iz + 1);
      const d = vertex(ix + 1, iz + 1);
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(verts, 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  // Phong, for the one shiny thing in the woods: each facet glints as it tilts to the sun
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 70 });
  const water = new THREE.Mesh(geometry, material);
  group.add(water);

  // --- Reeds, in clumps along the shore ---
  const blades = createBladeMaterial();
  const reedTuft = buildTuft(createRng(config.seed, 'reed-tuft'), {
    blades: 9,
    radius: 0.22,
    lean: 0.12,
    base: new THREE.Color(palette.reed).multiplyScalar(0.8),
    tip: new THREE.Color(palette.reedTip),
  });
  const reeds = [];
  const want = Math.round(l.reeds * density);
  for (let tries = 0; reeds.length < want && tries < want * 40; tries++) {
    const x = lerp(xMin, xMax, rng());
    const z = lerp(zMin, zMax, rng());
    const d = lake.signedDist(x, z);
    if (d < -1.6 || d > 1.4) continue;
    // In clumps, with bare stretches of shore between them
    if (valueNoise(x * 0.09, z * 0.09, 19) < 0.42) continue;
    if (world.trail.clearance(x, z) < 4) continue;
    const size = lerp(1.3, 2.3, rng());
    const value = lerp(0.85, 1.15, rng());
    reeds.push({
      x,
      y: Math.max(terrain.heightAt(x, z), lake.level) - 0.15,
      z,
      sx: lerp(0.9, 1.5, rng()),
      sy: size,
      sz: lerp(0.9, 1.5, rng()),
      ry: rng() * TAU,
      color: new THREE.Color(value, value, value),
    });
  }
  group.add(buildInstances(reedTuft, blades, reeds));

  // --- Lily pads: flat notched discs, in a few patches over the shallows ---
  const pad = new THREE.CircleGeometry(0.5, 7, 0.35, TAU - 0.5);
  pad.rotateX(-Math.PI / 2);
  const pads = [];
  const padColor = new THREE.Color(palette.lilyPad);
  const patches = [];
  for (let tries = 0; patches.length < 6 && tries < 400; tries++) {
    const x = lerp(xMin, xMax, rng());
    const z = lerp(zMin, zMax, rng());
    const d = lake.signedDist(x, z);
    if (d < -9 || d > -3) continue;
    patches.push({ x, z });
  }
  const perPatch = Math.round((l.lilyPads * density) / Math.max(patches.length, 1));
  for (const patch of patches) {
    for (let i = 0; i < perPatch; i++) {
      const angle = rng() * TAU;
      const r = Math.sqrt(rng()) * 3.5;
      const x = patch.x + Math.cos(angle) * r;
      const z = patch.z + Math.sin(angle) * r;
      if (lake.signedDist(x, z) > -1.5) continue;
      const s = lerp(0.6, 1.4, rng());
      const value = lerp(0.8, 1.2, rng());
      pads.push({ x, y: lake.level + l.ripple + 0.04, z, s, ry: rng() * TAU, color: padColor.clone().multiplyScalar(value) });
    }
  }
  group.add(buildInstances(pad, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), pads));

  // --- Each frame: ripple the facets, and take the sky's color ---
  const base = new THREE.Color(1, 1, 1);
  const glow = new THREE.Color();
  const mirror = new THREE.Color();
  // horizon / zenith: the sky's colors right now, which the water reflects
  function update(time, horizon, zenith) {
    const s = time * l.rippleSpeed;
    const arr = positions.array;
    for (let i = 0, v = 0; i < arr.length; i += 3, v += 2) {
      arr[i + 1] = lake.level + Math.sin(s * phases[v + 1] + phases[v]) * l.ripple;
    }
    positions.needsUpdate = true;
    // The water mirrors the horizon: tint it toward the sky and let it glow a little
    mirror.copy(horizon).lerp(zenith, 0.55);
    material.color.copy(base).lerp(mirror, l.reflect);
    material.emissive.copy(glow.copy(mirror).multiplyScalar(l.reflect * 0.5));
    material.specular.copy(horizon).multiplyScalar(l.glint);
  }

  return { group, update };
}
