import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep } from '../utils/random.js';
import { getFlatMaterial } from './textures.js';
import { createBearModel } from './props/bearModel.js';

const TAU = Math.PI * 2;

// The salmon run, after Rohan's references: low-poly sockeye (red body, olive
// head, pale belly) working up the river with their backs out of the water,
// swimming each pool and leaping each step of the waterfall (some fall short),
// and a bear at the foot of the falls lunging at them, now and then coming up
// with one.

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
  const { meadow, palette, terrain } = world;
  const lake = meadow.lake;
  const river = lake.river;
  const falls = lake.falls;
  const s = config.salmon;
  const f = config.waterfall;
  const steps = f.steps;
  const rng = createRng(config.seed, 'salmon');
  const group = new THREE.Group();
  const shadows = Boolean(world.shadows);

  const total = s.swimmers + 1; // the run, and one in the bear's jaws
  const mesh = new THREE.InstancedMesh(buildSalmonGeometry(), getFlatMaterial(), total);
  mesh.frustumCulled = false;
  mesh.castShadow = shadows;
  group.add(mesh);
  const dummy = new THREE.Object3D();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const last = falls.lips[steps - 1];
  // Facing upstream at river distance sv (a model faces -Z, so turn -Z to point up the river)
  const upstreamYaw = (sv) => {
    const c = falls.at(sv);
    return Math.atan2(c.dx, c.dz);
  };

  // --- The run. s grows downstream, so swimming upstream is s going down. Each
  // fish swims up the lower river, leaps the first fall (or drops back and
  // tries again), swims the pool, leaps the next, and so on over the top ---
  const startS = last + 15; // where they come out of the lower river
  const topS = falls.lips[0] - 4.5; // ...and where they slip out of sight above the falls
  const respawn = (fish, sv) => {
    Object.assign(fish, { s: sv, lane: (rng() - 0.5) * 2, speed: lerp(0.75, 1.25, rng()), size: lerp(0.8, 1.05, rng()), leap: null, rest: 0 });
  };
  // In little schools: each group starts together and shares a lane
  const groups = Math.ceil(s.swimmers / s.school);
  const lead = Array.from({ length: groups }, (_, g) => ({ s: lerp(topS, startS, (g + rng() * 0.6) / groups), lane: (rng() - 0.5) * 1.4 }));
  const fishes = Array.from({ length: s.swimmers }, (_, i) => {
    const fish = { phase: rng() * TAU };
    const group = lead[Math.floor(i / s.school)];
    respawn(fish, group.s + (i % s.school) * 0.55);
    fish.lane = group.lane + (rng() - 0.5) * 0.7;
    fish.speed = 0.95 + (rng() - 0.5) * 0.2;
    return fish;
  });

  // --- Splashes: a burst of droplets wherever a fish leaves or hits the water ---
  const BURSTS = 14;
  const DROPS = 14;
  const dropPositions = new Float32Array(BURSTS * DROPS * 3).fill(-999);
  const drops = Array.from({ length: BURSTS * DROPS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  const dropGeometry = new THREE.BufferGeometry();
  dropGeometry.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3));
  const spray = new THREE.Points(dropGeometry, new THREE.PointsMaterial({ color: 0xf4f3ec, size: s.splash, transparent: true, opacity: 0.85, depthWrite: false, map: dotTexture() }));
  spray.frustumCulled = false;
  group.add(spray);
  let nextBurst = 0;
  function splash(x, y, z) {
    const first = nextBurst * DROPS;
    nextBurst = (nextBurst + 1) % BURSTS;
    for (let i = first; i < first + DROPS; i++) {
      const a = rng() * TAU;
      const out = lerp(0.3, 1.1, rng());
      Object.assign(drops[i], { life: lerp(0.35, 0.65, rng()), x, y, z, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: lerp(1.2, 2.8, rng()) });
    }
  }
  function updateSpray(dt) {
    drops.forEach((d, i) => {
      if (d.life <= 0) {
        dropPositions[i * 3 + 1] = -999;
        return;
      }
      d.life -= dt;
      d.vy -= 9 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      dropPositions.set([d.x, d.y, d.z], i * 3);
    });
    dropGeometry.attributes.position.needsUpdate = true;
  }

  // --- The bear fishing the foot of the falls ---
  const bears = s.bears.map((b) => {
    const bear = createBearModel(palette);
    const sv = last + b.downstream;
    const c = falls.at(sv, b.across);
    bear.group.position.set(c.x, falls.levelOf(steps) - b.wade, c.z);
    bear.group.rotation.y = upstreamYaw(sv) + b.turn;
    bear.group.scale.setScalar(s.bearScale * b.scale);
    bear.group.traverse((o) => o.isMesh && (o.castShadow = shadows));
    group.add(bear.group);
    return { ...b, bear, lunge: 0, phase: rng() * TAU };
  });
  const fisher = bears[0];
  const mouth = new THREE.Vector3(0, 1.0, -1.05); // in the bear's own space
  let holding = 0; // seconds left holding a caught fish

  // A leap over the fall at lip k, from below it
  function startLeap(fish, k) {
    const from = falls.at(fish.s, fish.lane * f.drop);
    splash(from.x, falls.levelOf(k + 1), from.z);
    const success = rng() < s.makeIt;
    fish.leap = {
      k,
      t: 0,
      from: fish.s,
      to: success ? falls.lips[k] - 0.9 : falls.lips[k] + 0.6,
      success,
      caught: k === steps - 1 && success && holding === 0 && rng() < s.catchChance,
    };
  }

  function update(dt, time, camera) {
    // Only worth animating when the falls are anywhere near the view
    if (camera && camera.position.distanceTo(fisher.bear.group.position) > s.awake) {
      group.visible = false;
      return;
    }
    group.visible = true;
    updateSpray(dt);
    let i = 0;

    for (const fish of fishes) {
      const level = falls.step(fish.s); // which pool it's in: 0 above the falls, `steps` below them
      if (fish.leap) {
        // In the air: an arc up over the lip, or back into the pool it left
        const leap = fish.leap;
        leap.t += dt / s.leapTime;
        const u = Math.min(1, leap.t);
        const y0 = falls.levelOf(leap.k + 1);
        const y1 = leap.success ? falls.levelOf(leap.k) : y0;
        const arc = f.drop + s.leapHeight - (y1 - y0) * 0.5;
        const sv = lerp(leap.from, leap.to, u);
        const c = falls.at(sv, fish.lane * f.drop);
        // Pointing along its flight: nose up on the way up, down on the way down
        const pitch = Math.atan2(y1 - y0 + 4 * arc * (1 - 2 * u), leap.from - leap.to);
        dummy.position.set(c.x, lerp(y0, y1, u) + 4 * u * (1 - u) * arc - 0.05, c.z);
        dummy.rotation.set(pitch, upstreamYaw(sv), Math.sin(leap.t * 28) * 0.3, 'YXZ');
        dummy.scale.setScalar(s.size * fish.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i++, dummy.matrix);
        if (leap.k === steps - 1 && u > 0.2 && u < 0.7) fisher.lunge = Math.min(1, fisher.lunge + dt * 5);
        if (leap.caught && u > 0.55) {
          holding = s.holdTime;
          respawn(fish, startS - rng() * 3);
        } else if (leap.t >= 1) {
          fish.s = leap.to;
          splash(c.x, leap.success ? y1 : y0, c.z);
          fish.rest = leap.success ? 0.3 : 1.1; // gathers itself (longer after falling short)
          fish.leap = null;
        }
        continue;
      }
      // Swimming: up to the foot of the next fall, then leap
      fish.rest = Math.max(0, fish.rest - dt);
      const lip = level > 0 ? falls.lips[level - 1] : null;
      const foot = lip === null ? topS : lip + 1.5;
      if (fish.rest === 0) fish.s -= fish.speed * s.swimSpeed * dt;
      // A short fall leaves it drifting just below the lip before it tries again
      else if (lip !== null && fish.s < foot + 0.8) fish.s += 0.5 * dt;
      if (fish.s <= foot && fish.rest === 0) {
        if (lip === null) respawn(fish, startS - rng() * 3);
        else startLeap(fish, level - 1);
      }
      const here = falls.step(fish.s);
      const c = falls.at(fish.s);
      const wiggle = Math.sin(time * 6 * fish.speed + fish.phase);
      const lane = fish.lane * (config.river.width * 0.24) + wiggle * 0.08;
      dummy.position.set(c.x - c.dz * lane, falls.levelOf(here) - 0.06 + Math.sin(time * 2 + fish.phase) * 0.03, c.z + c.dx * lane);
      dummy.rotation.set(0, Math.atan2(c.dx, c.dz) + wiggle * 0.25, Math.sin(time * 3 + fish.phase) * 0.12);
      // Slips out of sight at the top of its run
      dummy.scale.setScalar(s.size * fish.size * smoothstep(topS, topS + 1.5, fish.s));
      dummy.updateMatrix();
      mesh.setMatrixAt(i++, dummy.matrix);
    }

    // The bears: watching the water, the fisher lunging and holding its catch
    holding = Math.max(0, holding - dt);
    for (const b of bears) {
      b.lunge = Math.max(0, b.lunge - dt * 2.2);
      const watch = b.lean + Math.sin(time * 0.7 + b.phase) * 0.04;
      const proud = b === fisher && holding > 0;
      b.bear.torso.rotation.x = -(watch + b.lunge * 0.35) + (proud ? 0.25 : 0);
      b.bear.torso.position.y = proud ? 0.05 : 0;
      b.bear.pose(0, 0);
      // Head down over the water, sweeping after the fish; up and at you as you come by
      const at = b.bear.group.position;
      const near = camera && Math.hypot(camera.position.x - at.x, camera.position.z - at.z) < config.bears.notice;
      let yaw = Math.sin(time * 1.3 + b.phase) * 0.45;
      let pitch = -0.3;
      if (near && !proud && b.lunge < 0.1) {
        const to = Math.atan2(-(camera.position.x - at.x), -(camera.position.z - at.z)) - b.bear.group.rotation.y;
        yaw = THREE.MathUtils.clamp(Math.atan2(Math.sin(to), Math.cos(to)), -1.25, 1.25);
        pitch = 0.2;
      }
      b.yaw = (b.yaw ?? 0) + (yaw - (b.yaw ?? 0)) * (1 - Math.exp(-3 * dt));
      b.pitch = (b.pitch ?? 0) + (pitch - (b.pitch ?? 0)) * (1 - Math.exp(-3 * dt));
      b.bear.look(proud ? 0 : b.yaw, proud ? 0.3 : b.pitch);
    }
    if (holding > 0) {
      fisher.bear.torso.updateMatrixWorld(true);
      dummy.position.copy(mouth).applyMatrix4(fisher.bear.torso.matrixWorld);
      dummy.rotation.set(0, fisher.bear.group.rotation.y + Math.PI / 2, Math.sin(time * 18) * 0.35 * (holding / s.holdTime));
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

// A soft round droplet
function dotTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}
