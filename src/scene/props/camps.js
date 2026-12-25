import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../../config.js';
import { createRng, hash2, lerp } from '../../utils/random.js';
import { displace, hashPoint, paint, prepare } from '../../utils/geometry.js';
import { getFlatMaterial } from '../textures.js';

const TAU = Math.PI * 2;

// Little camp scenes beside the trail, as if someone just stepped away: a
// stump with a tin mug on it, a fishing rod leaning on the stump, and a ring
// of stones round a cold fire. All code-built.

function spots(trail) {
  return config.camps.spots.map(([distance, offset]) => {
    const u = trail.sampleAtZ(-distance).u;
    const p = trail.curve.getPointAt(u);
    const t = trail.curve.getTangentAt(u);
    const length = Math.hypot(t.x, t.z);
    const x = p.x - (t.z / length) * offset;
    const z = p.z + (t.x / length) * offset;
    // +z of the camp faces back toward the trail
    return { x, z, yaw: Math.atan2(p.x - x, p.z - z) };
  });
}

// Circles to keep free of trees and plants
export function campClearings(trail) {
  return spots(trail).map((s) => ({ x: s.x, z: s.z, r: 2.3 }));
}

function colored(geometry, color, seed, vary = 0.14) {
  const g = prepare(geometry);
  const base = new THREE.Color(color);
  paint(g, (v, c, i) => c.copy(base).multiplyScalar(1 - vary + vary * 2 * hash2(Math.floor(i / 3), 3, seed)));
  return g;
}

// A thin round stick from a to b
function stick(a, b, r0, r1, color, seed) {
  const from = new THREE.Vector3(...a);
  const axis = new THREE.Vector3(...b).sub(from);
  const g = new THREE.CylinderGeometry(r1, r0, axis.length(), 6, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()));
  g.translate(from.x + axis.x / 2, from.y + axis.y / 2, from.z + axis.z / 2);
  return colored(g, color, seed);
}

function buildCamp(palette, seed) {
  const c = config.camps;
  const parts = [];
  // The stump, its pale cut top, and the mug on it
  parts.push(colored(new THREE.CylinderGeometry(0.33, 0.45, 0.55, 8).translate(0, 0.27, 0), palette.pineBark, seed));
  parts.push(colored(new THREE.CircleGeometry(0.33, 8).rotateX(-Math.PI / 2).translate(0, 0.552, 0), palette.cutWood, seed + 1, 0.06));
  parts.push(colored(new THREE.CylinderGeometry(0.09, 0.08, 0.17, 10).translate(0.05, 0.64, 0.08), c.tin, seed + 2, 0.05));
  parts.push(colored(new THREE.TorusGeometry(0.055, 0.016, 5, 10).translate(0.15, 0.65, 0.08), c.tin, seed + 3, 0.05));
  // The rod: butt on the ground, resting on the stump, line hanging from the tip
  parts.push(stick([0.95, 0.02, 0.5], [-0.75, 1.65, -0.35], 0.028, 0.008, c.rod, seed + 4));
  parts.push(stick([0.95, 0.02, 0.5], [0.66, 0.3, 0.355], 0.042, 0.042, c.cork, seed + 5));
  parts.push(colored(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 10).rotateX(Math.PI / 2).translate(0.55, 0.36, 0.33), c.tin, seed + 6));
  parts.push(stick([-0.75, 1.65, -0.35], [-0.92, 0.5, -0.4], 0.004, 0.004, c.line, seed + 7));
  parts.push(colored(new THREE.IcosahedronGeometry(0.05, 0).translate(-0.92, 0.48, -0.4), c.float, seed + 8));
  // The cold fire: a ring of stones and three charred sticks
  const fx = -1.05;
  const fz = 0.65;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const rock = new THREE.IcosahedronGeometry(0.13, 0);
    const g = colored(rock, palette.rock, seed + 10 + i, 0.22);
    displace(g, (v) => v.multiplyScalar(lerp(0.75, 1.2, hashPoint(v, seed + i))));
    g.scale(1, 0.75, 1).translate(fx + Math.cos(a) * 0.45, 0.07, fz + Math.sin(a) * 0.45);
    parts.push(g);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    parts.push(stick([fx + Math.cos(a) * 0.32, 0.05, fz + Math.sin(a) * 0.32], [fx - Math.cos(a) * 0.08, 0.16, fz - Math.sin(a) * 0.08], 0.05, 0.035, c.char, seed + 30 + i));
  }
  parts.forEach((g) => g.deleteAttribute('uv'));
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

export function createCamps(world) {
  const { trail, terrain, palette } = world;
  const rng = createRng(config.seed, 'camps');
  const group = new THREE.Group();
  const material = getFlatMaterial().clone();
  material.map = null;
  spots(trail).forEach((spot, i) => {
    const mesh = new THREE.Mesh(buildCamp(palette, 200 + i * 50), material);
    mesh.position.set(spot.x, terrain.heightAt(spot.x, spot.z) - 0.03, spot.z);
    mesh.rotation.y = spot.yaw + (rng() - 0.5) * 0.7;
    mesh.castShadow = Boolean(world.shadows);
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}
