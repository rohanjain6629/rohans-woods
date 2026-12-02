import * as THREE from 'three';
import { hash2 } from './random.js';

// Helpers for building art out of primitives: every part is unshared-vertex
// geometry with position + uv + color, so parts merge cleanly and shade flat.

const _p = new THREE.Vector3();
const _c = new THREE.Color();
const KEEP = ['position', 'uv', 'color'];

// Unshare vertices and drop everything but the attributes all parts carry.
export function prepare(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const name of Object.keys(g.attributes)) {
    if (!KEEP.includes(name)) g.deleteAttribute(name);
  }
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  return g;
}

// Geometry from a flat list of triangle corner positions [x, y, z, x, y, z, ...]
export function fromTriangles(positions) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  return prepare(g);
}

// Vertex colors: fn(position, color, vertexIndex) writes the color.
// Math.floor(vertexIndex / 3) is the face, for per-face noise.
export function paint(geometry, fn) {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    _p.fromBufferAttribute(position, i);
    fn(_p, _c, i);
    colors[i * 3] = _c.r;
    colors[i * 3 + 1] = _c.g;
    colors[i * 3 + 2] = _c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Move vertices: fn(position) edits it in place.
export function displace(geometry, fn) {
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    _p.fromBufferAttribute(position, i);
    fn(_p, i);
    position.setXYZ(i, _p.x, _p.y, _p.z);
  }
  return geometry;
}

const _n = new THREE.Vector3();
const _f = new THREE.Vector3();

// Soften the shading: give each vertex the normal fn(position, out) writes,
// mixed with a share (`keep`) of its face's own normal so a hint of the facets
// survives. Run on unshared geometry, before any transforms (they carry the
// normals along). This is how canopies shade as one soft mass while keeping
// their low-poly outline.
export function softNormals(geometry, fn, keep = 0.15) {
  geometry.computeVertexNormals(); // unshared vertices: these are the face normals
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  for (let i = 0; i < position.count; i++) {
    _p.fromBufferAttribute(position, i);
    _f.fromBufferAttribute(normal, i);
    fn(_p, _n);
    _n.normalize().multiplyScalar(1 - keep).addScaledVector(_f, keep).normalize();
    normal.setXYZ(i, _n.x, _n.y, _n.z);
  }
  return geometry;
}

// Plain face normals, for parts that should stay crisp (merged alongside soft ones)
export function faceNormals(geometry) {
  geometry.computeVertexNormals();
  return geometry;
}

// Stable 0..1 random for a point in space, so duplicated corners that sit at
// the same position get the same value and the mesh stays welded.
export function hashPoint(p, seed = 0) {
  return hash2(Math.round(p.x * 64) + Math.round(p.y * 64) * 7919, Math.round(p.z * 64), seed);
}

// Stretch the UVs: this is how the one grain texture becomes bark streaks.
export function scaleUv(geometry, su, sv) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geometry;
}

const _dummy = new THREE.Object3D();

// One InstancedMesh from a list of plain items:
// { x, y, z, s | sx sy sz, rx ry rz | quaternion, color }.
// Give every item a color or none of them.
export function buildInstances(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(items.length, 1));
  mesh.count = items.length;
  items.forEach((item, i) => {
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
  // These span the whole trail, so per-mesh culling would never reject them
  mesh.frustumCulled = false;
  return mesh;
}
