import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng } from '../../utils/random.js';
import { getFlatMaterial, getSoftMaterial } from '../textures.js';
import { buildPineGeometry } from '../trees/pine.js';
import { createBearModel } from './bearModel.js';
import { buildBoard, createBoardTexture, drawNumber } from './welcomeSign.js';
import { blob, mergedBlobs } from './squirrel.js';

// The special checkpoint: a bear has chased a squirrel up a pine, and the
// checkpoint's numbered board is nailed to that tree. Built facing +Z (the
// side the arriving bear sees), with the tree's foot at the origin.
export function createTreeStop(stop, number, palette) {
  const s = config.stops.marker;
  const t = config.stops.tree;
  const group = new THREE.Group();
  const material = getFlatMaterial();

  const pine = new THREE.Mesh(buildPineGeometry(createRng(config.seed, 'tree-stop'), palette), getSoftMaterial());
  pine.scale.setScalar(t.scale);
  group.add(pine);

  const texture = createBoardTexture(512, Math.round((512 * s.height) / s.width), palette, stop.id, (ctx, w, h) => {
    drawNumber(ctx, number, palette, w, h);
  });
  const board = buildBoard(texture, palette, s.width, s.height, 0.08);
  board.position.set(0, t.boardHeight, t.trunk + 0.05);
  board.rotation.z = -0.04;
  group.add(board);

  // The bear: reared up on its hind legs, front paws on the trunk, looking up.
  // The pivot sits at the hind hips, so the body tips up around them.
  const bear = createBearModel(palette);
  const pivot = new THREE.Group();
  const [, , hindLeft, hindRight] = bear.legs;
  bear.group.position.set(0, -bear.hip, -hindLeft.z);
  pivot.add(bear.group);
  pivot.rotation.x = t.rear;
  pivot.position.y = bear.hip;
  for (const leg of [hindLeft, hindRight]) leg.mesh.rotation.x = -t.rear; // hind legs stay planted
  bear.legs[0].mesh.rotation.x = -0.25;
  bear.legs[1].mesh.rotation.x = 0.1;
  const stand = new THREE.Group();
  stand.add(pivot);
  stand.position.set(t.bearSide, 0, 0.25);
  stand.rotation.y = Math.PI / 2 - 0.25; // facing the trunk, turned a little toward the trail
  stand.scale.setScalar(t.bearScale);
  group.add(stand);

  // Reach each forepaw to the bark: aim the leg from its shoulder at the trunk
  // and stretch or shorten it to land there
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const shoulder = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  [bear.legs[0], bear.legs[1]].forEach(({ mesh }) => {
    mesh.getWorldPosition(shoulder);
    aim.set(0, shoulder.y + 0.4, shoulder.z * 0.35);
    ray.set(shoulder, aim.clone().sub(shoulder).normalize());
    const hit = ray.intersectObject(pine)[0];
    if (!hit) return;
    const local = bear.group.worldToLocal(hit.point.clone()).sub(mesh.position);
    mesh.quaternion.setFromUnitVectors(down, local.clone().normalize());
    mesh.scale.y = local.length() / bear.hip;
  });
  bear.look(0, 0.25); // nose up toward the squirrel

  // The squirrel: clinging to the trunk well out of reach, tail up
  const rust = new THREE.Color(palette.squirrel);
  const pale = new THREE.Color(palette.cutWood);
  const dark = new THREE.Color(palette.pad);
  const squirrel = new THREE.Mesh(
    mergedBlobs([
      blob(41, 1, 0.1, 0.19, 0.1, 0, 0, 0, rust, pale), // body, head up
      blob(42, 0, 0.075, 0.08, 0.08, 0, 0.23, 0.02, rust, pale),
      blob(43, 0, 0.025, 0.04, 0.02, -0.045, 0.31, 0, rust, dark), // ears
      blob(44, 0, 0.025, 0.04, 0.02, 0.045, 0.31, 0, rust, dark),
      blob(45, 0, 0.018, 0.018, 0.018, -0.05, 0.25, 0.075, dark, dark), // eyes
      blob(46, 0, 0.018, 0.018, 0.018, 0.05, 0.25, 0.075, dark, dark),
      blob(47, 1, 0.08, 0.2, 0.09, 0, -0.02, -0.19, rust, pale), // tail, bushy, up behind its back
      blob(48, 1, 0.09, 0.12, 0.09, 0, 0.2, -0.2, rust, pale),
      blob(49, 0, 0.07, 0.08, 0.08, 0, 0.32, -0.15, pale, rust),
      blob(50, 0, 0.035, 0.03, 0.06, -0.05, -0.17, 0.07, rust, dark), // feet on the branch
      blob(51, 0, 0.035, 0.03, 0.06, 0.05, -0.17, 0.07, rust, dark),
    ]),
    squirrelCoat(material),
  );
  // A bare branch out of the trunk, toward the bear and the trail, for it to sit on
  const branch = createBranch(palette, t.branchHeight);
  group.add(branch.mesh);
  squirrel.position.copy(branch.seat).y += 0.18 * t.squirrelScale;
  squirrel.rotation.set(0.1, 1.15, 0); // side on to the trail, looking out along the branch at the bear
  squirrel.scale.setScalar(t.squirrelScale);
  group.add(squirrel);

  return group;
}

// A crooked limb with a couple of twigs. `seat` is the spot on top of it where
// the squirrel sits
function createBranch(palette, height) {
  const material = new THREE.MeshLambertMaterial({ color: palette.pineBark });
  const mesh = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (a, b, r0, r1) => {
    const axis = b.clone().sub(a);
    const piece = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, axis.length(), 7), material);
    piece.position.copy(a).addScaledVector(axis, 0.5);
    piece.quaternion.setFromUnitVectors(up, axis.normalize());
    piece.castShadow = true;
    mesh.add(piece);
  };
  const root = new THREE.Vector3(0.05, height - 0.12, 0.1);
  const bend = new THREE.Vector3(0.75, height, 0.5);
  const tip = new THREE.Vector3(1.35, height + 0.2, 0.68);
  limb(root, bend, 0.13, 0.085);
  limb(bend, tip, 0.085, 0.035);
  limb(bend, new THREE.Vector3(1.0, height - 0.12, 0.85), 0.035, 0.012);
  limb(tip, new THREE.Vector3(1.55, height + 0.48, 0.66), 0.03, 0.01);
  const seat = new THREE.Vector3(0.62, height + 0.07, 0.43);
  return { mesh, seat };
}

// The squirrel's own copy of the flat material, with a warm glow so it reads against the bark
function squirrelCoat(material) {
  const coat = material.clone();
  coat.emissive = new THREE.Color('#4a1c05');
  return coat;
}
