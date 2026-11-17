import * as THREE from 'three';
import { config } from '../config.js';
import { clamp, smoothstep } from '../utils/random.js';

// Follows the route (the trail, then the climb into the lookout): sits at eye
// height on it, looks a little way ahead with a smoothed gaze, leans into
// bends, bobs with the bear's footfalls and widens its FOV at a sprint.
export function createCameraRig(route) {
  const { fov, near, far } = config.camera;
  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, near, far);

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const tangentAhead = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const toProp = new THREE.Vector3();
  const gaze = new THREE.Vector3(); // smoothed look direction
  const view = new THREE.Vector3(); // ...plus any looking around
  let roll = 0;
  let kick = 0; // current FOV kick, degrees
  let snapNext = true;

  // velocity is -1..1 (1 = full sprint); the lean grows with speed.
  // gait is the bear's run cycle: { pace, bobY, bobX }.
  // look is what a nearby stop wants: { point, weight } turns the gaze toward its prop.
  // around is the visitor looking about inside the cab: { yaw, pitch } in radians.
  function update(progress, velocity, dt, gait, look, around) {
    const c = config.camera;
    const length = route.trailLength;
    const ahead = progress + route.lookAheadAt(progress) / length;
    const eye = route.eyeAt(progress);

    route.pointAt(progress, position);
    route.pointAt(Math.min(ahead, route.max), target);
    if (ahead > route.max) {
      // Past the end of the route: keep looking straight on
      route.tangentAt(route.max, tangent);
      target.addScaledVector(tangent, (ahead - route.max) * length);
    }

    // Smooth the direction, not the target point, so a fast run can never
    // leave the target behind the camera
    wanted.subVectors(target, position).normalize();
    if (look && look.weight > 0) {
      toProp.subVectors(look.point, position);
      toProp.y -= eye;
      wanted.lerp(toProp.normalize(), look.weight).normalize();
    }
    if (snapNext) gaze.copy(wanted);
    else gaze.lerp(wanted, 1 - Math.exp(-c.lookDamping * dt)).normalize();

    view.copy(gaze);
    if (around && (around.yaw || around.pitch)) {
      const yaw = Math.atan2(gaze.x, gaze.z) + around.yaw;
      const pitch = clamp(Math.asin(clamp(gaze.y, -1, 1)) + around.pitch, -1.3, 1.3);
      view.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    }

    position.y += eye + gait.bobY;
    camera.position.copy(position);
    camera.lookAt(target.copy(position).add(view));

    // Lean into the bend: positive turn = bending left = roll left. The climb is taken upright.
    route.tangentAt(Math.min(progress, 1), tangent);
    route.tangentAt(Math.min(progress + c.rollAhead / length, 1), tangentAhead);
    const turn = progress >= 1 ? 0 : tangent.z * tangentAhead.x - tangent.x * tangentAhead.z;
    const pace = 0.35 + 0.65 * Math.min(1, Math.abs(velocity) * 3);
    const wantedRoll = THREE.MathUtils.degToRad(clamp(turn * c.rollGain * pace, -c.rollMax, c.rollMax));
    roll = snapNext ? wantedRoll : roll + (wantedRoll - roll) * (1 - Math.exp(-c.rollDamping * dt));
    camera.rotateZ(roll);
    camera.translateX(gait.bobX);

    // FOV kick: the view widens into a sprint and eases back
    const wantedKick = c.fovKick * smoothstep(0.25, 1, gait.pace);
    kick = snapNext ? wantedKick : kick + (wantedKick - kick) * (1 - Math.exp(-c.fovDamping * dt));
    // On a tall, narrow screen the view widens so the trail isn't seen through a slot
    const widened = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(c.minHorizontalFov) / 2) / camera.aspect));
    const fov = clamp(widened, c.fov, c.maxFov) + kick;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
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
