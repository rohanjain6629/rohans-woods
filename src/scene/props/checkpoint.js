import * as THREE from 'three';
import { config } from '../../config.js';
import { hash2, lerp } from '../../utils/random.js';
import { displace, hashPoint, paint, prepare } from '../../utils/geometry.js';
import { getFlatMaterial } from '../textures.js';
import { buildBoard, buildPost, createBoardTexture, createWelcomeSign, drawNumber } from './welcomeSign.js';
import { createLookout, lookoutSpot } from './lookout.js';
import { createTreeStop } from './treeStop.js';

// A small stack of stones at the foot of a marker
function buildCairn(palette, seed) {
  const rock = new THREE.Color(palette.rock);
  const dark = new THREE.Color(palette.rockDark);
  const group = new THREE.Group();
  const stones = [
    [0.3, 0.14, 0, 0.1, 0],
    [0.22, 0.11, 0.03, 0.3, 0.02],
    [0.14, 0.09, -0.02, 0.46, 0],
  ];
  stones.forEach(([size, height, x, y, z], i) => {
    const g = prepare(new THREE.IcosahedronGeometry(1, 0));
    displace(g, (v) => v.multiplyScalar(lerp(0.8, 1.15, hashPoint(v, seed + i))));
    paint(g, (v, c, f) => c.copy(dark).lerp(rock, hash2(Math.floor(f / 3), i, seed)));
    g.scale(size, height, size * 0.9).translate(x, y, z);
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, getFlatMaterial()));
  });
  return group;
}

// The trail-marker used at each checkpoint: one post, a numbered board, and
// a cairn at its foot. `number` is the checkpoint's place along the trail.
export function createCheckpoint(stop, number, palette) {
  const s = config.stops.marker;
  const group = new THREE.Group();

  const texture = createBoardTexture(512, Math.round((512 * s.height) / s.width), palette, stop.id, (ctx, w, h) => {
    drawNumber(ctx, number, palette, w, h);
  });
  const board = buildBoard(texture, palette, s.width, s.height, 0.08);
  board.position.set(0, s.postHeight - s.height / 2 - 0.12, 0.13);
  board.rotation.z = 0.03;

  const cairn = buildCairn(palette, 60 + number);
  cairn.position.set(0.55, 0, 0.2);

  group.add(buildPost(palette, s.postHeight, 0.09, 50 + number), board, cairn);
  return group;
}

// A soft dark decal that grounds a prop (there are no real-time shadows)
function groundShadow(radius, palette) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: palette.shadow,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  mesh.position.y = 0.12;
  mesh.renderOrder = 1;
  return mesh;
}

// Where each stop's prop stands: { x, z, facing }. Worked out before the
// forest is planted so trees can be kept off the props and out of the line of
// sight from the stop to its prop (see keepClear).
export function layoutStops(stops, trail, meadow) {
  const { sideOffset, ahead } = config.stops;
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const spots = stops.map((stop, i) => {
    if (stop.type === 'end') return { ...lookoutSpot(meadow), tower: true };
    // A little past the stop, off to alternating sides
    // (the trailhead board stands closer, so its notice can be read)
    const near = stop.type === 'welcome' ? config.stops.welcome.ahead : ahead;
    const u = Math.min(stop.t + near / trail.length, 1);
    trail.curve.getPointAt(u, point);
    trail.curve.getTangentAt(u, tangent);
    side.crossVectors(tangent, up).normalize();
    point.addScaledVector(side, sideOffset * (i % 2 === 0 ? 1 : -1));

    // Face back down the trail, turned a little toward where the bear stands
    const viewer = trail.curve.getPointAt(stop.t);
    side.set(-tangent.x, 0, -tangent.z).normalize();
    side.lerp(tangent.set(viewer.x - point.x, 0, viewer.z - point.z).normalize(), 0.45);
    const farViewer = stop.type === 'checkpoint' ? trail.curve.getPointAt(Math.max(0, stop.t - config.stops.seenFrom / trail.length)) : null;
    return { x: point.x, z: point.z, facing: Math.atan2(side.x, side.z), viewer, farViewer };
  });

  // Circles nothing tall may be planted in: each prop, and stepping stones
  // along the view from its stop
  const keepClear = [];
  for (const spot of spots) {
    if (spot.tower) keepClear.push({ x: spot.x, z: spot.z, r: config.lookout.clearRadius });
    if (!spot.viewer) continue;
    keepClear.push({ x: spot.x, z: spot.z, r: 3 });
    for (const f of [0.25, 0.5, 0.75]) {
      keepClear.push({ x: spot.viewer.x + (spot.x - spot.viewer.x) * f, z: spot.viewer.z + (spot.z - spot.viewer.z) * f, r: 1.8 });
    }
    // ...and from further back, so the sign shows well before the stop
    if (spot.farViewer) {
      for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        keepClear.push({ x: spot.farViewer.x + (spot.x - spot.farViewer.x) * f, z: spot.farViewer.z + (spot.z - spot.farViewer.z) * f, r: 2.4 });
      }
    }
  }
  // Where the stone stacks go, kept clear so they aren't buried in ferns
  const stacks = [];
  stops.forEach((stop, i) => {
    if (stop.type !== 'checkpoint') return;
    const u = Math.max(0, stop.t - config.stops.stackBefore / trail.length);
    trail.curve.getPointAt(u, point);
    trail.curve.getTangentAt(u, tangent);
    const length = Math.hypot(tangent.x, tangent.z);
    const offset = config.stops.stackOffset * (i % 2 === 0 ? 1 : -1); // the same side as the sign
    const stack = { x: point.x - (tangent.z / length) * offset, z: point.z + (tangent.x / length) * offset };
    stacks.push(stack);
    keepClear.push({ ...stack, r: 2.6 });
  });
  return { spots, keepClear, stacks };
}

// Builds the prop for every stop in stops.js and stands it at its spot.
// Returns the group plus, per stop, the point the camera should glance at,
// and the lookout's posters ({ mesh, link }).
export function createStops(stops, world, layout) {
  const { terrain, palette } = world;
  let posters = [];
  const group = new THREE.Group();
  const targets = [];
  let number = 0;

  stops.forEach((stop, i) => {
    const spot = layout.spots[i];
    let prop;
    let lookHeight;

    if (stop.type === 'end') {
      prop = createLookout(stop, palette, world.ascent);
      prop.add(groundShadow(config.lookout.shadow, palette));
      posters = prop.userData.posters;
    } else if (stop.type === 'welcome') {
      prop = createWelcomeSign(stop, palette);
      prop.add(groundShadow(1.7, palette));
      lookHeight = config.stops.welcome.postHeight * 0.6;
    } else {
      number++;
      if (stop.prop === 'tree') {
        prop = createTreeStop(stop, number, palette);
        prop.add(groundShadow(2.4, palette));
        lookHeight = config.stops.tree.lookHeight;
      } else {
        prop = createCheckpoint(stop, number, palette);
        prop.add(groundShadow(0.9, palette));
        lookHeight = config.stops.marker.postHeight * 0.7;
      }
    }

    prop.name = stop.id;
    prop.position.set(spot.x, terrain.heightAt(spot.x, spot.z) - 0.1, spot.z);
    prop.rotation.y = spot.facing;
    group.add(prop);
    // The lookout's target is the poster wall inside the cab
    targets.push(stop.type === 'end' ? world.ascent.gaze : new THREE.Vector3(spot.x, prop.position.y + lookHeight, spot.z));
  });

  // A taller stack of stones beside the trail a little before each checkpoint:
  // "something's coming up", with no words
  layout.stacks.forEach(({ x, z }, i) => {
    const stack = buildCairn(palette, 91 + i);
    stack.scale.setScalar(config.stops.stackSize);
    stack.children.forEach((stone, k) => (stone.position.y = -0.05 * k)); // settle them onto each other
    stack.position.set(x, terrain.heightAt(x, z), z);
    stack.rotation.y = (i + 1) * 1.7;
    group.add(stack);
  });

  // Where the desk's touchable things are, out in the world (positions in the cab's own space)
  const L = config.lookout;
  const deskZ = -L.cabHalf + 0.48;
  const top = L.floorHeight + 0.9;
  const tower = group.children.find((c) => c.userData.posters);
  tower.updateMatrixWorld(true);
  const things = [
    ['radio', 'Radio', 0.92, top + 0.13, deskZ - 0.1, 0.52],
    ['binoculars', 'Binoculars', -1.03, top + 0.02, deskZ + 0.09, 0.3],
    ['map', 'Trail map', -0.36, top - 0.03, deskZ + 0.06, 0.66],
  ].map(([name, label, x, y, z, size]) => ({ name, label, size, position: tower.localToWorld(new THREE.Vector3(x, y, z)) }));

  return { group, targets, posters, things };
}
