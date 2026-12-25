import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2, lerp } from '../../utils/random.js';
import { displace, hashPoint, paint, prepare } from '../../utils/geometry.js';
import { getFlatMaterial } from '../textures.js';

// A whole bear, seen from outside: a low-poly body built from faceted blobs,
// with four legs on hip joints so it can walk. It stands on y = 0 facing -Z
// and is about 1.1 units tall at the shoulder.

function blob(seed, detail, sx, sy, sz, x, y, z, color, colorB) {
  const g = prepare(new THREE.IcosahedronGeometry(1, detail));
  displace(g, (v) => v.multiplyScalar(lerp(0.88, 1.12, hashPoint(v, seed))));
  paint(g, (v, c, i) => c.copy(color).lerp(colorB, hash2(Math.floor(i / 3), 1, seed)));
  return g.scale(sx, sy, sz).translate(x, y, z);
}

function merged(parts) {
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  parts.forEach((g) => g.dispose());
  return geometry;
}

const HIP = 0.66; // height of the hip joints = leg length
const NECK = { x: 0, y: 0.92, z: -0.82 };
let coat; // the bears' own copy of the flat material, with a little warmth so they aren't black shapes at dusk
let shared; // every bear uses the same two geometries

function geometries(palette) {
  if (shared) return shared;
  const fur = new THREE.Color(palette.fur);
  const light = new THREE.Color(palette.furLight);
  const dark = new THREE.Color(palette.pad);
  const muzzle = light.clone().lerp(new THREE.Color(palette.claw), 0.35);

  const body = merged([
    blob(1, 1, 0.5, 0.46, 0.78, 0, 0.84, 0.08, fur, light), // barrel
    blob(2, 1, 0.5, 0.5, 0.5, 0, 0.82, 0.55, fur, light), // rump
    blob(3, 1, 0.47, 0.47, 0.46, 0, 0.94, -0.5, fur, light), // shoulder hump
    blob(12, 0, 0.3, 0.3, 0.3, 0, 0.92, -0.8, fur, light), // neck, so a turned head never shows a gap
    blob(11, 0, 0.1, 0.1, 0.1, 0, 0.95, 1.03, fur, light), // tail
  ]);
  // The head turns about the neck, so its geometry is built around that point
  const head = merged([
    blob(4, 1, 0.3, 0.28, 0.32, 0, 0.92, -1.05, fur, light), // skull
    blob(5, 0, 0.15, 0.13, 0.2, 0, 0.84, -1.34, muzzle, light), // snout
    blob(6, 0, 0.06, 0.05, 0.05, 0, 0.87, -1.53, dark, dark), // nose
    blob(7, 0, 0.1, 0.11, 0.07, -0.2, 1.19, -0.98, fur, dark), // ears
    blob(8, 0, 0.1, 0.11, 0.07, 0.2, 1.19, -0.98, fur, dark),
    blob(9, 0, 0.03, 0.03, 0.03, -0.13, 0.99, -1.31, dark, dark), // eyes
    blob(10, 0, 0.03, 0.03, 0.03, 0.13, 0.99, -1.31, dark, dark),
  ]).translate(-NECK.x, -NECK.y, -NECK.z);

  // A leg hangs from its hip joint (the origin) down to the paw
  const shin = prepare(new THREE.CylinderGeometry(0.17, 0.12, HIP, 7, 2, true)).translate(0, -HIP / 2, 0);
  displace(shin, (v) => {
    const shag = lerp(0.9, 1.12, hashPoint(v, 21));
    v.x *= shag;
    v.z *= shag;
  });
  paint(shin, (v, c, i) => c.copy(fur).lerp(light, hash2(Math.floor(i / 3), 2, 21) * 0.7));
  const leg = merged([shin, blob(22, 0, 0.16, 0.09, 0.2, 0, -HIP + 0.08, -0.05, fur, dark)]);

  shared = { body, leg, head };
  return shared;
}

// Returns { group, pose(phase, stride) }. `phase` turns the walk cycle
// (radians), `stride` is how big the steps are (0 = standing still).
export function createBearModel(palette) {
  const { body, leg, head: headGeometry } = geometries(palette);
  if (!coat) {
    coat = getFlatMaterial().clone();
    coat.emissive = new THREE.Color('#1d0e06');
  }
  const material = coat;
  const group = new THREE.Group();
  const torso = new THREE.Mesh(body, material);
  group.add(torso);
  const head = new THREE.Mesh(headGeometry, material);
  head.position.set(NECK.x, NECK.y, NECK.z);
  head.rotation.order = 'YXZ';
  torso.add(head);

  const legs = [
    { x: -0.3, z: -0.5, offset: 0 }, // front left
    { x: 0.3, z: -0.5, offset: Math.PI },
    { x: -0.3, z: 0.52, offset: Math.PI }, // hind left steps with front right
    { x: 0.3, z: 0.52, offset: 0 },
  ].map((spec) => {
    const mesh = new THREE.Mesh(leg, material);
    mesh.position.set(spec.x, HIP, spec.z);
    group.add(mesh);
    return { mesh, ...spec };
  });

  function pose(phase, stride) {
    for (const { mesh, offset } of legs) mesh.rotation.x = Math.sin(phase + offset) * 0.55 * stride;
    torso.position.y = Math.abs(Math.sin(phase)) * 0.03 * stride;
    torso.rotation.z = Math.sin(phase) * 0.03 * stride;
  }

  // yaw: + turns toward the bear's left (-x). pitch: + lifts the nose.
  function look(yaw, pitch) {
    head.rotation.set(pitch, yaw, 0);
  }

  return { group, torso, head, legs, pose, look, hip: HIP };
}
