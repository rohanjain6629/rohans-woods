import * as THREE from 'three';
import { config } from '../config.js';

const LOOKUP_SAMPLES = 2048;

// The trail as a winding CatmullRomCurve3 through the hand-placed control
// points in config.trail.points. It starts at the origin and heads toward -Z,
// and never doubles back in z, which keeps the lookups below cheap.
export function createTrail() {
  const points = config.trail.points.map(([dist, x, y]) => new THREE.Vector3(x, y, -dist));
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = 3000;
  curve.updateArcLengths();

  // Evenly spaced samples along the curve
  const N = LOOKUP_SAMPLES;
  const xs = new Float32Array(N + 1);
  const ys = new Float32Array(N + 1);
  const zs = new Float32Array(N + 1);
  const p = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    curve.getPointAt(i / N, p);
    xs[i] = p.x;
    ys[i] = p.y;
    zs[i] = p.z;
    if (i > 0 && zs[i] >= zs[i - 1]) console.warn('Trail doubles back in z near progress', i / N);
  }

  // Index of the sample at or just before z (samples run toward -Z)
  function indexAtZ(z) {
    if (z >= zs[0]) return 0;
    if (z <= zs[N]) return N - 1;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (zs[mid] >= z) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  const sample = { x: 0, y: 0, u: 0 };

  // Trail center at a given z: { x, y, u } where u is progress (0..1).
  // Clamps to the ends. Returns a shared object; copy what you need.
  function sampleAtZ(z) {
    const lo = indexAtZ(z);
    const f = THREE.MathUtils.clamp((zs[lo] - z) / (zs[lo] - zs[lo + 1]), 0, 1);
    sample.x = xs[lo] + (xs[lo + 1] - xs[lo]) * f;
    sample.y = ys[lo] + (ys[lo + 1] - ys[lo]) * f;
    sample.u = (lo + f) / N;
    return sample;
  }

  const hit = { dist: Infinity, y: 0, u: 0 };

  // True nearest point on the trail: { dist, y, u }. Exact within
  // config.trail.searchRadius; beyond it, dist is Infinity.
  function nearest(x, z, out = hit) {
    const R = config.trail.searchRadius;
    const from = indexAtZ(z + R);
    const to = indexAtZ(z - R) + 1;
    let best = R * R;
    let bestIndex = -1;
    for (let i = from; i <= to; i++) {
      const dx = xs[i] - x;
      const dz = zs[i] - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) {
        best = d2;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) {
      out.dist = Infinity;
      return out;
    }
    out.dist = Math.sqrt(best);
    out.y = ys[bestIndex];
    out.u = bestIndex / N;
    return out;
  }

  // Distance to the walked path: the trail itself plus the straight run-out
  // the ribbon makes past its end. Scatter uses this to keep the path clear.
  const end = curve.getPointAt(1);
  const endTangent = curve.getTangentAt(1);
  function clearance(x, z) {
    const along = THREE.MathUtils.clamp(
      (x - end.x) * endTangent.x + (z - end.z) * endTangent.z,
      0,
      config.trail.runout,
    );
    const runoutDist = Math.hypot(x - end.x - endTangent.x * along, z - end.z - endTangent.z * along);
    return Math.min(nearest(x, z).dist, runoutDist);
  }

  return {
    curve,
    clearance,
    length: curve.getLength(),
    startZ: zs[0],
    endZ: zs[N],
    sampleAtZ,
    nearest,
  };
}
