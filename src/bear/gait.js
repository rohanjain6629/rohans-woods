import * as THREE from 'three';
import { config } from '../config.js';
import { lerp, smoothstep } from '../utils/random.js';

const TAU = Math.PI * 2;
const rad = THREE.MathUtils.degToRad;

// Forward-kinematics run cycle. Each paw has two joints with set angles (no
// IK): the shoulder swings the forearm up and forward, the wrist keeps the
// paw level and flicks it. The paws run half a cycle apart, and scroll speed
// drives both how fast the cycle turns and how big the swings are.
//
// Also the source of the head bob: the camera rig reads bobY / bobX, so the
// bob is locked to the footfalls.
export function createGait(paws) {
  const state = {
    phase: 0, // radians, one full turn = one stride of both paws
    pace: 0, // 0 = standing, 1 = full sprint (smoothed)
    activity: 0, // 0 = paws resting below the frame, 1 = running pose
    bobY: 0,
    bobX: 0,
    forcedPace: null, // set to a number to hold a pace (screenshots, debug)
    forcedPhase: null, // ...and to freeze the stride at one point
    update,
  };

  // velocity is the scroll controller's -1..1
  function update(dt, velocity, time) {
    const b = config.bear;

    const wantedPace = state.forcedPace ?? Math.min(1, Math.abs(velocity) * b.paceGain);
    state.pace += (wantedPace - state.pace) * (1 - Math.exp(-b.paceDamping * dt));
    const wantedActivity = smoothstep(0.01, 0.12, state.pace);
    state.activity += (wantedActivity - state.activity) * (1 - Math.exp(-b.paceDamping * dt));

    // Speed sets both the stride frequency and the size of the swing
    state.phase = (state.phase + TAU * lerp(b.strideMin, b.strideMax, state.pace) * dt * state.activity) % (TAU * 2);
    if (state.forcedPhase !== null) state.phase = state.forcedPhase;
    const swing = lerp(0.55, 1, state.pace) * state.activity;

    for (const { side, shoulder, wrist } of paws) {
      const phi = state.phase + (side > 0 ? Math.PI : 0); // left and right, half a cycle apart
      const reach = Math.sin(phi); // 1 = fully reached forward, -1 = pulled back under the body
      const carry = Math.cos(phi); // > 0 while the paw is in the air travelling forward

      // At rest the paws sit just below the frame, rising and falling with the breath
      const breath = Math.sin(time * 1.3 + side * 0.6) * b.breathe * (1 - state.activity * 0.6);
      const pitch = rad(lerp(b.restPitch, b.runPitch, state.activity) + b.swing * swing * reach);

      shoulder.position.set(
        side * b.shoulder[0],
        b.shoulder[1] + b.lift * swing * Math.max(0, carry) + breath,
        b.shoulder[2] - b.reach * swing * reach,
      );
      shoulder.rotation.set(pitch, side * rad(b.toeIn), side * 0.08 * swing * carry);
      // Counter the forearm so the paw stays near level, then flick it through the stride
      wrist.rotation.x = -pitch * 0.85 + b.flick * swing * carry;
    }

    // Two footfalls per stride: the head dips as each paw lands
    state.bobY = -Math.abs(Math.sin(state.phase)) * b.bob * swing;
    state.bobX = Math.sin(state.phase) * b.sway * swing;
  }

  return state;
}
