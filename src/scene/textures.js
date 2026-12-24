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

// --- Photo ground textures (CC0, public/textures/, see public/models/CREDITS.md) ---
// Each is used as detail over the vertex colors, not as the color itself:
// divided by its own average, so it adds the grit and litter of a real floor
// while the zone colors (and the time of day) still decide the hue.

const loader = new THREE.TextureLoader();
const photos = new Map();

function photo(name) {
  if (photos.has(name)) return photos.get(name);
  const mean = new THREE.Vector3(0.5, 0.5, 0.5);
  const texture = loader.load(`/textures/${name}.jpg`, (t) => {
    // Its average color, from a tiny copy
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(t.image, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += (data[i + k] / 255) ** 2.2; // to linear
    mean.set(sum[0] / 256, sum[1] / 256, sum[2] / 256);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const entry = { texture, mean };
  photos.set(name, entry);
  return entry;
}

// A Lambert ground material, vertex-colored, with photo detail laid over it.
//   a, b:    texture names; a `blend` vertex attribute (0..1) mixes from a to b (b optional)
//   scale:   texture repeats per world unit
//   detail:  0 = plain vertex colors, 1 = the full photo detail
export function createGroundMaterial({ a, b = a, scale, detail }) {
  const ta = photo(a);
  const tb = photo(b);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const uniforms = {
    uTexA: { value: ta.texture },
    uTexB: { value: tb.texture },
    uMeanA: { value: ta.mean },
    uMeanB: { value: tb.mean },
    uScale: { value: scale },
    uDetail: { value: detail },
  };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float blend;\nvarying float vBlend;\nvarying vec2 vGroundUv;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBlend = blend;\nvGroundUv = (modelMatrix * vec4(position, 1.0)).xz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform sampler2D uTexA;
        uniform sampler2D uTexB;
        uniform vec3 uMeanA;
        uniform vec3 uMeanB;
        uniform float uScale;
        uniform float uDetail;
        varying float vBlend;
        varying vec2 vGroundUv;
        // One photo, sampled at two scales and rotated apart so its tiling never lines up
        vec3 groundDetail(sampler2D tex, vec3 mean) {
          vec2 uv = vGroundUv * uScale;
          vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * vGroundUv * uScale * 0.23 + 0.37;
          vec3 near = texture2D(tex, uv).rgb / max(mean, vec3(0.02));
          vec3 far = texture2D(tex, uv2).rgb / max(mean, vec3(0.02));
          return near * mix(vec3(1.0), far, 0.45);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec3 groundA = groundDetail(uTexA, uMeanA);
        vec3 groundB = groundDetail(uTexB, uMeanB);
        diffuseColor.rgb *= mix(vec3(1.0), mix(groundA, groundB, vBlend), uDetail);`,
      );
  };
  return material;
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
