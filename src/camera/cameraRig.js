import * as THREE from 'three';
import { config } from '../config.js';

// Follows the trail: sits at eye height on the curve and looks a little way
// ahead. Head bob, roll, FOV kick and stop easing arrive in later phases.
export function createCameraRig(trail) {
  const { fov, near, far } = config.camera;
  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, near, far);

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  function update(progress) {
    const { eyeHeight, lookAhead } = config.camera;
    const ahead = progress + lookAhead / trail.length;

    trail.curve.getPointAt(progress, position);
    trail.curve.getPointAt(Math.min(ahead, 1), target);
    if (ahead > 1) {
      // Past the end of the trail: keep looking straight on
      trail.curve.getTangentAt(1, tangent);
      target.addScaledVector(tangent, (ahead - 1) * trail.length);
    }

    position.y += eyeHeight;
    target.y += eyeHeight;
    camera.position.copy(position);
    camera.lookAt(target);
  }

  // Call after changing camera values in config (debug panel)
  function applyConfig() {
    camera.fov = config.camera.fov;
    camera.updateProjectionMatrix();
  }

  return { camera, update, applyConfig };
}
