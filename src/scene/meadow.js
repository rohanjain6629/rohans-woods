import { config } from '../config.js';
import { createRng, smoothstep } from '../utils/random.js';

// The meadow: a large irregular clearing at the end of the trail, with the
// lookout's low hill inside it. Terrain, scatter and foliage all ask this
// shape where the clearing is.
export function createMeadowShape(trail) {
  const m = config.meadow;
  const rng = createRng(config.seed, 'meadow');
  const phases = m.wobble.map(() => rng() * Math.PI * 2);
  const lobes = [3, 5, 8];

  const center = trail.curve.getPointAt(m.centerU);
  const end = trail.curve.getPointAt(1);
  const tangent = trail.curve.getTangentAt(1);
  // Where the lookout tower stands: just past the end of the trail
  const lookout = end.clone().addScaledVector(tangent, config.stops.lookoutDistance);

  function radiusAt(angle) {
    let r = 1;
    for (let i = 0; i < lobes.length; i++) r += m.wobble[i] * Math.sin(lobes[i] * angle + phases[i]);
    return m.radius * r;
  }

  // Distance to the clearing's edge: negative inside, positive outside
  function signedDist(x, z) {
    const dx = x - center.x;
    const dz = z - center.z;
    return Math.hypot(dx, dz) - radiusAt(Math.atan2(dz, dx));
  }

  // Extra ground height from the lookout hill
  function hillAt(x, z) {
    const d = Math.hypot(x - lookout.x, z - lookout.z);
    return m.hillHeight * smoothstep(m.hillRadius, 0, d);
  }

  return { center, lookout, lookoutFacing: tangent, radiusAt, signedDist, hillAt };
}
