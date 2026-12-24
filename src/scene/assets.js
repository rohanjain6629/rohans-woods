import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// The downloaded (CC0) models: one packed file, public/models/woods.glb (see
// public/models/CREDITS.md). loadAssets() resolves to a map from each model's
// name in the pack (e.g. 'Pine_4', 'BirchTree_2', 'fern_02_a') to its parts,
// ready for instancing: every part's geometry has the model's own transform
// baked in, standing on y = 0 and centered on x = z = 0.
//
//   const assets = await loadAssets();
//   assets.get('Pine_4') -> { parts: [{ geometry, material }], size: Vector3 }

let pending;

// The pack stores positions and normals as small integers (mesh quantization),
// scaled back up by each node's transform. Baking that transform into integer
// attributes would clip them, so convert every attribute to plain floats first.
function dequantize(source) {
  const geometry = source.clone();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (attribute.array instanceof Float32Array && !attribute.isInterleavedBufferAttribute) continue;
    const { count, itemSize } = attribute;
    const array = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < itemSize; k++) array[i * itemSize + k] = attribute.getComponent(i, k);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
  }
  return geometry;
}

// The pack's materials, remade as the woods' own Lambert (so they take the
// wrapped sunlight, fog and time of day like everything else). Leaves are cut
// out (alpha test) rather than blended, so thousands of instances sort and
// cast shadows correctly.
const lamberts = new Map();
export function woodsMaterial(source) {
  if (lamberts.has(source)) return lamberts.get(source);
  const cutout = source.transparent || source.alphaTest > 0 || source.userData.cutout;
  const material = new THREE.MeshLambertMaterial({
    map: source.map ?? null,
    color: source.color.clone(),
    alphaTest: cutout ? 0.5 : 0,
    side: THREE.DoubleSide,
  });
  material.name = source.name;
  lamberts.set(source, material);
  return material;
}

// A model's parts with woods materials, ready for buildChunked
export function woodsParts(model) {
  return model.parts.map(({ geometry, material }) => ({ geometry, material: woodsMaterial(material) }));
}

export function loadAssets(url = '/models/woods.glb') {
  pending ??= (async () => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url);
    gltf.scene.updateMatrixWorld(true);

    const models = new Map();
    const { associations, json } = gltf.parser;
    gltf.scene.traverse((node) => {
      // A model is a glTF node that carries a mesh. The loader makes it a
      // plain Mesh, or a Group of meshes (one per material) if it has several
      // primitives. Wrapper nodes with no mesh of their own are skipped.
      const index = associations.get(node)?.nodes;
      if (index === undefined || json.nodes[index].mesh === undefined) return;
      const meshes = node.isMesh ? [node] : node.children.filter((c) => c.isMesh);
      if (!meshes.length) return;

      const parts = meshes.map((mesh) => {
        const geometry = dequantize(mesh.geometry).applyMatrix4(mesh.matrixWorld);
        return { geometry, material: mesh.material };
      });
      const box = new THREE.Box3();
      for (const part of parts) {
        part.geometry.computeBoundingBox();
        box.union(part.geometry.boundingBox);
      }
      const center = box.getCenter(new THREE.Vector3());
      for (const part of parts) {
        part.geometry.translate(-center.x, -box.min.y, -center.z);
        part.geometry.computeBoundingBox();
        part.geometry.computeBoundingSphere();
      }
      models.set(node.name, { parts, size: box.getSize(new THREE.Vector3()) });
    });
    return models;
  })();
  return pending;
}
