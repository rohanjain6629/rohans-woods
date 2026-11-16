import * as THREE from 'three';
import { config } from '../../config.js';
import { createRng, lerp, smoothstep } from '../../utils/random.js';

// Instanced placement along the trail. Keeps a clear corridor around the
// trail, crowds trees just off it and thins them out with distance.
//
// Phase 1: every tree is a placeholder box (dark for pines, pale and thin for
// aspens). The real pine/aspen geometry replaces the box in Phase 2.
export function createTreePlaceholders(trail, terrain, palette, tier) {
  const { corridor, spread, falloff, clearingRadius } = config.trees;
  const { aspenStart, aspenEnd, blend } = config.zones;
  const count = config.quality[tier].trees;
  const rng = createRng(config.seed, 'trees');

  const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const mesh = new THREE.InstancedMesh(geometry, material, count);

  const end = trail.curve.getPointAt(1);
  const dummy = new THREE.Object3D();
  const pineDeep = new THREE.Color(palette.pineDeep);
  const pineSage = new THREE.Color(palette.pineSage);
  const bark = new THREE.Color(palette.aspenBark);
  const color = new THREE.Color();
  let placed = 0;

  for (let i = 0; i < count; i++) {
    // Draw every random number up front so skipping a tree doesn't reshuffle the rest
    const z = lerp(terrain.zMax, terrain.zMin, rng());
    const sideSign = rng() < 0.5 ? -1 : 1;
    const dist = corridor + Math.pow(rng(), falloff) * spread;
    const kindRoll = rng();
    const sizeRoll = rng();
    const tintRoll = rng();
    const spin = rng() * Math.PI * 2;

    const s = trail.sampleAtZ(z);
    const x = s.x + sideSign * dist;
    if (Math.hypot(x - end.x, z - end.z) < clearingRadius) continue;

    const aspenChance =
      smoothstep(aspenStart - blend, aspenStart + blend, s.u) *
      (1 - smoothstep(aspenEnd - blend, aspenEnd + blend, s.u));
    const isAspen = kindRoll < aspenChance;

    const width = isAspen ? lerp(0.35, 0.6, sizeRoll) : lerp(1.2, 2.6, sizeRoll);
    const height = isAspen ? lerp(9, 15, sizeRoll) : lerp(7, 17, sizeRoll);

    dummy.position.set(x, terrain.heightAt(x, z) - 0.4, z);
    dummy.rotation.set(0, spin, 0);
    dummy.scale.set(width, height, width);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    if (isAspen) color.copy(bark).multiplyScalar(lerp(0.85, 1, tintRoll));
    else color.copy(pineDeep).lerp(pineSage, tintRoll * 0.35);
    mesh.setColorAt(placed, color);
    placed++;
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  return mesh;
}
