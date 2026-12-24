import { config } from '../config.js';
import { smoothstep } from '../utils/random.js';

// What the nearest stop wants from the camera. (The run's slowing into each
// stop is done by braking in scroll/movement.js.)
//
// "Trail progress" here is the route's u: 0..1 down the trail, then on to
// route.max up the lookout (see route.js).
export function createStopEasing(stops, route) {
  const length = route.trailLength;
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

    const d = (u - stops[nearest].t) * length; // distance past the stop
    state.index = nearest;
    state.distance = d;
    // Turn toward the prop on the way in; let go before running past it
    state.look = smoothstep(-slowZone, 0, d) * (1 - smoothstep(0, lookRelease, d));
    return state;
  }

  return { at };
}
