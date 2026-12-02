import * as THREE from 'three';
import { config } from '../config.js';
import { lerp, smoothstep } from '../utils/random.js';

const TAU = Math.PI * 2;
const rad = THREE.MathUtils.degToRad;
const REST_GRIP = { x: 0.4, y: -0.3 };

// One leg's place in its stride. Most of the stride is stance: the paw is
// planted and drags back along the ground at a steady speed, pressing in
// hardest mid-way, pulling the bear forward. Then a short, low swing whips it
// forward to plant again.
//   reach: 1 = planted far forward, -1 = dragged back under the body
//   lift:  0..1 off the ground (swing only).  press: 0..1 pushing into the ground (stance only)
function leg(phi, stance) {
  const p = (((phi % TAU) + TAU) % TAU) / TAU;
  if (p < stance) {
    const u = p / stance;
    // Steady drag, eased only at the very ends so the plant and release don't jolt
    const drag = lerp(1 - 2 * u, Math.cos(Math.PI * u), 0.25);
    return { reach: drag, lift: 0, press: Math.sin(Math.PI * u) };
  }
  const u = (p - stance) / (1 - stance);
  // Quick and low through the air, reaching out ahead before it plants
  return { reach: -Math.cos(Math.PI * u), lift: Math.sin(Math.PI * u) ** 2, press: 0 };
}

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
    pace: 0, // 0 = standing, 1 = full sprint (spring-smoothed)
    paceRate: 0, // how fast pace is changing (the spring's velocity)
    activity: 0, // 0 = paws resting below the frame, 1 = running pose
    bobY: 0,
    bobX: 0,
    forcedPace: null, // set to a number to hold a pace (screenshots, debug)
    forcedPhase: null, // ...and to freeze the stride at one point
    lag: 0, // how far the paws trail the head's turning (sideways, camera space)
    lagRate: 0,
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
  // turn:  how fast the view is turning (radians per second, + = left)
  function update(dt, speed, time, hold = 0, grip = REST_GRIP, turn = 0) {
    const b = config.bear;
    // A dropped frame shouldn't throw the stride forward in one jump
    dt = Math.min(dt, 1 / 20);

    // Pace follows the run speed through a critically damped spring: it eases
    // in and out of every change, so the stride never kicks on the first frame
    // of a scroll or stops dead when it ends
    const wantedPace = state.forcedPace ?? Math.min(1, speed);
    const w = b.paceSpring;
    state.paceRate += (w * w * (wantedPace - state.pace) - 2 * w * state.paceRate) * dt;
    state.pace = Math.min(1, Math.max(0, state.pace + state.paceRate * dt));
    state.activity = smoothstep(0, b.activityPace, state.pace);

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

    // The paws' lag behind the head: a spring the camera's turning pushes on,
    // so turns leave the paws trailing a beat and settling, like real weight
    const k = b.lagStiffness;
    state.lagRate += (-k * state.lag - 2 * b.lagDamping * Math.sqrt(k) * state.lagRate - turn * b.lagPush) * dt;
    state.lag += state.lagRate * dt;

    for (const { side, shoulder, wrist } of paws) {
      // A gallop: the front paws land close together, not half a stride apart
      const phi = state.phase + (side > 0 ? b.gallopOffset : 0);
      const { reach, lift, press } = leg(phi, b.stance);
      // The wrist trails the arm, so it curls at lift-off and reaches out to land
      const trailing = leg(phi - b.wristLag, b.stance).lift;

      // At rest the paws sit just below the frame, rising and falling with the breath
      const breath = Math.sin(time * 1.3 + side * 0.6) * b.breathe * (1 - state.activity * 0.6);
      // The stride runs fore and aft along the ground, not up and down: the forearm
      // tips forward as it reaches out ahead and drops back as it's dragged under
      const basePitch = lerp(b.restPitch, b.runPitch, state.activity);
      const runPitch = rad(basePitch + b.swing * swing * (0.4 * reach + 0.5 * lift - 0.3 * press));
      const pitch = lerp(runPitch, holdPitch, held);

      shoulder.position.set(
        // ...and paddles in a little at the top of its reach, the way bears swing their paws
        side * lerp(b.shoulder[0] - b.paddle * swing * lift, grip.x, held) + state.lag * (1 - held),
        lerp(b.shoulder[1] + (b.lift * lift - b.press * press) * swing, holdY, held) + breath,
        // Reaches well out ahead, but drags back only part way, so the push stays in view
        lerp(b.shoulder[2] - b.reach * swing * (reach > 0 ? reach : reach * b.dragBack), holdZ, held),
      );
      shoulder.rotation.set(
        pitch,
        side * rad(b.toeIn) * (1 - held),
        side * lerp(rad(b.roll) * swing * (lift - 0.3), -b.holdRoll, held) + state.lag * b.lagRoll * (1 - held), // holding: pads turned in toward the card
      );
      // Counter the forearm so the paw stays near level, plus the trailing curl;
      // when holding, the paw tips up instead
      // On the ground the paw flattens and grips (pads pressed down and back)
      wrist.rotation.x = lerp(-rad(basePitch) * 0.85 + b.flick * swing * (trailing - lift) - b.grip * swing * press, b.holdWrist, held);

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

    // One heave per stride: the head dips just after the second front paw
    // lands. A cosine, so the dip has no sharp corner at the bottom
    state.bobY = -(1 - Math.cos(state.phase - b.gallopOffset)) * 0.5 * b.bob * swing;
    state.bobX = Math.sin(state.phase) * b.sway * swing;
  }

  return state;
}
