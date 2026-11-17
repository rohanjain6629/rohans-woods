import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2, lerp } from '../../utils/random.js';
import { displace, hashPoint, paint, prepare } from '../../utils/geometry.js';

// Faceted blobs for small creatures: the same building block the paws use.
export function blob(seed, detail, sx, sy, sz, x, y, z, color, colorB) {
  const g = prepare(new THREE.IcosahedronGeometry(1, detail));
  displace(g, (v) => v.multiplyScalar(lerp(0.88, 1.12, hashPoint(v, seed))));
  paint(g, (v, c, i) => c.copy(color).lerp(colorB, hash2(Math.floor(i / 3), 1, seed) * 0.6));
  return g.scale(sx, sy, sz).translate(x, y, z);
}

export function mergedBlobs(parts) {
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  parts.forEach((g) => g.dispose());
  return geometry;
}
