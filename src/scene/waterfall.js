import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';
import { buildInstances } from '../utils/geometry.js';
import { woodsParts } from './assets.js';
import { getFlatMaterial } from './textures.js';

const TAU = Math.PI * 2;

// The waterfall just left of the river crossing (layout in meadow.js
// createFalls): the river bends back toward the trailhead and steps down
// toward the approaching bear. Each step is a face of rocks (the ground grid
// is too coarse to make one), a curved sheet of water that starts behind the
// lip and ends below the pool, and boulders framing it. The pools themselves
// are the river's ribbon in lake.js.
export function createWaterfall(world) {
  const { meadow, assets, terrain } = world;
  const lake = meadow.lake;
  const falls = lake.falls;
  const river = lake.river;
  const f = config.waterfall;
  const rng = createRng(config.seed, 'falls');
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uSky: { value: new THREE.Color() }, uBase: { value: new THREE.Color(config.water.baseColor) } };

  // --- Falling sheets: the profile over one lip, swept across the river ---
  // [metres downstream of the lip, height as a share of the drop below the upper water]
  const profile = [
    [-0.55, -0.03], // starts just under the upper pool...
    [-0.25, 0.02],
    [0, 0.01], // ...rolls over the lip...
    [0.22, -0.16],
    [0.4, -0.48],
    [0.52, -0.82],
    [0.6, -1.4], // ...and ends below the pool
  ];
  const sheetMaterial = createSheetMaterial(uniforms);
  const across = 12;
  falls.lips.forEach((lip, k) => {
    const positions = [];
    const uvs = [];
    const indices = [];
    const width = river.halfAt(lip) * 2 + 0.5;
    profile.forEach(([ds, h], row) => {
      for (let j = 0; j <= across; j++) {
        const t = j / across - 0.5;
        // The lip bows downstream in the middle and wanders a little, so it isn't a ruled line
        const bow = Math.cos(t * Math.PI) * 0.22 + Math.sin(t * 17 + k * 2) * 0.06;
        const p = falls.at(lip + ds + bow, t * width);
        positions.push(p.x, falls.levelOf(k) + h * f.drop + 0.012, p.z);
        uvs.push(j / across + k * 0.37, 1 - row / (profile.length - 1)); // 1 at the back of the lip, 0 at the foot
      }
    });
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < across; j++) {
        const v = i * (across + 1) + j;
        const w = v + across + 1;
        indices.push(v, v + 1, w, v + 1, w + 1, w);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const sheet = new THREE.Mesh(g, sheetMaterial);
    sheet.renderOrder = 1;
    group.add(sheet);
  });

  // --- Rocks: the step faces and the framing ---
  // { x, z, base, top, width } : a rock standing from base to top
  const rocks = [];
  const add = (sv, t, base, top, width) => {
    const p = falls.at(sv, t);
    rocks.push({ x: p.x, z: p.z, base, top, width, ry: rng() * TAU });
  };
  // Positive `across` is the far side from the trail, negative the trail side
  falls.lips.forEach((lip, k) => {
    const upper = falls.levelOf(k);
    const lower = falls.levelOf(k + 1);
    const half = river.halfAt(lip);
    // The face: a row of rocks behind the sheet, their tops under the lip
    for (let t = -half - 0.2; t <= half + 0.21; t += 0.75) {
      add(lip - 0.4, t + (rng() - 0.5) * 0.15, lower - 0.9, upper - 0.1 - rng() * 0.05, lerp(0.95, 1.2, rng()));
    }
    // Framing: taller on the far side, kept low on the trail side so the falls stay in view
    add(lip + 0.1, half + 1.05, lower - 0.8, upper + lerp(0.9, 1.5, rng()), 2.3);
    add(lip + 1.7, half + 1.5, lower - 0.6, lower + lerp(0.9, 1.5, rng()), 2);
    add(lip + 3.4, half + 1.1, lower - 0.5, lower + lerp(0.5, 0.9, rng()), 1.3);
    add(lip - 1.6, half + 1.2, upper - 0.5, upper + lerp(0.35, 0.6, rng()), 1.2);
    add(lip + 0.1, -half - 0.75, lower - 0.8, upper + lerp(0.2, 0.4, rng()), 1.5);
    add(lip + 1.8, -half - 0.85, lower - 0.5, lower + lerp(0.35, 0.6, rng()), 1.2);
    add(lip + 3.5, -half - 0.7, lower - 0.4, lower + lerp(0.2, 0.4, rng()), 0.8);
  });
  // A few boulders round the pool at the foot
  const last = falls.lips[f.steps - 1];
  const foot = falls.levelOf(f.steps);
  for (const [ds, t, h, w] of [[3.6, 3.9, 1.1, 2], [6.8, 3.6, 0.8, 1.5], [5.5, -3.5, 0.45, 1.2], [10.5, -3.2, 0.5, 1.4]]) {
    const p = falls.at(last + ds, t);
    add(last + ds, t, foot - 0.6, Math.max(foot, terrain.heightAt(p.x, p.z)) + h, w);
  }

  const model = assets?.get('Rock_Medium_3');
  const parts = model ? woodsParts(model) : [{ geometry: new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0), material: getFlatMaterial() }];
  const size = model ? model.size : new THREE.Vector3(1, 1, 1);
  const items = rocks.map((r) => ({
    x: r.x,
    y: r.base,
    z: r.z,
    sx: r.width / size.x,
    sy: (r.top - r.base) / size.y,
    sz: r.width / size.z,
    ry: r.ry,
    color: new THREE.Color().setScalar(lerp(1, 1.3, rng())),
  }));
  for (const part of parts) {
    const mesh = buildInstances(part.geometry, part.material, items);
    mesh.castShadow = Boolean(world.shadows);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Where the camera looks on the way down: the middle step
  const mid = falls.at(falls.lips[1]);
  const target = new THREE.Vector3(mid.x, falls.levelOf(2), mid.z);

  // skyColor: what the sheets catch from the sky right now
  function update(dt, skyColor) {
    uniforms.uTime.value += dt;
    uniforms.uSky.value.copy(skyColor);
    uniforms.uBase.value.set(config.water.baseColor);
  }

  return { group, update, target };
}

// The falling water: see-through slate with white streaks pouring down it,
// thickest where it tips over the lip and where it lands
function createSheetMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime;
        uniform vec3 uSky;
        uniform vec3 uBase;
        varying vec2 vSheet;
        float sHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float sNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          float across = fract(vSheet.x);
          float y = vSheet.y;
          // Streaks: noise stretched tall and pouring down, at two speeds
          float s1 = sNoise(vec2(vSheet.x * 17.0, y * 2.0 + uTime * 2.1));
          float s2 = sNoise(vec2(vSheet.x * 41.0 + 3.0, y * 4.0 + uTime * 3.4));
          float streak = smoothstep(0.34, 0.72, s1 * 0.62 + s2 * 0.38);
          // White where it lands, and a ragged bright edge where it tips over
          float foot = smoothstep(0.42, 0.08, y + (s2 - 0.5) * 0.25);
          float lip = smoothstep(0.16, 0.0, abs(y - 0.66 + (s1 - 0.5) * 0.2));
          vec3 body = mix(uBase * 1.35, uSky, 0.3);
          float white = clamp(streak * 0.7 + foot + lip * 0.7, 0.0, 1.0);
          diffuseColor.rgb = mix(body, mix(vec3(0.95, 0.96, 0.93), uSky, 0.18), white);
          float sides = smoothstep(0.0, 0.07, across) * smoothstep(1.0, 0.93, across);
          float back = smoothstep(1.0, 0.82, y); // fades into the pool behind the lip
          diffuseColor.a = sides * back * mix(0.62, 0.97, white);
        }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.18;');
  };
  return material;
}
