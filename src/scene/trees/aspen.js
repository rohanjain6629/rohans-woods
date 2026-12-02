import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../../config.js';
import { hash2, lerp, smoothstep } from '../../utils/random.js';
import { displace, faceNormals, fromTriangles, hashPoint, paint, prepare, scaleUv, softNormals } from '../../utils/geometry.js';

const TAU = Math.PI * 2;

// One aspen as a single merged geometry, standing on y = 0: a tall, slightly
// crooked off-white trunk with dark eye marks and scar bands, and a canopy of
// low-poly leaf clusters.
export function buildAspenGeometry(rng, palette) {
  const a = config.trees.aspen;
  const height = lerp(a.heightMin, a.heightMax, rng());
  const radius = lerp(a.trunkMin, a.trunkMax, rng());
  const seed = Math.floor(rng() * 1e6);

  // Pushed past 1 so the trunks stay white and the leaves glow, even on their shaded side
  const bark = new THREE.Color(palette.aspenBark).multiplyScalar(a.barkGlow);
  const mark = new THREE.Color(palette.aspenMark);
  const leaf = new THREE.Color(palette.aspenLeaf).multiplyScalar(a.leafGlow);
  const leafDark = new THREE.Color(palette.aspenLeafDark).multiplyScalar(a.leafGlow);
  const gold = new THREE.Color(palette.aspenLeafGold).multiplyScalar(a.leafGlow);
  const parts = [];

  // The trunk's wander, as offsets at a given height (zero at the ground)
  const bendAmp = lerp(0.1, 0.4, rng());
  const bendPhase = rng() * TAU;
  const leanX = (rng() - 0.5) * 0.7;
  const leanZ = (rng() - 0.5) * 0.7;
  const bendX = (y) =>
    (Math.sin((y / height) * Math.PI * 1.3 + bendPhase) - Math.sin(bendPhase)) * bendAmp + (y / height) * leanX;
  const bendZ = (y) => (y / height) * leanZ;
  const radiusAt = (y) => lerp(radius, radius * 0.4, y / height);

  // --- Trunk ---
  const rows = 9;
  const trunk = prepare(new THREE.CylinderGeometry(radius * 0.4, radius, height, 6, rows, true));
  trunk.translate(0, height / 2, 0);
  paint(trunk, (v, c, i) => {
    const face = hash2(Math.floor(i / 3), 1, seed);
    c.copy(bark).multiplyScalar(lerp(0.96, 1.02, face));
    // Gray scar bands ringing the trunk
    const row = Math.round((v.y / height) * rows);
    if (hash2(row, 5, seed) < 0.25) c.lerp(mark, 0.4);
    // Rough, dark bark at the foot
    c.lerp(mark, smoothstep(1.5, 0, v.y) * 0.6);
  });
  scaleUv(trunk, 2, 1.5);
  // Round, not faceted (set before the bend, which only nudges the normals' meaning slightly)
  softNormals(trunk, (v, n) => n.set(v.x, 0.05, v.z), 0.05);
  displace(trunk, (v) => {
    v.x += bendX(v.y);
    v.z += bendZ(v.y);
  });
  parts.push(trunk);

  // --- Eye marks: small dark diamonds lying flat on the bark ---
  // Each sits on one of the trunk's six faces, just proud of it, so it never
  // floats off a crooked trunk
  const sides = 6;
  const apothem = Math.cos(Math.PI / sides);
  const corners = [];
  for (let m = 0; m < a.marks; m++) {
    const y = lerp(0.7, height * 0.72, rng());
    const theta = (Math.floor(rng() * sides) + 0.5) * (TAU / sides); // a face's middle
    const reach = radiusAt(y) * apothem * 1.04;
    const w = radiusAt(y) * lerp(0.22, 0.42, rng()); // the face is radiusAt(y) wide
    const h = w * lerp(0.3, 0.55, rng());
    const cx = Math.sin(theta) * reach + bendX(y);
    const cz = Math.cos(theta) * reach + bendZ(y);
    const tx = Math.cos(theta) * w;
    const tz = -Math.sin(theta) * w;
    const left = [cx - tx, y, cz - tz];
    const right = [cx + tx, y, cz + tz];
    corners.push(...left, cx, y - h, cz, ...right, ...left, ...right, cx, y + h, cz);
  }
  parts.push(faceNormals(paint(fromTriangles(corners), (v, c) => c.copy(mark))));

  // --- Canopy: clusters of faceted blobs, lighter on top ---
  const blobs = a.blobs + (rng() < 0.5 ? 1 : 0);
  // Where the canopy starts varies tree to tree, so the grove isn't rows of umbrellas
  const start = lerp(a.canopyLow, a.canopyHigh, rng());
  for (let k = 0; k < blobs; k++) {
    const blobSeed = seed + (k + 1) * 17;
    const y = lerp(height * start, height, rng());
    const spread = lerp(1.3, 0.35, (y / height - start) / (1 - start)) * a.canopySpread;
    const angle = rng() * TAU;
    const dist = rng() * spread;

    const blob = prepare(new THREE.IcosahedronGeometry(1, 0));
    displace(blob, (v) => v.multiplyScalar(lerp(0.8, 1.2, hashPoint(v, blobSeed))));
    // Color in big soft shapes: lighter on top, some clusters turning gold
    const goldness = hash2(k, 9, seed) > 0.72 ? lerp(0.35, 0.6, hash2(k, 10, seed)) : 0;
    paint(blob, (v, c, i) => {
      const face = hash2(Math.floor(i / 3), 7, blobSeed);
      c.copy(leafDark).lerp(leaf, smoothstep(-1.2, 0.6, v.y) * 0.85 + face * 0.06).lerp(gold, goldness);
    });
    scaleUv(blob, 3, 3);
    // One soft mass: normals straight out from the cluster's middle
    softNormals(blob, (v, n) => n.copy(v));
    const size = a.blobSize;
    blob.scale(lerp(0.9, 1.6, rng()) * size, lerp(0.65, 1.05, rng()) * size, lerp(0.9, 1.6, rng()) * size);
    blob.rotateY(rng() * TAU);
    blob.translate(bendX(y) + Math.cos(angle) * dist, y, bendZ(y) + Math.sin(angle) * dist);
    parts.push(blob);
  }

  // The parts carry their own normals
  return mergeGeometries(parts);
}
