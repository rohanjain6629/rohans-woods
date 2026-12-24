import * as THREE from 'three';
import { config } from '../config.js';
import { smoothstep } from '../utils/random.js';
import { createBearModel } from './props/bearModel.js';

// Background bears: each ambles round its own small loop off the trail,
// stopping now and then. They are scenery; the camera never waits for them.

// Where each bear's loop is centered, from config.bears.roam
function centers(trail) {
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return config.bears.roam.map((roam) => {
    const u = roam.u ?? trail.sampleAtZ(-roam.distance).u; // the trail runs down -z
    trail.curve.getPointAt(u, point);
    trail.curve.getTangentAt(u, tangent);
    side.crossVectors(tangent, up).normalize();
    return { ...roam, u, x: point.x + side.x * roam.offset, z: point.z + side.z * roam.offset };
  });
}

// Circles to keep free of trees and rocks, so a bear doesn't walk through a trunk
export function bearClearings(trail) {
  return centers(trail)
    .filter((c) => c.clear)
    .map((c) => ({ x: c.x, z: c.z, r: c.radius + 1.6 }));
}

export function createBears(world, { still = false } = {}) {
  const { trail, terrain, palette } = world;
  const group = new THREE.Group();
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: palette.shadow,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const shadowGeometry = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);

  const bears = centers(trail).map((center, i) => {
    const model = createBearModel(palette);
    model.group.scale.setScalar(center.scale);
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.scale.set(0.75, 1, 1.25);
    shadow.position.y = 0.1;
    shadow.renderOrder = 1;
    model.group.add(shadow);
    group.add(model.group);
    return { model, center, angle: i * 2.1, phase: 0, walk: 1 };
  });

  function update(dt, time) {
    const b = config.bears;
    for (const bear of bears) {
      const { center, model } = bear;
      // Walk for a while, stand for a while
      const wanted = still ? 0 : smoothstep(-0.25, 0.25, Math.sin(time * b.restRate + center.u * 40));
      bear.walk += (wanted - bear.walk) * (1 - Math.exp(-2 * dt));
      const step = b.speed * bear.walk * dt;
      bear.angle += (center.turn * step) / center.radius;
      bear.phase += (step / b.stride) * Math.PI * 2;

      const x = center.x + Math.cos(bear.angle) * center.radius;
      const z = center.z + Math.sin(bear.angle) * center.radius;
      // Heading: the tangent of the loop, in the direction it's walked
      const hx = -Math.sin(bear.angle) * center.turn;
      const hz = Math.cos(bear.angle) * center.turn;
      model.group.position.set(x, terrain.heightAt(x, z) - 0.04, z);
      model.group.rotation.y = Math.atan2(-hx, -hz);
      model.pose(bear.phase, bear.walk);
    }
  }
  update(0, 0);

  return { group, update };
}
