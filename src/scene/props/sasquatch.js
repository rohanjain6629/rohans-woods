import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng, smoothstep } from '../../utils/random.js';
import { getFlatMaterial, getSoftMaterial } from '../textures.js';
import { buildPineGeometry } from '../trees/pine.js';
import { blob, mergedBlobs } from './squirrel.js';

// The woods' own Sasquatch, only seen through the lookout's binoculars: it
// leans out from behind a fat pine, grins, and ducks back now and then.

const color = (hex) => new THREE.Color(hex);
const FUR = color('#8A5230');
const FUR_DARK = color('#573020');
const SKIN = color('#C99A72');
const SKIN_DARK = color('#8E5F42');
const INK = color('#1E130C');
const TOOTH = color('#F3EBD8');
const LEAF = color('#8FA84A');

function mesh(parts) {
  const m = new THREE.Mesh(mergedBlobs(parts), getFlatMaterial());
  m.castShadow = true;
  return m;
}

// A shaggy, pear-shaped body, facing +z, standing on y = 0
function buildBody() {
  const parts = [];
  const add = (sx, sy, sz, x, y, z, a = FUR, b = FUR_DARK, detail = 1) =>
    parts.push(blob(400 + parts.length, detail, sx, sy, sz, x, y, z, a, b));

  add(0.62, 0.78, 0.48, 0, 1.25, 0); // belly
  add(0.68, 0.46, 0.46, 0, 1.72, 0); // shoulders
  add(0.5, 0.52, 0.44, 0, 2.3, 0.08); // head
  // A tall swept-over tuft, and a leaf caught in it
  add(0.26, 0.34, 0.24, 0.02, 2.76, 0.05);
  add(0.16, 0.26, 0.15, 0.14, 2.99, 0.07);
  add(0.09, 0.18, 0.09, 0.27, 3.1, 0.09);
  add(0.14, 0.04, 0.08, -0.17, 2.88, 0.24, LEAF, LEAF, 0);
  // Fur sticking out all round
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2;
    const y = 0.85 + ((i * 7) % 13) * 0.095;
    add(0.13, 0.2, 0.13, Math.cos(angle) * 0.57, y, Math.sin(angle) * 0.38);
  }
  // Face: a tan muzzle, one heavy brow, small eyes, a big nose, a lopsided grin
  add(0.34, 0.34, 0.14, 0, 2.2, 0.43, SKIN, SKIN);
  add(0.4, 0.09, 0.14, 0, 2.47, 0.49, FUR_DARK, FUR_DARK);
  for (const x of [-0.15, 0.15]) add(0.055, 0.065, 0.04, x, 2.36, 0.57, INK, INK, 0);
  add(0.14, 0.11, 0.13, 0, 2.23, 0.59, SKIN_DARK, SKIN_DARK);
  add(0.2, 0.055, 0.05, 0.02, 2.05, 0.56, INK, INK);
  add(0.14, 0.025, 0.04, 0.02, 2.075, 0.595, TOOTH, TOOTH, 0);
  // Stumpy legs and very big feet
  for (const side of [-1, 1]) {
    add(0.23, 0.42, 0.25, side * 0.3, 0.55, 0);
    add(0.25, 0.14, 0.42, side * 0.34, 0.13, 0.16, SKIN_DARK, FUR_DARK);
  }
  // The outside arm hangs long, ending in a big mitt
  add(0.19, 0.42, 0.2, 0.7, 1.5, 0.02);
  add(0.16, 0.4, 0.17, 0.82, 0.95, 0.08);
  add(0.18, 0.2, 0.13, 0.85, 0.53, 0.12, SKIN_DARK, SKIN_DARK);
  return mesh(parts);
}

// The other hand, curled round the trunk
function buildGrip(radius) {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    parts.push(blob(700 + i, 1, 0.19, 0.065, 0.1, radius * 0.72, 1.62 + i * 0.13, radius * 0.78, SKIN_DARK, SKIN));
  }
  parts.push(blob(710, 1, 0.14, 0.27, 0.12, radius * 0.98, 1.8, radius * 0.45, FUR, FUR_DARK));
  return mesh(parts);
}

// spot: where the tower stands. Returns the scene group, where the binoculars
// look from and at, and update(looking, time).
export function createSasquatch(world, spot, { still = false } = {}) {
  const { terrain, meadow, palette } = world;
  const height = config.lookout.floorHeight + config.lookout.eyeHeight;
  const base = terrain.heightAt(spot.x, spot.z) - 0.1;

  // Out past the far window, on dry ground: the nearest such place to straight ahead
  let at = null;
  for (const turn of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.85, -0.85, 1.1, -1.1, 1.4, -1.4]) {
    for (const d of [32, 38, 44, 50, 56, 62]) {
      const x = spot.x - Math.sin(spot.facing + turn) * d;
      const z = spot.z - Math.cos(spot.facing + turn) * d;
      // dry, with dry ground in front of it too
      const dry = (k) => terrain.heightAt(x + ((spot.x - x) / d) * k, z + ((spot.z - z) / d) * k) > meadow.lake.level + 0.3;
      if (!at && meadow.lake.signedDist(x, z) > 3 && dry(0) && dry(4)) at = { x, z };
    }
  }
  at ??= { x: spot.x - Math.sin(spot.facing) * 34, z: spot.z - Math.cos(spot.facing) * 34 };

  const ground = terrain.heightAt(at.x, at.z);
  const toward = new THREE.Vector3(spot.x - at.x, 0, spot.z - at.z).normalize();
  // Just beyond the deck rail, so nothing of the tower is in the way
  const eye = new THREE.Vector3(spot.x, base + height, spot.z).addScaledVector(toward, -4.6);
  const aim = new THREE.Vector3(at.x, ground + 1.9, at.z);

  const group = new THREE.Group();
  group.position.set(at.x, ground, at.z);
  group.rotation.y = Math.atan2(toward.x, toward.z); // +z faces the tower

  const radius = 0.62;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.75, radius, 7, 9), new THREE.MeshLambertMaterial({ color: palette.pineBark, flatShading: true }));
  trunk.position.y = 3.3;
  trunk.castShadow = true;
  const crown = new THREE.Mesh(buildPineGeometry(createRng(config.seed, 'sasquatch'), palette), getSoftMaterial());
  crown.position.set(0, 1.4, -0.1); // boughs well clear of its head
  group.add(trunk, crown);

  const body = buildBody();
  const grip = buildGrip(radius);
  body.visible = grip.visible = false;
  group.add(body, grip);

  let since = null;
  function update(looking, time) {
    body.visible = grip.visible = looking;
    if (!looking) {
      since = null;
      return;
    }
    since ??= time;
    const t = time - since;
    // Leans out after a moment; every so often loses its nerve and ducks back
    const duck = t % 7;
    const out = still ? 1 : smoothstep(0.5, 1.2, t) * (1 - smoothstep(5.2, 5.5, duck) * (1 - smoothstep(6.3, 6.8, duck)));
    body.position.set(out * 0.8, 0, -0.6);
    body.rotation.z = -0.16 * out;
    grip.visible = out > 0.6;
  }

  return { group, eye, aim, update };
}
