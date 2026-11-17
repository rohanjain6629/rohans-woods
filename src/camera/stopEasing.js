import { config } from '../config.js';
import { clamp, lerp, smoothstep } from '../utils/random.js';

const SAMPLES = 2048;

// Stops slow the run down. Scroll progress and trail progress are two
// different things: near each stop the same amount of scrolling covers less
// ground, so the camera eases to a slow pace, lingers, and speeds back up.
//
// This builds the mapping between the two, and reports what the nearest stop
// wants: how much to turn toward its prop and how far up to hold its card.
//
// "Trail progress" here is the route's u: 0..1 down the trail, then on to
// route.max up the lookout (see route.js). The climb is slow all the way.
export function createStopEasing(stops, route) {
  const trail = { length: route.trailLength };
  const max = route.max;
  const zone = () => config.stops.slowZone / trail.length;

  // Fraction of full speed at trail progress u
  function speedAt(u) {
    let slow = 0;
    for (const stop of stops) slow = Math.max(slow, 1 - smoothstep(0, zone(), Math.abs(u - stop.t)));
    return Math.min(lerp(1, config.stops.slowSpeed, slow), route.speedAt(u));
  }

  // scrollAt[i] = scroll progress needed to reach trail progress max * i / SAMPLES
  const scrollAt = new Float32Array(SAMPLES + 1);
  for (let i = 1; i <= SAMPLES; i++) scrollAt[i] = scrollAt[i - 1] + 1 / speedAt((max * (i - 0.5)) / SAMPLES);
  for (let i = 1; i <= SAMPLES; i++) scrollAt[i] /= scrollAt[SAMPLES];

  function toScroll(u) {
    const f = (clamp(u, 0, max) / max) * SAMPLES;
    const i = Math.min(Math.floor(f), SAMPLES - 1);
    return lerp(scrollAt[i], scrollAt[i + 1], f - i);
  }

  function toTrail(scroll) {
    const s = clamp(scroll, 0, 1);
    let lo = 0;
    let hi = SAMPLES;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (scrollAt[mid] <= s) lo = mid;
      else hi = mid;
    }
    const span = scrollAt[lo + 1] - scrollAt[lo];
    return ((lo + (span > 0 ? (s - scrollAt[lo]) / span : 0)) / SAMPLES) * max;
  }

  const state = { index: 0, distance: 0, look: 0 };

  // The stop in charge at trail progress u:
  //   index:    which stop is nearest
  //   distance: how far past it the camera is, in world units (negative = not there yet)
  //   look:  0..1, how much the camera should turn toward its prop
  function at(u) {
    const { lookRelease, slowZone } = config.stops;
    let nearest = 0;
    stops.forEach((stop, i) => {
      if (Math.abs(u - stop.t) < Math.abs(u - stops[nearest].t)) nearest = i;
    });

    const d = (u - stops[nearest].t) * trail.length; // distance past the stop
    state.index = nearest;
    state.distance = d;
    // Turn toward the prop on the way in; let go before running past it
    state.look = smoothstep(-slowZone, 0, d) * (1 - smoothstep(0, lookRelease, d));
    return state;
  }

  return { speedAt, toScroll, toTrail, at };
}
