import * as THREE from 'three';
import { config } from '../config.js';
import { clamp, smoothstep } from '../utils/random.js';

// Follows the trail: sits at eye height on the curve, looks a little way
// ahead with a smoothed gaze, leans into bends, bobs with the bear's
// footfalls and widens its FOV at a sprint. Stop easing arrives in Phase 5.
export function createCameraRig(trail) {
  const { fov, near, far } = config.camera;
  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, near, far);

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const tangentAhead = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const toProp = new THREE.Vector3();
  const gaze = new THREE.Vector3(); // smoothed look direction
  let roll = 0;
  let kick = 0; // current FOV kick, degrees
  let snapNext = true;

  // velocity is -1..1 (1 = full sprint); the lean grows with speed.
  // gait is the bear's run cycle: { pace, bobY, bobX }.
  // look is what a nearby stop wants: { point, weight } turns the gaze toward its prop.
  function update(progress, velocity, dt, gait, look) {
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
    if (look && look.weight > 0) {
      toProp.subVectors(look.point, position).setY(look.point.y - position.y - c.eyeHeight).normalize();
      wanted.lerp(toProp, look.weight * config.stops.lookStrength).normalize();
    }
    if (snapNext) gaze.copy(wanted);
    else gaze.lerp(wanted, 1 - Math.exp(-c.lookDamping * dt)).normalize();

    position.y += c.eyeHeight + gait.bobY;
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
    camera.translateX(gait.bobX);

    // FOV kick: the view widens into a sprint and eases back
    const wantedKick = c.fovKick * smoothstep(0.25, 1, gait.pace);
    kick = snapNext ? wantedKick : kick + (wantedKick - kick) * (1 - Math.exp(-c.fovDamping * dt));
    if (Math.abs(camera.fov - (c.fov + kick)) > 0.01) {
      camera.fov = c.fov + kick;
      camera.updateProjectionMatrix();
    }

    snapNext = false;
  }

  // Skip the smoothing for one frame (after a jump along the trail)
  function snap() {
    snapNext = true;
  }

  return { camera, update, snap };
}
