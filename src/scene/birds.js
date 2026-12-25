import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';

const TAU = Math.PI * 2;

// Small birds hidden in the grass beside the trail. Come close and a little
// flock bursts up and away; once you're well past, they settle back in.
export function createBirds(world, { still = false } = {}) {
  const { trail, terrain } = world;
  const b = config.birds;
  const rng = createRng(config.seed, 'birds');
  const group = new THREE.Group();

  // Each flock's spot, and each bird's own heading, speed and flap
  const flocks = still ? [] : b.spots.map(([distance, offset]) => {
    const u = trail.sampleAtZ(-distance).u;
    const p = trail.curve.getPointAt(u);
    const t = trail.curve.getTangentAt(u);
    const length = Math.hypot(t.x, t.z);
    const x = p.x - (t.z / length) * offset;
    const z = p.z + (t.x / length) * offset;
    const away = Math.atan2(t.z, t.x) + Math.sign(offset) * 0.9; // ahead and off to its own side
    const birds = Array.from({ length: b.perFlock }, () => ({
      ox: (rng() - 0.5) * 2.2,
      oz: (rng() - 0.5) * 2.2,
      heading: away + (rng() - 0.5) * 1.3,
      speed: lerp(3.5, 6, rng()),
      climb: lerp(1.8, 3.4, rng()),
      flap: rng() * TAU,
      delay: rng() * 0.35,
      size: lerp(0.8, 1.2, rng()),
    }));
    return { x, y: terrain.heightAt(x, z), z, birds, t: -1 }; // t: seconds since taking off (-1 = hiding)
  });

  // A wing: one triangle out to the side from the body. Two meshes, mirrored
  const wing = (side) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.07, side * 0.34, 0, 0.04, 0, 0, 0.09], 3));
    g.computeVertexNormals();
    return g;
  };
  const material = new THREE.MeshBasicMaterial({ color: b.color, side: THREE.DoubleSide });
  const count = Math.max(1, flocks.length * b.perFlock);
  const wings = [-1, 1].map((side) => {
    const mesh = new THREE.InstancedMesh(wing(side), material, count);
    mesh.frustumCulled = false;
    mesh.userData.side = side;
    group.add(mesh);
    return mesh;
  });
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const mesh of wings) for (let i = 0; i < count; i++) mesh.setMatrixAt(i, hidden);
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  function update(dt, time, viewer) {
    let i = 0;
    let dirty = false;
    for (const flock of flocks) {
      const d = Math.hypot(viewer.x - flock.x, viewer.z - flock.z);
      if (flock.t < 0 && d < b.startle) flock.t = 0;
      else if (flock.t > b.flight && d > b.settle) flock.t = -1;
      const flying = flock.t >= 0 && flock.t <= b.flight;
      if (flock.t >= 0) flock.t += dt;
      for (const bird of flock.birds) {
        const s = flock.t - bird.delay;
        for (const mesh of wings) {
          if (!flying || s < 0) {
            mesh.setMatrixAt(i, hidden);
            continue;
          }
          dummy.position.set(
            flock.x + bird.ox + Math.cos(bird.heading) * bird.speed * s,
            flock.y + 0.4 + bird.climb * s + Math.sin(s * 5 + bird.flap) * 0.12,
            flock.z + bird.oz + Math.sin(bird.heading) * bird.speed * s,
          );
          // Nose (-z) along the flight; the wings beat about the body
          dummy.rotation.set(0.35, Math.atan2(-Math.cos(bird.heading), -Math.sin(bird.heading)), mesh.userData.side * Math.sin(time * 22 + bird.flap) * 0.9);
          dummy.scale.setScalar(bird.size * Math.min(1, (b.flight - flock.t) * 2 + 0.01));
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        i++;
      }
      dirty ||= flock.t >= 0;
    }
    if (dirty) for (const mesh of wings) mesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}
