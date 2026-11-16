import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../config.js';
import { hash2, lerp } from '../utils/random.js';
import { displace, hashPoint, paint, prepare } from '../utils/geometry.js';
import { getFlatMaterial } from '../scene/textures.js';

// The bear's two front paws, built from primitives and parented to the
// camera so they stay fixed in the view. Each paw is a shoulder joint holding
// a shaggy forearm, and a wrist joint holding the paw itself. gait.js poses
// the joints; nothing here moves on its own.

function merged(parts) {
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  return geometry;
}

// A faceted blob: the building block for the paw, toes and pads
function blob(seed, detail, sx, sy, sz, x, y, z, color, colorB) {
  const g = prepare(new THREE.IcosahedronGeometry(1, detail));
  displace(g, (v) => v.multiplyScalar(lerp(0.86, 1.14, hashPoint(v, seed))));
  paint(g, (v, c, i) => c.copy(color).lerp(colorB, hash2(Math.floor(i / 3), 1, seed)));
  return g.scale(sx, sy, sz).translate(x, y, z);
}

// The forearm: a tapered, shaggy cylinder running from the shoulder (origin)
// forward along -Z to the wrist
function buildForearm(palette) {
  const fur = new THREE.Color(palette.fur);
  const furLight = new THREE.Color(palette.furLight);
  const length = config.bear.armLength;
  const g = prepare(new THREE.CylinderGeometry(0.078, 0.13, length, 8, 4, true));
  displace(g, (v) => {
    const shag = lerp(0.9, 1.14, hashPoint(v, 3));
    v.x *= shag;
    v.z *= shag;
  });
  paint(g, (v, c, i) => c.copy(fur).lerp(furLight, hash2(Math.floor(i / 3), 2, 3) * 0.8));
  g.rotateX(-Math.PI / 2).translate(0, 0, -length / 2);
  g.computeVertexNormals();
  return g;
}

// The paw, with its wrist at the origin and toes pointing along -Z:
// a broad squashed pad of fur, four toes, claws, and dark pads underneath
function buildPaw(palette) {
  const fur = new THREE.Color(palette.fur);
  const furLight = new THREE.Color(palette.furLight);
  const pad = new THREE.Color(palette.pad);
  const padLight = pad.clone().multiplyScalar(1.5);
  const claw = new THREE.Color(palette.claw);
  const clawDark = claw.clone().multiplyScalar(0.7);

  const parts = [
    blob(11, 1, 0.15, 0.09, 0.17, 0, -0.01, -0.1, fur, furLight),
    blob(12, 0, 0.085, 0.02, 0.07, 0, -0.09, -0.09, pad, padLight), // main pad
  ];

  const toes = [-0.098, -0.034, 0.034, 0.098];
  toes.forEach((x, i) => {
    const outer = i === 0 || i === 3;
    const z = outer ? -0.225 : -0.25;
    parts.push(blob(20 + i, 0, 0.044, 0.042, 0.066, x, -0.02, z - 0.01, furLight, fur));
    parts.push(blob(30 + i, 0, 0.03, 0.015, 0.035, x, -0.062, z, pad, padLight));

    const spike = prepare(new THREE.ConeGeometry(0.022, 0.11, 5));
    paint(spike, (v, c) => c.copy(clawDark).lerp(claw, (v.y + 0.055) / 0.11));
    // Tip forward and curving down
    spike.rotateX(-(Math.PI / 2 + 0.45)).translate(x, -0.04, z - 0.095);
    parts.push(spike);
  });

  return merged(parts);
}

export function createPaws(palette) {
  const group = new THREE.Group();
  const material = getFlatMaterial();
  const forearm = buildForearm(palette);
  const pawGeometry = buildPaw(palette);

  // side: -1 = left, 1 = right
  const paws = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    const wrist = new THREE.Group();
    wrist.position.z = -config.bear.armLength;
    wrist.add(new THREE.Mesh(pawGeometry, material));
    shoulder.add(new THREE.Mesh(forearm, material), wrist);
    group.add(shoulder);
    return { side, shoulder, wrist };
  });

  return { group, paws };
}
