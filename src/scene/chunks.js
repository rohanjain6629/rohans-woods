import * as THREE from 'three';

// Instancing in tiles. A single InstancedMesh spanning the whole trail is
// always drawn in full; split into tiles, the GPU skips the ones behind the
// camera (frustum culling) and the ones lost in the fog (cullChunks below).
// That's what makes dense grass and detailed trees affordable.

const tiles = [];
const _dummy = new THREE.Object3D();

// items: [{ x, y, z, s | sx sy sz, ry, rx, rz, quaternion, color }], like buildInstances
// parts: [{ geometry, material }] (a model's parts all share each tile's instances)
// size:  tile width in world units
export function buildChunked(parts, items, { size = 24, castShadow = false, receiveShadow = true } = {}) {
  const group = new THREE.Group();
  const buckets = new Map();
  for (const item of items) {
    const key = `${Math.floor(item.x / size)},${Math.floor(item.z / size)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }

  for (const list of buckets.values()) {
    for (const { geometry, material } of parts) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((item, i) => {
        _dummy.position.set(item.x, item.y, item.z);
        if (item.quaternion) _dummy.quaternion.copy(item.quaternion);
        else _dummy.rotation.set(item.rx ?? 0, item.ry ?? 0, item.rz ?? 0);
        _dummy.scale.set(item.sx ?? item.s ?? 1, item.sy ?? item.s ?? 1, item.sz ?? item.s ?? 1);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        if (item.color) mesh.setColorAt(i, item.color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
      tiles.push(mesh);
    }
  }
  return group;
}

// Hide every tile that sits wholly beyond `distance` of the camera (where the
// fog has already turned it into sky). Call once per frame.
export function cullChunks(camera, distance) {
  const p = camera.position;
  for (const mesh of tiles) {
    const s = mesh.boundingSphere;
    mesh.visible = s.center.distanceTo(p) - s.radius < distance;
  }
}

// How far the fog lets you see: beyond this, things are 99.5% fog
export function fogReach(density) {
  return Math.sqrt(-Math.log(0.005)) / Math.max(density, 1e-4);
}
