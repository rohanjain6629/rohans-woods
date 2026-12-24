import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';
import { buildInstances } from '../utils/geometry.js';
import { woodsParts } from './assets.js';
import { getFlatMaterial } from './textures.js';
import { createWaterMaterial } from './water.js';

const TAU = Math.PI * 2;

// The waterfall at the river's source (layout in meadow.js createFalls): a
// stepped cascade down a rocky rise, in the painterly way of Rohan's reference.
// Each step has a still pool on top, a bowed falling sheet with white water
// streaming down it, a churning white pad where it lands, and mossy boulders
// framing the lip. Spray drifts up from the foot of the falls.
export function createWaterfall(world) {
  const { meadow, assets } = world;
  const lake = meadow.lake;
  const falls = lake.falls;
  const f = config.waterfall;
  const rng = createRng(config.seed, 'falls');
  const group = new THREE.Group();
  const time = { value: 0 };
  const yaw = Math.atan2(falls.down.x, falls.down.z); // facing downstream

  // --- Pools: the woods' water material, flowing toward each lip ---
  const poolMaterial = createWaterMaterial({});
  for (let k = 0; k < f.steps; k++) {
    const from = falls.lips[k];
    const to = k + 1 < f.steps ? falls.lips[k + 1] : falls.top;
    const g = new THREE.PlaneGeometry(f.channel * 2 + 0.6, to - from + 0.4, 6, 4).rotateX(-Math.PI / 2);
    const flow = [];
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const across = p.getX(i);
      const along = -p.getZ(i); // upstream is +along
      flow.push(100 - (from + (to - from) / 2 + along), across, 1, -(f.channel + 0.3 - Math.abs(across)) - 1.2);
    }
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
    const mesh = new THREE.Mesh(g, poolMaterial);
    const c = falls.at((from + to) / 2);
    mesh.position.set(c.x, falls.poolLevel(k), c.z);
    mesh.rotation.y = yaw + Math.PI;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // --- Falling sheets: bowed curtains with white water streaming down ---
  const sheetUniforms = { uTime: time, uSky: { value: new THREE.Color() }, uBase: { value: new THREE.Color(config.water.baseColor) } };
  const sheetMaterial = new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  sheetMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sheetUniforms);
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
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          // Streaks: noise stretched tall and scrolling down, two speeds
          float y = vSheet.y;
          float s1 = sNoise(vec2(vSheet.x * 14.0, y * 1.6 + uTime * 2.4));
          float s2 = sNoise(vec2(vSheet.x * 30.0 + 3.0, y * 3.0 + uTime * 3.6));
          float streak = smoothstep(0.35, 0.85, s1 * 0.6 + s2 * 0.4);
          // White where it tips over the lip and where it crashes at the foot
          float white = max(smoothstep(0.78, 1.0, y), smoothstep(0.25, 0.0, y)) * 0.85;
          vec3 body = mix(uBase * 1.5, uSky, 0.35);
          vec3 col = mix(body, vec3(0.97, 0.97, 0.94), clamp(streak * 0.75 + white, 0.0, 1.0));
          diffuseColor.rgb = col;
          // Ragged at its sides, thinner between the streaks
          float sides = smoothstep(0.0, 0.12, vSheet.x) * smoothstep(1.0, 0.88, vSheet.x);
          diffuseColor.a = sides * mix(0.72, 0.98, max(streak, white));
        }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.25;');
  };

  for (let k = 0; k < f.steps; k++) {
    const g = new THREE.PlaneGeometry(f.width, f.drop + 0.35, 10, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y01 = (p.getY(i) + (f.drop + 0.35) / 2) / (f.drop + 0.35); // 0 at the foot, 1 at the lip
      // Bowed outward as it falls, and slightly curved across
      p.setZ(i, Math.sin((1 - y01) * Math.PI * 0.5) * 0.55 + Math.cos((p.getX(i) / f.width) * Math.PI) * 0.12);
    }
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, sheetMaterial);
    const c = falls.at(falls.lips[k] - 0.05);
    const bottom = k === 0 ? lake.level : falls.poolLevel(k - 1);
    mesh.position.set(c.x, bottom + (f.drop + 0.35) / 2 - 0.05, c.z);
    mesh.rotation.y = yaw;
    mesh.renderOrder = 3;
    group.add(mesh);
  }

  // --- Churning white water where each fall lands ---
  const churnMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      float cHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float cNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(cHash(i), cHash(i + vec2(1, 0)), f.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c * vec2(1.0, 1.6));
        float a = atan(c.y, c.x);
        // Bubbling rings spreading out from where the water lands
        float n = cNoise(vec2(a * 3.0, r * 9.0 - uTime * 2.2)) * 0.6 + cNoise(vec2(c * 14.0 + uTime * 0.8)) * 0.4;
        float alpha = smoothstep(0.5, 0.15, r) * smoothstep(0.25, 0.65, n + (0.5 - r) * 0.6);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vec3(0.97, 0.97, 0.94), alpha * 0.9);
      }`,
  });
  for (let k = 0; k < f.steps; k++) {
    const g = new THREE.PlaneGeometry(f.width * 1.5, f.width * 1.1).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, churnMaterial);
    const c = falls.at(falls.lips[k] - 0.9);
    mesh.position.set(c.x, (k === 0 ? lake.level : falls.poolLevel(k - 1)) + 0.04, c.z);
    mesh.rotation.y = yaw;
    mesh.renderOrder = 4;
    group.add(mesh);
  }

  // --- Mossy boulders framing each lip, and big ones flanking the rise ---
  const rocks = [];
  const place = (along, across, height, spread = 1) => {
    const c = falls.at(along, across);
    rocks.push({ x: c.x, z: c.z, base: world.terrain.heightAt(c.x, c.z) - 0.4, height, spread, ry: rng() * TAU });
  };
  for (let k = 0; k < f.steps; k++) {
    const lip = falls.lips[k];
    const pool = falls.poolLevel(k);
    for (const sideSign of [-1, 1]) {
      const c = falls.at(lip, sideSign * (f.width / 2 + 0.5));
      rocks.push({ x: c.x, z: c.z, base: pool - f.drop - 0.5, height: f.drop + 1.2 + rng() * 0.6, spread: 1.2, ry: rng() * TAU });
      place(lip + 1.6, sideSign * (f.channel + 0.9), 1.1 + rng() * 0.6);
    }
    // A low line of stones along the lip the water pours over
    for (let i = -2; i <= 2; i++) {
      const c = falls.at(lip + 0.15, (i / 2) * (f.width / 2 - 0.3));
      rocks.push({ x: c.x, z: c.z, base: pool - 0.75, height: 0.75, spread: 0.9, ry: rng() * TAU, small: true });
    }
  }
  for (let i = 0; i < 6; i++) place(lerp(1, falls.top, rng()), (rng() < 0.5 ? -1 : 1) * lerp(f.channel + 3, f.hillWidth * 0.45, rng()), lerp(1.8, 3.4, rng()), 1.4);
  for (let i = 0; i < 4; i++) place(lerp(-1, 1.5, rng()), (i < 2 ? -1 : 1) * lerp(f.width / 2 + 1.2, f.width / 2 + 3, rng()), lerp(0.7, 1.3, rng()));

  const big = assets?.get('Rock_Medium_3');
  const small = assets?.get('Rock_Moss_3') ?? big;
  const build = (model, list) => {
    if (!list.length) return;
    const parts = model ? woodsParts(model) : [{ geometry: new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0), material: getFlatMaterial() }];
    const size = model ? model.size : new THREE.Vector3(1, 1, 1);
    const items = list.map((r) => ({
      x: r.x,
      y: r.base,
      z: r.z,
      sx: (r.height * r.spread * lerp(0.9, 1.2, rng())) / size.x,
      sy: r.height / size.y,
      sz: (r.height * r.spread * lerp(0.9, 1.2, rng())) / size.z,
      ry: r.ry,
      color: new THREE.Color().setScalar(lerp(0.85, 1.1, rng())),
    }));
    for (const part of parts) {
      const mesh = buildInstances(part.geometry, part.material, items);
      mesh.castShadow = Boolean(world.shadows);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  };
  build(big, rocks.filter((r) => !r.small));
  build(small, rocks.filter((r) => r.small));

  // --- Spray: soft droplets rising and fading at the foot of the falls ---
  const count = f.spray;
  const spray = new Float32Array(count * 3);
  const life = new Float32Array(count).map(() => rng());
  const foot = falls.at(falls.lips[0] - 0.8);
  const sprayGeometry = new THREE.BufferGeometry();
  sprayGeometry.setAttribute('position', new THREE.BufferAttribute(spray, 3));
  // A soft round droplet, not a square
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const ctx = dot.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const sprayMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.6, depthWrite: false });
  const sprayPoints = new THREE.Points(sprayGeometry, sprayMaterial);
  sprayPoints.frustumCulled = false;
  group.add(sprayPoints);
  const seeds = Array.from({ length: count }, () => [rng() - 0.5, rng() - 0.5, rng()]);

  // Where the camera looks as it crosses the river: the middle of the falls
  const mid = falls.at(falls.lips[1] ?? falls.lips[0]);
  const target = new THREE.Vector3(mid.x, falls.poolLevel(0), mid.z);

  // lakeUniforms: the lake water's, so the pools follow the same live settings
  function update(dt, skyColor, lakeUniforms) {
    time.value += dt;
    sheetUniforms.uSky.value.copy(skyColor);
    sheetUniforms.uBase.value.set(config.water.baseColor);
    for (let i = 0; i < count; i++) {
      life[i] = (life[i] + dt * (0.45 + seeds[i][2] * 0.4)) % 1;
      const l = life[i];
      spray[i * 3] = foot.x + seeds[i][0] * f.width * (0.6 + l);
      spray[i * 3 + 1] = lake.level + 0.1 + l * 1.4;
      spray[i * 3 + 2] = foot.z + seeds[i][1] * f.width * 0.8 * (0.6 + l);
    }
    sprayGeometry.attributes.position.needsUpdate = true;
    const pool = poolMaterial.userData.uniforms;
    for (const key of ['uTime', 'uFlowSpeed', 'uRippleScale', 'uFoam', 'uGlow']) pool[key].value = lakeUniforms[key].value;
    for (const key of ['uBase', 'uHighlight', 'uSky']) pool[key].value.copy(lakeUniforms[key].value);
  }

  return { group, update, target, poolMaterial };
}
