import * as THREE from 'three';
import { config } from '../../config.js';

// Phase 1 placeholders for every stop in stops.js: a post-and-board box at
// the welcome sign and each checkpoint, and a stilts-and-cab box stack for
// the lookout. The real props replace these in Phases 5 and 6.
export function createStopPlaceholders(stops, trail, terrain, palette) {
  const { sideOffset, ahead, lookoutDistance } = config.stops;
  const group = new THREE.Group();

  const wood = new THREE.MeshLambertMaterial({ color: palette.wood, flatShading: true });
  const post = new THREE.MeshLambertMaterial({ color: palette.post, flatShading: true });
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const addBox = (parent, material, w, h, d, y) => {
    const mesh = new THREE.Mesh(box, material);
    mesh.scale.set(w, h, d);
    mesh.position.y = y;
    parent.add(mesh);
  };

  stops.forEach((stop, i) => {
    const prop = new THREE.Group();
    prop.name = stop.id;

    if (stop.type === 'end') {
      trail.curve.getPointAt(1, point);
      trail.curve.getTangentAt(1, tangent);
      point.addScaledVector(tangent, lookoutDistance);
      addBox(prop, post, 3.2, 9, 3.2, 0);
      addBox(prop, wood, 6.5, 3.2, 6.5, 9);
    } else {
      // Stand the board a little past the stop, off to alternating sides
      const u = Math.min(stop.t + ahead / trail.length, 1);
      trail.curve.getPointAt(u, point);
      trail.curve.getTangentAt(u, tangent);
      side.crossVectors(tangent, up).normalize();
      point.addScaledVector(side, sideOffset * (i % 2 === 0 ? 1 : -1));

      const big = stop.type === 'welcome';
      addBox(prop, post, 0.18, big ? 2.6 : 1.9, 0.18, 0);
      addBox(prop, wood, big ? 2.6 : 1.5, big ? 1.4 : 1, 0.12, big ? 1.5 : 1.1);
    }

    prop.position.set(point.x, terrain.heightAt(point.x, point.z), point.z);
    // Face back down the trail toward the approaching camera
    prop.rotation.y = Math.atan2(-tangent.x, -tangent.z);
    group.add(prop);
  });

  return group;
}
