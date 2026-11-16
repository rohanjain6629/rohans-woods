import { config } from '../config.js';
import { smoothstep } from '../utils/random.js';

// Forest-zone weights along the trail. `u` is progress (0..1).
// 0–0.30 trailhead pines, 0.30–0.65 aspen grove, 0.65–0.82 pines thinning,
// 0.82–1 meadow (the meadow's actual footprint comes from meadow.js).

// 1 inside the aspen grove, 0 among the pines.
export function aspenWeight(u) {
  const { aspenStart, aspenEnd, blend } = config.zones;
  return (
    smoothstep(aspenStart - blend, aspenStart + blend, u) *
    (1 - smoothstep(aspenEnd - blend, aspenEnd + blend, u))
  );
}

// Share of trees kept: 1 in the full forest, falling toward the meadow.
export function treeDensity(u) {
  const { thinStart, meadowStart, thinKeep } = config.zones;
  return 1 - smoothstep(thinStart, meadowStart, u) * (1 - thinKeep);
}
