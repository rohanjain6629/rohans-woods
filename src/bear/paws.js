import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../config.js';
import { lerp } from '../utils/random.js';
import { displace, hashPoint, paint, prepare } from '../utils/geometry.js';

// The paws fill a big share of the screen, so unlike the rest of the woods they
// are smooth-shaded: welded, with soft normals, and a warm rim of light round
// their edges so they read as soft silhouettes rather than faceted rocks.
function createPawMaterial(palette) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const rimColor = new THREE.Color(palette.sunLight).multiplyScalar(config.bear.rim);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: rimColor };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float facing = abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += rimColor * pow(1.0 - facing, 3.0);`,
      );
  };
  return material;
}

// The bear's two front paws, built from primitives and parented to the
// camera so they stay fixed in the view. Each paw is a shoulder joint holding
// a shaggy forearm, and a wrist joint holding the paw itself. gait.js poses
// the joints; nothing here moves on its own.

// Welded so the normals come out smooth
function merged(parts) {
  for (const part of parts) part.deleteAttribute('uv');
  const geometry = mergeVertices(mergeGeometries(parts), 1e-4);
  geometry.computeVertexNormals();
  return geometry;
}

// A faceted blob: the building block for the paw, toes and pads
function blob(seed, detail, sx, sy, sz, x, y, z, color, colorB) {
  const g = prepare(new THREE.IcosahedronGeometry(1, detail + 1));
  displace(g, (v) => v.multiplyScalar(lerp(0.93, 1.07, hashPoint(v, seed))));
  // Lighter on top, with soft mottling (by position, so the colors blend across faces)
  paint(g, (v, c) => c.copy(color).lerp(colorB, (v.y * 0.5 + 0.5) * 0.4 + hashPoint(v, seed + 1) * 0.2).multiplyScalar(0.82));
  return g.scale(sx, sy, sz).translate(x, y, z);
}

// The forearm: a tapered, shaggy cylinder running from the shoulder (origin)
// forward along -Z to the wrist
function buildForearm(palette) {
  const fur = new THREE.Color(palette.fur);
  const furLight = new THREE.Color(palette.furLight);
  const length = config.bear.armLength;
  const g = prepare(new THREE.CylinderGeometry(0.078, 0.13, length, 12, 6, true));
  displace(g, (v) => {
    const shag = lerp(0.94, 1.08, hashPoint(v, 3));
    v.x *= shag;
    v.z *= shag;
  });
  // Darker back toward the shoulder, so the forearm fades into the frame's edge
  const shade = fur.clone().multiplyScalar(0.55);
  paint(g, (v, c) => c.copy(shade).lerp(furLight, ((v.y + length / 2) / length) * 0.75 + hashPoint(v, 4) * 0.15));
  g.rotateX(-Math.PI / 2).translate(0, 0, -length / 2);
  return merged([g]);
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
  const material = createPawMaterial(palette);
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
