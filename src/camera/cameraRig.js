import * as THREE from 'three';
import { config } from '../config.js';
import { clamp } from '../utils/random.js';

// Follows the trail: sits at eye height on the curve, looks a little way
// ahead with a smoothed gaze, and leans into bends. Head bob, FOV kick and
// stop easing arrive in later phases.
export function createCameraRig(trail) {
  const { fov, near, far } = config.camera;
  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, near, far);

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const tangentAhead = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const gaze = new THREE.Vector3(); // smoothed look direction
  let roll = 0;
  let snapNext = true;

  // velocity is -1..1 (1 = full sprint); the lean grows with speed
  function update(progress, velocity, dt) {
    const c = config.camera;
    const ahead = progress + c.lookAhead / trail.length;

    trail.curve.getPointAt(progress, position);
    trail.curve.getPointAt(Math.min(ahead, 1), target);
    if (ahead > 1) {
      // Past the end of the trail: keep looking straight on
      trail.curve.getTangentAt(1, tangent);
      target.addScaledVector(tangent, (ahead - 1) * trail.length);
    }

    // Smooth the direction, not the target point, so a fast run can never
    // leave the target behind the camera
    wanted.subVectors(target, position).normalize();
    if (snapNext) gaze.copy(wanted);
    else gaze.lerp(wanted, 1 - Math.exp(-c.lookDamping * dt)).normalize();

    position.y += c.eyeHeight;
    camera.position.copy(position);
    camera.lookAt(target.copy(position).add(gaze));

    // Lean into the bend: positive turn = bending left = roll left
    trail.curve.getTangentAt(progress, tangent);
    trail.curve.getTangentAt(Math.min(progress + c.rollAhead / trail.length, 1), tangentAhead);
    const turn = tangent.z * tangentAhead.x - tangent.x * tangentAhead.z;
    const pace = 0.35 + 0.65 * Math.min(1, Math.abs(velocity) * 3);
    const wantedRoll = THREE.MathUtils.degToRad(clamp(turn * c.rollGain * pace, -c.rollMax, c.rollMax));
    roll = snapNext ? wantedRoll : roll + (wantedRoll - roll) * (1 - Math.exp(-c.rollDamping * dt));
    camera.rotateZ(roll);

    snapNext = false;
  }

  // Skip the smoothing for one frame (after a jump along the trail)
  function snap() {
    snapNext = true;
  }

  // Call after changing camera values in config (debug panel)
  function applyConfig() {
    camera.fov = config.camera.fov;
    camera.updateProjectionMatrix();
  }

  return { camera, update, snap, applyConfig };
}
