import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, smoothstep } from '../utils/random.js';

const LOOKUP_SAMPLES = 1024;

// The trail as a gently winding CatmullRomCurve3. It starts at the origin and
// heads toward -Z. `baseHeight(x, z)` gives the rolling-hill height it rides on.
export function createTrail(baseHeight) {
  const { length, pointSpacing, wander, straightStart } = config.trail;
  const rng = createRng(config.seed, 'trail');

  // Winding = a few sine waves with seeded phases
  const waves = [
    { freq: 0.018, amp: 0.6 },
    { freq: 0.037, amp: 0.3 },
    { freq: 0.071, amp: 0.1 },
  ].map((w) => ({ ...w, phase: rng() * Math.PI * 2 }));

  const points = [];
  const count = Math.round(length / pointSpacing);
  for (let i = 0; i <= count; i++) {
    const dist = (i / count) * length;
    let x = 0;
    for (const w of waves) x += w.amp * Math.sin(w.freq * dist + w.phase);
    x *= wander * smoothstep(0, straightStart, dist);
    const z = -dist;
    points.push(new THREE.Vector3(x, baseHeight(x, z), z));
  }

  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = 2000;
  curve.updateArcLengths();

  // Lookup table by z (the trail never doubles back in z), so terrain and
  // scatter can ask "where is the trail at this z?" cheaply.
  const xs = new Float32Array(LOOKUP_SAMPLES + 1);
  const ys = new Float32Array(LOOKUP_SAMPLES + 1);
  const zs = new Float32Array(LOOKUP_SAMPLES + 1);
  const p = new THREE.Vector3();
  for (let i = 0; i <= LOOKUP_SAMPLES; i++) {
    curve.getPointAt(i / LOOKUP_SAMPLES, p);
    xs[i] = p.x;
    ys[i] = p.y;
    zs[i] = p.z;
  }

  const sample = { x: 0, y: 0, u: 0 };

  // Trail center at a given z: { x, y, u } where u is progress (0..1).
  // Clamps to the ends. Returns a shared object; copy what you need.
  function sampleAtZ(z) {
    let lo = 0;
    let f = 0;
    if (z <= zs[LOOKUP_SAMPLES]) {
      lo = LOOKUP_SAMPLES - 1;
      f = 1;
    } else if (z < zs[0]) {
      let hi = LOOKUP_SAMPLES;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (zs[mid] >= z) lo = mid;
        else hi = mid;
      }
      f = (zs[lo] - z) / (zs[lo] - zs[lo + 1]);
    }
    sample.x = xs[lo] + (xs[lo + 1] - xs[lo]) * f;
    sample.y = ys[lo] + (ys[lo + 1] - ys[lo]) * f;
    sample.u = (lo + f) / LOOKUP_SAMPLES;
    return sample;
  }

  return {
    curve,
    length: curve.getLength(),
    startZ: zs[0],
    endZ: zs[LOOKUP_SAMPLES],
    sampleAtZ,
  };
}
