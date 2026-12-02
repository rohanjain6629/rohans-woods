import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';

let grain;

// Procedural grain: fine speckle over soft blotches, tiling in both
// directions. One texture serves everything; stretched UVs turn it into bark
// streaks, even UVs into ground grit.
export function getGrainTexture() {
  if (grain) return grain;

  const { size, grain: strength } = config.texture;
  const rng = createRng(config.seed, 'grain');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);

  const coarse = 16;
  const blotches = new Float32Array(coarse * coarse);
  for (let i = 0; i < blotches.length; i++) blotches[i] = rng();
  const blotch = (x, y) => blotches[(y % coarse) * coarse + (x % coarse)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * coarse;
      const gy = (y / size) * coarse;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const soft = lerp(
        lerp(blotch(ix, iy), blotch(ix + 1, iy), gx - ix),
        lerp(blotch(ix, iy + 1), blotch(ix + 1, iy + 1), gx - ix),
        gy - iy,
      );
      const value = lerp(1 - strength, 1, rng() * 0.6 + soft * 0.4) * 255;
      const o = (y * size + x) * 4;
      image.data[o] = image.data[o + 1] = image.data[o + 2] = value;
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  grain = new THREE.CanvasTexture(canvas);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 4;
  return grain;
}

let flat;

// The shared material for rocks, wood and props: flat-shaded, vertex-colored,
// grained. Double-sided because many parts are open shells.
export function getFlatMaterial() {
  flat ??= new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    map: getGrainTexture(),
    side: THREE.DoubleSide,
  });
  return flat;
}

let soft;

// The trees' material: the same, but shaded by each geometry's own normals,
// so canopies and trunks (given soft normals in their builders) read as soft
// masses while keeping their low-poly outlines.
export function getSoftMaterial() {
  soft ??= new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: getGrainTexture(),
    side: THREE.DoubleSide,
  });
  return soft;
}

// Sunlight that wraps round the dark side of things (a "half-Lambert"), for
// every Lambert material: soft value ramps, the way Firewatch's light falls,
// instead of a hard edge where a surface turns away from the sun.
export function wrapLighting(wrap) {
  const chunk = THREE.ShaderChunk.lights_lambert_pars_fragment;
  const hard = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
  if (!chunk.includes(hard)) return; // a three.js update changed the chunk: plain lighting
  THREE.ShaderChunk.lights_lambert_pars_fragment = chunk.replace(
    hard,
    `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + ${wrap.toFixed(3)} ) / ${(1 + wrap).toFixed(3)} );`,
  );
}
