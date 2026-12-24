import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep } from '../utils/random.js';
import { getFlatMaterial } from './textures.js';
import { createBearModel } from './props/bearModel.js';

const TAU = Math.PI * 2;

// The salmon run, after Rohan's references: low-poly sockeye (red body, olive
// head, pale belly) fighting up the river with their backs out of the water,
// leaping each step of the waterfall (some fall short), and a bear standing in
// the falls lunging at them, now and then coming up with one.

// One sockeye, 1 unit long along -Z (head forward), built from a faceted lathe
function buildSalmonGeometry() {
  const red = new THREE.Color('#C2412C');
  const redDark = new THREE.Color('#8E2E21');
  const olive = new THREE.Color('#7C8A3A');
  const belly = new THREE.Color('#E9DCC4');
  const fin = new THREE.Color('#6F7A35');

  // Body: a lathe profile (radius along the length), squashed sideways
  const profile = [
    [0, -0.5], [0.05, -0.47], [0.09, -0.38], [0.115, -0.22], [0.12, -0.05], [0.105, 0.12], [0.075, 0.27], [0.035, 0.38], [0.02, 0.42],
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const body = new THREE.LatheGeometry(profile, 7).toNonIndexed();
  // The lathe runs along Y: lay it along Z, head toward -Z, flattened side to side
  body.rotateX(Math.PI / 2);
  body.scale(0.62, 1, 1);
  const parts = [body];

  // Tail: a forked fin at the back
  const tail = new THREE.BufferGeometry();
  tail.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.4, 0, 0.16, 0.58, 0, 0.02, 0.5,
    0, 0, 0.4, 0, -0.02, 0.5, 0, -0.15, 0.57,
  ], 3));
  // Dorsal and belly fins
  const fins = new THREE.BufferGeometry();
  fins.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.11, -0.12, 0, 0.21, 0.02, 0, 0.1, 0.08,
    0, -0.1, 0.02, 0, -0.16, 0.1, 0, -0.08, 0.14,
    0.06, -0.06, -0.26, 0.16, -0.11, -0.16, 0.05, -0.07, -0.18,
    -0.06, -0.06, -0.26, -0.16, -0.11, -0.16, -0.05, -0.07, -0.18,
  ], 3));
  parts.push(tail, fins);

  const merged = new THREE.BufferGeometry();
  const positions = [];
  const colors = [];
  const c = new THREE.Color();
  parts.forEach((g, pi) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      positions.push(x, y, z);
      if (pi > 0) c.copy(fin);
      else if (z < -0.3) c.copy(olive); // the green head of a spawning sockeye
      else if (y < -0.04) c.copy(belly).lerp(red, smoothstep(-0.12, -0.04, y) * 0.4);
      else c.copy(red).lerp(redDark, smoothstep(0.02, 0.12, y) * 0.6);
      colors.push(c.r, c.g, c.b);
    }
  });
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.computeVertexNormals();
  return merged;
}

export function createSalmonRun(world) {
  const { meadow, palette } = world;
  const lake = meadow.lake;
  const river = lake.river;
  const falls = lake.falls;
  const s = config.salmon;
  const f = config.waterfall;
  const rng = createRng(config.seed, 'salmon');
  const group = new THREE.Group();

  const total = s.swimmers + f.steps + 1; // swimmers, one leaper per lip, one in the bear's jaws
  const mesh = new THREE.InstancedMesh(buildSalmonGeometry(), getFlatMaterial(), total);
  mesh.frustumCulled = false;
  mesh.castShadow = Boolean(world.shadows);
  group.add(mesh);
  const dummy = new THREE.Object3D();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  // --- Swimmers: up the river from the lake to the foot of the falls ---
  // river.curve runs from the lake (0) to the source (1): upstream is +t
  const swimmers = Array.from({ length: s.swimmers }, () => ({
    t: rng(),
    lane: (rng() - 0.5) * 2,
    speed: lerp(0.8, 1.3, rng()),
    phase: rng() * TAU,
    size: lerp(0.8, 1.05, rng()),
  }));
  const length = river.curve.getLength();
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  // --- Leapers: one per lip, on its own timer ---
  const leapers = falls.lips.map((lip, k) => ({ k, lip, t: -rng() * 3, dur: s.leapTime, success: true }));

  // --- The bear, standing in the river at the foot of the falls, facing them ---
  const bear = createBearModel(palette);
  const bearK = 0; // it fishes the lowest fall
  const spot = falls.at(falls.lips[0] - s.bearBack, s.bearSide);
  bear.group.position.set(spot.x, lake.level - 0.5, spot.z);
  bear.group.rotation.y = Math.atan2(-falls.up.x, -falls.up.z) - 0.25; // facing upstream, angled toward the leaping fish
  bear.group.scale.setScalar(s.bearScale);
  bear.group.traverse((o) => o.isMesh && (o.castShadow = Boolean(world.shadows)));
  group.add(bear.group);
  const mouth = new THREE.Vector3(0, 1.0, -1.05); // in the bear's own space
  let lunge = 0;
  let holding = 0; // seconds left holding a caught fish

  const level = (k) => (k < 0 ? lake.level : falls.poolLevel(k));

  function update(dt, time, camera) {
    // Only worth animating when the falls are anywhere near the view
    if (camera && camera.position.distanceTo(bear.group.position) > s.awake) {
      group.visible = false;
      return;
    }
    group.visible = true;
    let i = 0;

    for (const fish of swimmers) {
      fish.t += (fish.speed * s.swimSpeed * dt) / length;
      // Restart at the lake once it reaches the falls (the leapers take over there)
      if (fish.t > 0.985) {
        fish.t = 0.05 + rng() * 0.1;
        fish.lane = (rng() - 0.5) * 2;
      }
      river.curve.getPointAt(fish.t, p);
      river.curve.getTangentAt(fish.t, tangent);
      const wiggle = Math.sin(time * 6 * fish.speed + fish.phase);
      const sideX = -tangent.z;
      const sideZ = tangent.x;
      const lane = fish.lane * (config.river.width * 0.28) + wiggle * 0.08;
      dummy.position.set(p.x + sideX * lane, lake.level - 0.07 + Math.sin(time * 2 + fish.phase) * 0.03, p.z + sideZ * lane);
      // Head upstream (+tangent); the body sways as it swims
      dummy.rotation.set(0, Math.atan2(-tangent.x, -tangent.z) + wiggle * 0.25, Math.sin(time * 3 + fish.phase) * 0.12);
      dummy.scale.setScalar(s.size * fish.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i++, dummy.matrix);
    }

    // Leaps: from the pool below a lip, in an arc, over it (or back, falling short)
    for (const leap of leapers) {
      leap.t += dt;
      if (leap.t > leap.dur) {
        leap.t = -lerp(s.leapGap[0], s.leapGap[1], rng());
        leap.success = rng() < s.makeIt;
        leap.across = (rng() - 0.5) * f.width * 0.6;
        leap.caught = leap.k === bearK && leap.success && rng() < s.catchChance;
      }
      if (leap.t < 0 || leap.caughtNow) {
        mesh.setMatrixAt(i++, hidden);
        if (leap.t < 0) leap.caughtNow = false;
        continue;
      }
      const u = leap.t / leap.dur;
      const fromAlong = leap.lip - 1.4;
      const toAlong = leap.success ? leap.lip + 0.8 : leap.lip - 0.4;
      const y0 = level(leap.k - 1);
      const y1 = leap.success ? level(leap.k) : y0;
      const along = lerp(fromAlong, toAlong, u);
      const peak = f.drop + s.leapHeight;
      const arc = peak - (y1 - y0) * 0.5;
      const y = lerp(y0, y1, u) + 4 * u * (1 - u) * arc - 0.05;
      const at = falls.at(along, leap.across ?? 0);
      // Pointing along its flight: nose up on the way up, down on the way down (the arc's slope)
      const pitch = Math.atan2(y1 - y0 + 4 * arc * (1 - 2 * u), toAlong - fromAlong);
      dummy.position.set(at.x, y, at.z);
      dummy.rotation.set(0, Math.atan2(-falls.up.x, -falls.up.z), 0, 'YXZ');
      dummy.rotation.x = pitch;
      dummy.rotation.z = Math.sin(leap.t * 30) * 0.3;
      dummy.scale.setScalar(s.size * 1.05);
      dummy.updateMatrix();
      mesh.setMatrixAt(i++, dummy.matrix);
      // The bear lunges at the fish leaping its lip, and sometimes catches it
      if (leap.k === bearK) {
        if (u > 0.25 && u < 0.7) lunge = Math.min(1, lunge + dt * 5);
        if (leap.caught && u > 0.55) {
          leap.caughtNow = true;
          holding = s.holdTime;
        }
      }
    }

    // The bear: leaning in to watch, lunging, and holding its catch
    lunge = Math.max(0, lunge - dt * 2.2);
    holding = Math.max(0, holding - dt);
    const watch = 0.12 + Math.sin(time * 0.7) * 0.04;
    bear.torso.rotation.x = -(watch + lunge * 0.35) + (holding > 0 ? 0.25 : 0);
    bear.torso.position.y = holding > 0 ? 0.05 : 0;
    bear.pose(0, 0);
    if (holding > 0) {
      bear.torso.updateMatrixWorld(true);
      const held = mouth.clone().applyMatrix4(bear.torso.matrixWorld);
      dummy.position.copy(held);
      dummy.rotation.set(0, bear.group.rotation.y + Math.PI / 2, Math.sin(time * 18) * 0.35 * (holding / s.holdTime));
      dummy.scale.setScalar(s.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i++, dummy.matrix);
    } else {
      mesh.setMatrixAt(i++, hidden);
    }

    mesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}
