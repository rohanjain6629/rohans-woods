import * as THREE from 'three';
import { config } from '../config.js';
import { lerp, smoothstep } from '../utils/random.js';

const TAU = Math.PI * 2;
const rad = THREE.MathUtils.degToRad;
const REST_GRIP = { x: 0.4, y: -0.3 };

// Forward-kinematics run cycle. Each paw has two joints with set angles (no
// IK): the shoulder swings the forearm up and forward, the wrist keeps the
// paw level and flicks it. The paws run half a cycle apart, and scroll speed
// drives both how fast the cycle turns and how big the swings are.
//
// At a stop the paws leave the run cycle for the hold pose: raised either
// side of the stop card, as if holding it up.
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
    // A goodbye wave with the right paw
    wave() {
      waving = config.bear.waveTime;
    },
  };
  let waving = 0; // seconds of wave left

  // speed: 0..1 run speed (how fast the camera is actually moving; 1 = full sprint)
  // hold:  0..1 how far into the card-holding pose the paws are
  // grip:  where each paw holds the card, in camera space at config.bear.holdDepth:
  //        { x: sideways from the middle, y: height }
  function update(dt, speed, time, hold = 0, grip = REST_GRIP) {
    const b = config.bear;

    const wantedPace = state.forcedPace ?? Math.min(1, speed);
    state.pace += (wantedPace - state.pace) * (1 - Math.exp(-b.paceDamping * dt));
    const wantedActivity = smoothstep(0.01, 0.12, state.pace);
    state.activity += (wantedActivity - state.activity) * (1 - Math.exp(-b.paceDamping * dt));

    // Speed sets both the stride frequency and the size of the swing
    state.phase = (state.phase + TAU * lerp(b.strideMin, b.strideMax, state.pace) * dt * state.activity) % (TAU * 2);
    if (state.forcedPhase !== null) state.phase = state.forcedPhase;
    const swing = lerp(0.55, 1, state.pace) * state.activity * (1 - hold);
    const held = smoothstep(0, 1, hold);
    // Shoulder placed so the wrist lands exactly on the grip point
    const holdPitch = rad(b.holdPitch);
    const holdY = grip.y - b.armLength * Math.sin(holdPitch);
    const holdZ = -b.holdDepth + b.armLength * Math.cos(holdPitch);

    waving = Math.max(0, waving - dt);
    // Eases in and out over the wave's length
    const wave = waving > 0 ? Math.sin(Math.PI * (1 - waving / b.waveTime)) ** 0.5 : 0;

    for (const { side, shoulder, wrist } of paws) {
      const phi = state.phase + (side > 0 ? Math.PI : 0); // left and right, half a cycle apart
      const reach = Math.sin(phi); // 1 = fully reached forward, -1 = pulled back under the body
      const carry = Math.cos(phi); // > 0 while the paw is in the air travelling forward

      // At rest the paws sit just below the frame, rising and falling with the breath
      const breath = Math.sin(time * 1.3 + side * 0.6) * b.breathe * (1 - state.activity * 0.6);
      const runPitch = rad(lerp(b.restPitch, b.runPitch, state.activity) + b.swing * swing * reach);
      const pitch = lerp(runPitch, holdPitch, held);

      shoulder.position.set(
        side * lerp(b.shoulder[0], grip.x, held),
        lerp(b.shoulder[1] + b.lift * swing * Math.max(0, carry), holdY, held) + breath,
        lerp(b.shoulder[2] - b.reach * swing * reach, holdZ, held),
      );
      shoulder.rotation.set(
        pitch,
        side * rad(b.toeIn) * (1 - held),
        side * lerp(0.08 * swing * carry, -b.holdRoll, held), // holding: pads turned in toward the card
      );
      // Counter the forearm so the paw stays near level, then flick it through
      // the stride; when holding, the paw tips up instead
      wrist.rotation.x = lerp(-runPitch * 0.85 + b.flick * swing * carry, b.holdWrist, held);

      // The wave: the right paw comes up beside the view and waggles
      if (side > 0 && wave > 0) {
        shoulder.position.set(
          lerp(shoulder.position.x, 0.44, wave),
          lerp(shoulder.position.y, -0.62, wave),
          lerp(shoulder.position.z, -0.42, wave),
        );
        shoulder.rotation.x = lerp(shoulder.rotation.x, rad(64), wave);
        shoulder.rotation.y = lerp(shoulder.rotation.y, 0, wave);
        shoulder.rotation.z = lerp(shoulder.rotation.z, -0.15 + Math.sin(time * 11) * 0.38, wave);
        wrist.rotation.x = lerp(wrist.rotation.x, 0.75, wave);
      }
    }

    // Two footfalls per stride: the head dips as each paw lands. A cosine,
    // so the dip has no sharp corner at the bottom
    state.bobY = -(1 - Math.cos(state.phase * 2)) * 0.5 * b.bob * swing;
    state.bobX = Math.sin(state.phase) * b.sway * swing;
  }

  return state;
}
