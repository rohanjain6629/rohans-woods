import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng } from '../../utils/random.js';
import { getFlatMaterial, getSoftMaterial } from '../textures.js';
import { buildPineGeometry } from '../trees/pine.js';
import { createBearModel } from './bearModel.js';
import { buildBoard, createBoardTexture, drawSignText } from './welcomeSign.js';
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
    drawSignText(ctx, String(number), palette, { x: w * 0.2, y: h * 0.14, width: w * 0.6, height: h * 0.72 }, 1);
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
      blob(47, 1, 0.08, 0.2, 0.09, 0, -0.12, 0.17, rust, pale), // tail, bushy and curled out
      blob(48, 0, 0.07, 0.1, 0.08, 0, 0.06, 0.25, pale, rust),
    ]),
    material,
  );
  squirrel.position.set(0.1, t.squirrelHeight, t.trunk * 0.8);
  squirrel.rotation.set(-0.15, 0, 0.12);
  squirrel.scale.setScalar(t.squirrelScale);
  group.add(squirrel);

  return group;
}
