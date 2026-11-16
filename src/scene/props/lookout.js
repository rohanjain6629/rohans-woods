import * as THREE from 'three';

// The fire lookout tower. Until Phase 6 this is a gray-box stand-in: a block
// of stilts with a cab on top, standing on the meadow hill.
export function createLookoutPlaceholder(palette) {
  const group = new THREE.Group();
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const wood = new THREE.MeshLambertMaterial({ color: palette.wood, flatShading: true });
  const post = new THREE.MeshLambertMaterial({ color: palette.post, flatShading: true });

  const stilts = new THREE.Mesh(box, post);
  stilts.scale.set(3.2, 9, 3.2);
  const cab = new THREE.Mesh(box, wood);
  cab.scale.set(6.5, 3.2, 6.5);
  cab.position.y = 9;

  group.add(stilts, cab);
  return group;
}
