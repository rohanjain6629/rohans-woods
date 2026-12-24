import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng, lerp } from '../../utils/random.js';
import { buildInstances } from '../../utils/geometry.js';
import { woodsParts } from '../assets.js';
import { getFlatMaterial } from '../textures.js';

const TAU = Math.PI * 2;

// Berry bushes just past the river crossing, on the left: the bush models (or a
// faceted blob on the low tier) studded with red berries, for the bear up there.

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

export function createBerryBushes(world) {
  const { trail, terrain, assets } = world;
  const b = config.berries;
  const rng = createRng(config.seed, 'berries');
  const group = new THREE.Group();

  const model = assets?.get('Bush');
  const blob = () => {
    const g = new THREE.IcosahedronGeometry(0.5, 2).translate(0, 0.5, 0);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [0.09, 0.2, 0.07][i % 3]), 3));
    return g;
  };
  const parts = model ? woodsParts(model) : [{ geometry: blob(), material: getFlatMaterial() }];
  const size = model ? model.size : new THREE.Vector3(1, 1, 1);

  const bushes = spots(trail).map((s) => {
    const k = s.size / size.y;
    return { x: s.x, y: terrain.heightAt(s.x, s.z) - 0.08, z: s.z, s: k, ry: rng() * TAU, height: s.size, width: size.x * k, color: new THREE.Color(0.34, 0.42, 0.4) };
  });
  for (const part of parts) {
    const mesh = buildInstances(part.geometry, part.material, bushes);
    mesh.castShadow = Boolean(world.shadows);
    group.add(mesh);
  }

  // Berries in little clusters over the upper part of each bush, just proud of the leaves
  const berries = [];
  for (const bush of bushes) {
    for (let i = 0; i < b.perBush; i += 3) {
      const around = rng() * TAU;
      const up = lerp(0.05, 1.35, rng()); // angle down from the crown
      const out = Math.sin(up) * bush.width * 0.5;
      const y = bush.y + bush.height * (0.45 + 0.55 * Math.cos(up));
      for (let j = 0; j < 3; j++) {
        berries.push({
          x: bush.x + Math.cos(around) * out + (rng() - 0.5) * 0.1,
          y: y + (rng() - 0.5) * 0.1,
          z: bush.z + Math.sin(around) * out + (rng() - 0.5) * 0.1,
          s: lerp(0.032, 0.05, rng()),
        });
      }
    }
  }
  const berry = new THREE.IcosahedronGeometry(1, 0);
  const material = new THREE.MeshLambertMaterial({ color: b.color, flatShading: true, emissive: '#3a0a10' });
  group.add(buildInstances(berry, material, berries));
  return group;
}
