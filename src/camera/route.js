import * as THREE from 'three';
import { config } from '../config.js';
import { clamp, lerp, smoothstep } from '../utils/random.js';

// The whole journey: the trail, then the climb up the lookout. One number, u,
// runs along it: 0..1 is progress down the trail (the same units stops use),
// and 1..max is the climb, measured in trail lengths so distances stay
// comparable (a step of du always covers du * trail.length of ground).
export function createRoute(trail, ascent) {
  const climb = new THREE.CatmullRomCurve3(ascent.points, false, 'centripetal');
  climb.arcLengthDivisions = 800;
  climb.updateArcLengths();
  const climbLength = climb.getLength();
  const max = 1 + climbLength / trail.length;

  const climbAt = (u) => clamp((u - 1) / (max - 1), 0, 1);
  const climbed = (u) => Math.max(0, u - 1) * trail.length; // distance up the climb so far
  const remaining = (u) => Math.max(0, max - u) * trail.length; // ...and left to go
  // 0 on the ground, 1 on the stair
  const onStair = (u) => smoothstep(ascent.approach * 0.45, ascent.approach * 0.95, climbed(u));

  return {
    trail,
    max,
    trailLength: trail.length,
    length: trail.length + climbLength,
    climbed,
    remaining,
    pointAt: (u, out) => (u <= 1 ? trail.curve.getPointAt(Math.max(u, 0), out) : climb.getPointAt(climbAt(u), out)),
    tangentAt: (u, out) => (u <= 1 ? trail.curve.getTangentAt(Math.max(u, 0), out) : climb.getTangentAt(climbAt(u), out)),
    // How far ahead the camera looks: shorter on the stair, so it doesn't stare through the tower
    lookAheadAt: (u) => lerp(config.camera.lookAhead, config.lookout.lookAhead, onStair(u)),
    // Fraction of full speed: the stair is taken at a walk
    speedAt: (u) => lerp(1, config.lookout.climbSpeed, onStair(u)),
    // Eye height: all fours on the trail; inside the cab the bear stands up
    eyeAt: (u) => lerp(config.camera.eyeHeight, config.lookout.eyeHeight, smoothstep(config.lookout.standUp, 0.3, remaining(u))),
    // 0..1: how settled the bear is inside the cab
    inside: (u) => smoothstep(1.2, 0.2, remaining(u)),
  };
}
