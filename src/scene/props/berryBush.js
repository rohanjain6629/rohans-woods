import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../../config.js';
import { createRng, lerp } from '../../utils/random.js';
import { buildInstances } from '../../utils/geometry.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

// Berry bushes just past the river crossing, on the left, after Rohan's
// reference: woody stems from a knuckled root, broad olive-green leaves in
// drooping clumps, and bunches of orange-red fruit among them. Built in code.

// Where each bush stands, from config.berries
function spots(trail) {
  return config.berries.bushes.map((bush) => {
    const u = trail.sampleAtZ(-bush.distance).u; // the trail runs down -z
    const p = trail.curve.getPointAt(u);
    const t = trail.curve.getTangentAt(u);
    const length = Math.hypot(t.x, t.z);
    // Positive offset is to the right of the trail
    return { ...bush, x: p.x - (t.z / length) * bush.offset, z: p.z + (t.x / length) * bush.offset };
  });
}

// Circles to keep free of trees, rocks and other plants
export function berryClearings(trail) {
  return spots(trail).map((s) => ({ x: s.x, z: s.z, r: s.size + 1 }));
}

// A geometry of bare triangles with one color per vertex
function geometry(positions, colors) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// One leaf from `base`, growing along `dir`: a broad blade folded along its
// midrib, its tip curling down
function addLeaf(out, rng, base, dir, length, color, tipColor) {
  const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
  if (side.lengthSq() < 0.5) side.set(1, 0, 0);
  side.applyAxisAngle(dir, (rng() - 0.5) * 1.6); // each leaf tilts its own way
  const normal = new THREE.Vector3().crossVectors(side, dir).normalize();
  if (normal.y < 0) normal.negate();
  const width = length * lerp(0.68, 0.86, rng()); // broad, rounded leaves
  const at = (along, across, lift) =>
    base.clone().addScaledVector(dir, along * length).addScaledVector(side, across * width).addScaledVector(normal, lift * length);
  const stem = at(0, 0, 0);
  const mid = at(0.52, 0, -0.02);
  const tip = at(1, 0, -0.18);
  const rim = [stem, at(0.25, 0.36, 0.07), at(0.62, 0.5, 0.05), tip, at(0.62, -0.5, 0.05), at(0.25, -0.36, 0.07)];
  for (let i = 0; i < rim.length; i++) {
    for (const v of [mid, rim[i], rim[(i + 1) % rim.length]]) {
      const c = v === mid ? color : v === tip ? tipColor : color.clone().lerp(tipColor, 0.35);
      out.positions.push(v.x, v.y, v.z);
      out.colors.push(c.r, c.g, c.b);
    }
  }
}

// A tapered, tinted limb from a to b
function limb(a, b, r0, r1, color) {
  const axis = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r1, r0, axis.length(), 5, 1, true).toNonIndexed();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, axis.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([color.r, color.g, color.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

// The whole bush, one unit tall: its leaves and wood, and (apart) its fruit
function buildBush(rng) {
  const b = config.berries;
  const leafDeep = new THREE.Color(b.leafDeep);
  const leafLight = new THREE.Color(b.leafLight);
  const wood = new THREE.Color(b.wood);
  const leaves = { positions: [], colors: [] };
  const limbs = [];
  const root = new THREE.Vector3(0, 0.02, 0);

  // Clump centers over a dome, a little lumpy, with a few reaching further out
  const clumps = [];
  for (let i = 0; i < b.clumps; i++) {
    const y = lerp(0.2, 0.93, (i + rng()) / b.clumps);
    const around = i * 2.4 + rng() * 0.6;
    const reach = Math.sqrt(Math.max(0.08, 1 - ((y - 0.52) / 0.52) ** 2)) * 0.46 * lerp(0.7, 1.12, rng());
    clumps.push(new THREE.Vector3(Math.cos(around) * reach, y, Math.sin(around) * reach));
  }

  // Stems: a handful of main limbs from the root, twigs out to the clumps
  const forks = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * TAU + rng() * 0.5;
    const fork = new THREE.Vector3(Math.cos(a) * 0.14, lerp(0.28, 0.5, rng()), Math.sin(a) * 0.14);
    limbs.push(limb(root, fork, 0.035, 0.02, wood));
    return fork;
  });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    limbs.push(limb(root, new THREE.Vector3(Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17), 0.05, 0.015, wood));
  }
  for (const c of clumps) {
    const fork = forks.reduce((best, f) => (f.distanceToSquared(c) < best.distanceToSquared(c) ? f : best));
    limbs.push(limb(fork, c, 0.014, 0.006, wood));
    // The clump: leaves fanning out from its stem, outward and a little down
    const outward = c.clone().sub(new THREE.Vector3(0, 0.45, 0)).normalize();
    const shade = lerp(0.1, 1, c.y) * lerp(0.75, 1.15, rng());
    for (let k = 0; k < b.leaves; k++) {
      const dir = new THREE.Vector3(rng() - 0.5, rng() - 0.65, rng() - 0.5).multiplyScalar(1.5).add(outward).normalize();
      const color = leafDeep.clone().lerp(leafLight, shade * lerp(0.6, 1, rng()));
      // Some sit a little back from the clump's tip, filling the bush in
      const from = c.clone().multiplyScalar(k % 3 === 0 ? 0.8 : 1).setY(c.y - (k % 3 === 0 ? 0.04 : 0));
      addLeaf(leaves, rng, from, dir, lerp(0.13, 0.2, rng()), color, color.clone().lerp(leafLight, 0.5));
    }
  }

  // Fruit: bunches near the outside of some clumps
  const fruit = [];
  const orange = new THREE.Color(b.fruitLight);
  const red = new THREE.Color(b.fruit);
  const ripe = [...clumps].sort(() => rng() - 0.5).slice(0, b.bunches);
  for (const c of ripe) {
    const at = c.clone().add(c.clone().sub(new THREE.Vector3(0, 0.45, 0)).normalize().multiplyScalar(0.17));
    const color = red.clone().lerp(orange, rng() * 0.8);
    for (let k = 0; k < 5; k++) {
      const g = new THREE.IcosahedronGeometry(lerp(0.024, 0.036, rng()), 1);
      g.scale(1, lerp(1, 1.3, rng()), 1);
      g.translate(at.x + (rng() - 0.5) * 0.09, at.y + (rng() - 0.5) * 0.07, at.z + (rng() - 0.5) * 0.09);
      g.deleteAttribute('uv');
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) colors.set([color.r, color.g, color.b], i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      fruit.push(g);
    }
  }

  return { foliage: mergeGeometries([geometry(leaves.positions, leaves.colors), ...limbs]), fruit: mergeGeometries(fruit) };
}

export function createBerryBushes(world) {
  const { trail, terrain } = world;
  const rng = createRng(config.seed, 'berries');
  const group = new THREE.Group();
  const { foliage, fruit } = buildBush(rng);

  const items = spots(trail).map((s) => ({ x: s.x, y: terrain.heightAt(s.x, s.z) - 0.05, z: s.z, s: s.size, ry: rng() * TAU }));
  // A little of their own glow keeps the leaves and fruit warm at dusk
  const materials = [
    [foliage, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#34360c' })],
    [fruit, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a1204' })],
  ];
  for (const [g, material] of materials) {
    const mesh = buildInstances(g, material, items);
    mesh.castShadow = Boolean(world.shadows);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.add(createTracks(world, rng), createDroppedBerries(world, items, rng));
  return group;
}

// Lay a flat mark on the ground at (x, z), turned to `yaw`
function onGround(terrain, x, z, lift, yaw, s) {
  const up = terrain.normalAt(x, z, new THREE.Vector3());
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, up).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
  return { x, y: terrain.heightAt(x, z) + lift, z, s, quaternion };
}

// Bear tracks up the trail's left side, veering off toward the bushes
function createTracks(world, rng) {
  const { trail, terrain } = world;
  // One paw print: a broad pad and five toes, pointing -z
  const parts = [new THREE.CircleGeometry(0.11, 10).scale(1.15, 0.85, 1).rotateX(-Math.PI / 2)];
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.42;
    parts.push(new THREE.CircleGeometry(0.035, 7).rotateX(-Math.PI / 2).translate(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.14));
  }
  const paw = mergeGeometries(parts);
  const prints = [];
  const t = config.berries.tracks;
  for (let i = 0; i < t.steps; i++) {
    const f = i / (t.steps - 1);
    const distance = lerp(t.from, t.to, f);
    const u = trail.sampleAtZ(-distance).u;
    const p = trail.curve.getPointAt(u);
    const dir = trail.curve.getTangentAt(u);
    const length = Math.hypot(dir.x, dir.z);
    const offset = lerp(-0.4, -t.veer, f * f) + (i % 2 ? 0.17 : -0.17); // negative = left of the trail
    const x = p.x - (dir.z / length) * offset + (rng() - 0.5) * 0.08;
    const z = p.z + (dir.x / length) * offset + (rng() - 0.5) * 0.08;
    prints.push(onGround(terrain, x, z, 0.1, Math.atan2(-dir.x, -dir.z) + f * f * 0.9 + (rng() - 0.5) * 0.2, lerp(0.95, 1.15, rng())));
  }
  const material = new THREE.MeshBasicMaterial({ color: '#22140A', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = buildInstances(paw, material, prints);
  mesh.renderOrder = 1;
  return mesh;
}

// Squashed and half-eaten fruit on the ground round the bushes
function createDroppedBerries(world, bushes, rng) {
  const { terrain } = world;
  const items = [];
  for (const bush of bushes) {
    for (let i = 0; i < 16; i++) {
      const a = rng() * TAU;
      const r = lerp(0.4, 1.5, rng());
      const x = bush.x + Math.cos(a) * r;
      const z = bush.z + Math.sin(a) * r;
      const s = lerp(0.05, 0.09, rng());
      items.push({ x, y: terrain.heightAt(x, z) + 0.05, z, sx: s, sy: s * lerp(0.3, 0.8, rng()), sz: s, ry: rng() * TAU });
    }
  }
  return buildInstances(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: config.berries.fruit, flatShading: true, emissive: '#2a0804' }), items);
}
