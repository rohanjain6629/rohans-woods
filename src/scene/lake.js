import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { buildInstances } from '../utils/geometry.js';
import { buildTuft, createBladeMaterial } from './foliage.js';
import { woodsParts } from './assets.js';
import { getFlatMaterial } from './textures.js';
import { createWaterMaterial } from './water.js';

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
  // One sheet of water per waterfall step: the lake and upper river, each pool
  // between lips, and the lower river, each at its own level
  const falls = lake.falls;
  const steps = config.waterfall.steps;
  const index = new Int32Array((nx + 1) * (nz + 1) * (steps + 1)).fill(-1);
  const verts = [];
  const flow = [];
  const river = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };
  const center = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };

  const vertex = (ix, iz, k) => {
    const key = (iz * (nx + 1) + ix) * (steps + 1) + k;
    if (index[key] >= 0) return index[key];
    // Jittered off the grid so the facets aren't all the same shape
    const edge = ix === 0 || iz === 0 || ix === nx || iz === nz;
    const x = xMin + (ix + (edge ? 0 : (rng() - 0.5) * 0.6)) * dx;
    const z = zMin + (iz + (edge ? 0 : (rng() - 0.5) * 0.6)) * dz;
    const d = lake.signedDist(x, z);
    // Its flow: where it sits along and across the river, how riverish, and the shore distance
    lake.river.coords(x, z, river);
    index[key] = verts.length / 3;
    verts.push(x, falls.levelOf(k), z);
    flow.push(river.s, river.t, river.w, d);
    return index[key];
  };

  const indices = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const cx = xMin + (ix + 0.5) * dx;
      const cz = zMin + (iz + 0.5) * dz;
      if (lake.signedDist(cx, cz) > 2.2) continue;
      const k = falls.step(lake.river.coords(cx, cz, center).s);
      const a = vertex(ix, iz, k);
      const b = vertex(ix + 1, iz, k);
      const c = vertex(ix, iz + 1, k);
      const d = vertex(ix + 1, iz + 1, k);
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(verts.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  // The stepping stones first: the water foams round them
  const crossing = createSteppingStones(world, lake);
  const at = crossing.stones[Math.floor(crossing.stones.length / 2)];
  const current = at ? lake.river.coords(at.x, at.z, {}) : { dx: 1, dz: 0 };
  const material = createWaterMaterial({ stones: crossing.stones, current: [current.dx, current.dz] });
  const water = new THREE.Mesh(geometry, material);
  water.receiveShadow = true;
  group.add(water, crossing.group);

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
    if (falls.inside(x, z, 0.5)) continue; // no reeds on the falls themselves
    const size = lerp(1.3, 2.3, rng());
    const value = lerp(0.85, 1.15, rng());
    reeds.push({
      x,
      y: Math.max(terrain.heightAt(x, z), falls.levelAt(x, z)) - 0.15,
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
      if (falls.step(lake.river.coords(x, z, center).s) > 0) continue; // lily pads stay on the still lake, not below the falls
      const s = lerp(0.6, 1.4, rng());
      const value = lerp(0.8, 1.2, rng());
      pads.push({ x, y: lake.level + 0.08, z, s, ry: rng() * TAU, color: padColor.clone().multiplyScalar(value) });
    }
  }
  group.add(buildInstances(pad, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), pads));

  // --- Each frame: the current moves on, and the light follows the time of day ---
  const u = material.userData.uniforms;
  const highlight = new THREE.Color();
  const sky = new THREE.Color();
  // dt: seconds since the last frame; horizon / sun: the sky's horizon and the sunlight's colors now
  function update(dt, horizon, sun) {
    const w = config.water;
    u.uTime.value += dt;
    u.uFlowSpeed.value = w.flowSpeed;
    u.uFlowAngle.value = THREE.MathUtils.degToRad(w.flowAngle);
    u.uRippleScale.value = w.rippleScale;
    u.uFoam.value = w.foamIntensity;
    u.uGlow.value = w.glow;
    u.uBase.value.set(w.baseColor);
    u.uHighlight.value.copy(highlight.set(w.highlightColor).lerp(sun, w.follow * 0.6));
    u.uSky.value.copy(sky.set(w.skyColor).lerp(horizon, w.follow));
  }

  return { group, update, material };
}

// The river crossing: a line of flat-topped stones along the trail where it
// runs through the water, each top just under the bear's feet so the run
// carries straight across them.
function createSteppingStones(world, lake) {
  const { trail, assets } = world;
  const st = config.river.stones;
  const rng = createRng(config.seed, 'stones');
  const at = lake.river.u;
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const stones = [];

  // Walk the trail across the river, a stone every `spacing` while over water
  const span = 30 / trail.length;
  const step = st.spacing / trail.length;
  let side = 1;
  for (let u = Math.max(0, at - span); u < Math.min(1, at + span); u += step) {
    trail.curve.getPointAt(u, point);
    if (lake.signedDist(point.x, point.z) > 0.4) continue;
    trail.curve.getTangentAt(u, tangent);
    side = -side;
    const off = side * st.sway * lerp(0.4, 1, rng());
    const x = point.x - tangent.z * off;
    const z = point.z + tangent.x * off;
    const top = Math.max(point.y - 0.06, lake.level + 0.12);
    const base = lake.level - st.height;
    stones.push({ x, z, top, base, size: lerp(st.size[0], st.size[1], rng()), ry: rng() * TAU });
  }

  const group = new THREE.Group();
  const model = assets?.get('Environment_Rock_4');
  const parts = model ? woodsParts(model) : [{ geometry: stoneGeometry(), material: getFlatMaterial() }];
  const size = model ? model.size : new THREE.Vector3(1, 1, 1);
  const items = stones.map((s) => ({
    x: s.x,
    y: s.base,
    z: s.z,
    sx: (s.size * lerp(0.9, 1.15, rng())) / size.x,
    sy: (s.top - s.base) / size.y,
    sz: s.size / size.z,
    ry: s.ry,
    color: new THREE.Color().setScalar(lerp(0.9, 1.1, rng())),
  }));
  for (const part of parts) {
    const mesh = buildInstances(part.geometry, part.material, items);
    mesh.castShadow = Boolean(world.shadows);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // Where the water meets each stone, for the wakes: center and radius at the waterline
  return { group, stones: stones.map((s) => ({ x: s.x, z: s.z, r: s.size * 0.6 })) };
}

// The low tier's stone: a squat, faceted, flat-topped lump standing on y = 0
function stoneGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.min(p.getY(i), 0.3));
  g.translate(0, 0.5, 0);
  g.scale(1, 1 / 0.8, 1);
  g.computeVertexNormals();
  const colors = new Float32Array(p.count * 3).fill(0.42);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
