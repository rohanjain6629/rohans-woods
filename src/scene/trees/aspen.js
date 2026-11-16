import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from '../../config.js';
import { hash2, lerp, smoothstep } from '../../utils/random.js';
import { displace, fromTriangles, hashPoint, paint, prepare, scaleUv } from '../../utils/geometry.js';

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
    c.copy(bark).multiplyScalar(lerp(0.88, 1.03, face));
    // Gray scar bands ringing the trunk
    const row = Math.round((v.y / height) * rows);
    if (hash2(row, 5, seed) < 0.25) c.lerp(mark, 0.4);
    // Rough, dark bark at the foot
    c.lerp(mark, smoothstep(1.5, 0, v.y) * 0.6);
  });
  displace(trunk, (v) => {
    v.x += bendX(v.y);
    v.z += bendZ(v.y);
  });
  scaleUv(trunk, 2, 1.5);
  parts.push(trunk);

  // --- Eye marks: small dark diamonds lying on the bark ---
  const corners = [];
  for (let m = 0; m < a.marks; m++) {
    const y = lerp(0.7, height * 0.72, rng());
    const angle = rng() * TAU;
    const reach = radiusAt(y) * 1.03;
    const w = reach * lerp(0.4, 0.75, rng());
    const h = w * lerp(0.3, 0.55, rng());
    const cx = Math.cos(angle) * reach + bendX(y);
    const cz = Math.sin(angle) * reach + bendZ(y);
    const tx = -Math.sin(angle) * w;
    const tz = Math.cos(angle) * w;
    const left = [cx - tx, y, cz - tz];
    const right = [cx + tx, y, cz + tz];
    corners.push(...left, cx, y - h, cz, ...right, ...left, ...right, cx, y + h, cz);
  }
  parts.push(paint(fromTriangles(corners), (v, c) => c.copy(mark)));

  // --- Canopy: clusters of faceted blobs, lighter on top ---
  const blobs = a.blobs + (rng() < 0.5 ? 1 : 0);
  for (let k = 0; k < blobs; k++) {
    const blobSeed = seed + (k + 1) * 17;
    const y = lerp(height * 0.6, height, rng());
    const spread = lerp(1.3, 0.35, (y / height - 0.6) / 0.4) * a.canopySpread;
    const angle = rng() * TAU;
    const dist = rng() * spread;

    const blob = prepare(new THREE.IcosahedronGeometry(1, 0));
    displace(blob, (v) => v.multiplyScalar(lerp(0.8, 1.2, hashPoint(v, blobSeed))));
    paint(blob, (v, c, i) => {
      const face = hash2(Math.floor(i / 3), 7, blobSeed);
      c.copy(leafDark).lerp(leaf, smoothstep(-1.2, 0.6, v.y) * 0.7 + face * 0.3);
      if (face > 0.84) c.lerp(gold, 0.65);
    });
    scaleUv(blob, 3, 3);
    blob.scale(lerp(0.9, 1.6, rng()), lerp(0.65, 1.05, rng()), lerp(0.9, 1.6, rng()));
    blob.rotateY(rng() * TAU);
    blob.translate(bendX(y) + Math.cos(angle) * dist, y, bendZ(y) + Math.sin(angle) * dist);
    parts.push(blob);
  }

  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  return geometry;
}
