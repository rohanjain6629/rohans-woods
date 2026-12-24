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
  const falls = lake.falls;
  const steps = config.waterfall.steps;
  const index = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const verts = [];
  const flow = [];
  const river = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };
  const center = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };

  const vertex = (ix, iz) => {
    const key = iz * (nx + 1) + ix;
    if (index[key] >= 0) return index[key];
    // Jittered off the grid so the facets aren't all the same shape
    const edge = ix === 0 || iz === 0 || ix === nx || iz === nz;
    const x = xMin + (ix + (edge ? 0 : (rng() - 0.5) * 0.6)) * dx;
    const z = zMin + (iz + (edge ? 0 : (rng() - 0.5) * 0.6)) * dz;
    const d = Math.min(lake.river.dist(x, z) - 1.45, lake.poolDist(x, z)); // the same measure the river ribbon uses
    // Its flow: where it sits along and across the river, how riverish, and the shore distance
    lake.river.coords(x, z, river);
    index[key] = verts.length / 3;
    verts.push(x, lake.level, z);
    flow.push(river.s, river.t, river.w, d);
    return index[key];
  };

  const indices = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const cx = xMin + (ix + 0.5) * dx;
      const cz = zMin + (iz + 0.5) * dz;
      if (lake.poolDist(cx, cz) > 2.2) continue;
      const a = vertex(ix, iz);
      const b = vertex(ix + 1, iz);
      const c = vertex(ix, iz + 1);
      const d = vertex(ix + 1, iz + 1);
      indices.push(a, c, b, b, c, d);
    }
  }
  addRiverRibbon(lake, verts, flow, indices);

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
  const material = createWaterMaterial({ stones: crossing.stones, current: [current.dx, current.dz], lips: falls.lips });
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

  // --- Lily pads: flat notched discs, in patches over the shallows, some in flower.
  // Most of the patches are in the pool beside the trail, where they're seen ---
  const pad = new THREE.CircleGeometry(0.5, 7, 0.35, TAU - 0.5);
  pad.rotateX(-Math.PI / 2);
  const pads = [];
  const blooms = [];
  const padColor = new THREE.Color(palette.lilyPad);
  const near = lake.pools[0];
  const patches = [];
  for (const [want, pick] of [
    [9, () => [near.x + (rng() - 0.5) * near.r * 2, near.z + (rng() - 0.5) * near.r * 2]],
    [6, () => [lerp(xMin, xMax, rng()), lerp(zMin, zMax, rng())]],
  ]) {
    for (let tries = 0, found = 0; found < want && tries < 600; tries++) {
      const [x, z] = pick();
      const d = lake.poolDist(x, z);
      if (d < -8 || d > -2.5) continue;
      patches.push({ x, z });
      found++;
    }
  }
  const perPatch = Math.round((l.lilyPads * 2 * density) / Math.max(patches.length, 1));
  for (const patch of patches) {
    for (let i = 0; i < perPatch; i++) {
      const angle = rng() * TAU;
      const r = Math.sqrt(rng()) * 2.6;
      const x = patch.x + Math.cos(angle) * r;
      const z = patch.z + Math.sin(angle) * r;
      if (lake.poolDist(x, z) > -1.8) continue;
      const s = lerp(0.5, 1.2, rng());
      const value = lerp(0.8, 1.2, rng());
      pads.push({ x, y: lake.level + 0.08, z, s, ry: rng() * TAU, color: padColor.clone().multiplyScalar(value) });
      if (rng() < 0.22) blooms.push({ x, y: lake.level + 0.1, z, s: lerp(0.8, 1.25, rng()), ry: rng() * TAU });
    }
  }
  group.add(buildInstances(pad, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), pads));
  group.add(buildInstances(bloomGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#3a2028' }), blooms));
  group.add(createShallowRocks(world, lake, createRng(config.seed, 'lake-rocks')));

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

// The river as its own finely divided ribbon along its curve, one stretch per
// waterfall step, its edges wide enough to tuck under the banks. Carries the
// same flow data as the lake's grid.
function addRiverRibbon(lake, verts, flow, indices) {
  const { river, falls } = lake;
  const steps = config.waterfall.steps;
  const ALONG = 0.3; // metres between rows
  const ACROSS = 18; // quads across
  const c = { s: 0, t: 0, w: 0, dx: 0, dz: 0 };
  // Start where the river leaves the lake
  let from = 0;
  while (from < river.length) {
    const p = falls.at(from);
    if (lake.poolDist(p.x, p.z) > -4) break;
    from += 1;
  }
  for (let k = 0; k <= steps; k++) {
    const a = k === 0 ? from : falls.lips[k - 1] - 0.3; // reaches back under the lip above
    const b = k === steps ? river.length : falls.lips[k] - 0.35; // the falling sheet takes over
    const rows = Math.ceil((b - a) / ALONG);
    const first = verts.length / 3;
    const y = falls.levelOf(k) + 0.025; // just over the lake's grid, so where they overlap the ribbon wins cleanly
    for (let i = 0; i <= rows; i++) {
      const sv = a + ((b - a) * i) / rows;
      // Narrowed close to a lip, where there may be no bank to tuck under
      const nearLip = Math.max(...falls.lips.map((lip) => 1 - smoothstep(0.3, 1.4, Math.abs(sv - lip))));
      const half = river.halfAt(sv) + lerp(1.5, 0.35, nearLip);
      for (let j = 0; j <= ACROSS; j++) {
        const t = (j / ACROSS) * 2 - 1;
        const p = falls.at(sv, t * half);
        river.coords(p.x, p.z, c);
        verts.push(p.x, y, p.z);
        // The visible waterline (where the bank meets the water) is where the foam goes
        flow.push(c.s, c.t, c.w, Math.min(river.dist(p.x, p.z) - 1.45, lake.poolDist(p.x, p.z)));
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < ACROSS; j++) {
        const v = first + i * (ACROSS + 1) + j;
        const w = v + ACROSS + 1;
        indices.push(v, v + 1, w, v + 1, w + 1, w);
      }
    }
  }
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
    if (lake.signedDist(point.x, point.z) > 0.7) continue; // the end stones sit on the banks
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

// A water lily: two rings of pointed petals round a yellow heart
function bloomGeometry() {
  const positions = [];
  const colors = [];
  const pink = new THREE.Color('#E79AAE');
  const pale = new THREE.Color('#F6DCD8');
  const heart = new THREE.Color('#E8B93C');
  for (const [petals, reach, lift, color] of [[8, 0.24, 0.05, pink], [6, 0.15, 0.12, pale], [5, 0.06, 0.13, heart]]) {
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU + reach * 9;
      const at = (angle, r, y) => [Math.cos(angle) * r, y, Math.sin(angle) * r];
      positions.push(0, 0.02, 0, ...at(a - 0.35, reach * 0.6, lift * 0.6), ...at(a, reach, lift));
      positions.push(0, 0.02, 0, ...at(a, reach, lift), ...at(a + 0.35, reach * 0.6, lift * 0.6));
      for (let v = 0; v < 6; v++) colors.push(color.r, color.g, color.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// A few mossy rocks breaking the surface near the lake's edge, mostly beside the trail
function createShallowRocks(world, lake, rng) {
  const model = world.assets?.get('Rock_Medium_3');
  const group = new THREE.Group();
  const items = [];
  const near = lake.pools[0];
  for (let tries = 0; items.length < 16 && tries < 900; tries++) {
    const x = near.x + (rng() - 0.5) * near.r * 2.6;
    const z = near.z + (rng() - 0.5) * near.r * 2.6;
    const d = lake.poolDist(x, z);
    if (d < -4 || d > -1 || lake.river.dist(x, z) < 3 || world.trail.clearance(x, z) < 5) continue;
    const width = lerp(0.5, 1.7, rng() * rng());
    const size = model ? model.size : new THREE.Vector3(1, 1, 1);
    items.push({ x, y: lake.level - width * 0.3, z, sx: width / size.x, sy: (width * 0.65) / size.y, sz: width / size.z, ry: rng() * TAU });
  }
  const parts = model ? woodsParts(model) : [{ geometry: stoneGeometry(), material: getFlatMaterial() }];
  for (const part of parts) {
    const mesh = buildInstances(part.geometry, part.material, items);
    mesh.castShadow = Boolean(world.shadows);
    group.add(mesh);
  }
  return group;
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
