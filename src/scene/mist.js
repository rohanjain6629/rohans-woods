import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';
import { scatterAlongTrail } from './trees/scatter.js';

// Low mist lying between the trees: soft, camera-facing banks that hug the
// ground, tinted by the fog so they belong to the light, thicker at dawn and
// dusk. They fade out as the camera nears them, so running through one never
// shows a flat sheet, and their lower edge melts into the ground.
export function createMist(world, tier) {
  const m = config.mist;
  const rng = createRng(config.seed, 'mist');
  const count = Math.round(m.count * config.quality[tier].density);
  const items = [];
  scatterAlongTrail(world, rng, { count, minDist: m.minDist, maxDist: m.maxDist, falloff: 1.2, where: 'any', avoidProps: false }, (s) => {
    const w = lerp(m.width[0], m.width[1], rng());
    items.push({ x: s.x, y: s.y + m.lift, z: s.z, w, h: w * lerp(0.22, 0.34, rng()), seed: rng() });
  });

  // Small puffs where each fall lands, and a few banks lying on the lake
  const { falls, pools, level } = world.meadow.lake;
  falls.lips.forEach((lip, k) => {
    for (const across of [-1.1, 0.3, 1.4]) {
      const p = falls.at(lip + 1, across);
      items.push({ x: p.x, y: falls.levelOf(k + 1) - 0.25, z: p.z, w: lerp(1.8, 2.8, rng()), h: lerp(0.8, 1.2, rng()), seed: rng() });
    }
  });
  for (let i = 0; i < 9; i++) {
    const pool = pools[i % 2];
    items.push({ x: pool.x + (rng() - 0.5) * pool.r * 1.4, y: level - 0.4, z: pool.z + (rng() - 0.5) * pool.r * 1.4, w: lerp(7, 13, rng()), h: lerp(1.4, 2.4, rng()), seed: rng() });
  }

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.x, i.y, i.z])), 3));
  geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.w, i.h, i.seed])), 3));
  geometry.instanceCount = items.length;

  const uniforms = {
    uColor: { value: new THREE.Color() },
    uOpacity: { value: m.opacity },
    uTime: { value: 0 },
    uNear: { value: m.near },
    uFar: { value: m.far },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aCenter;
      attribute vec3 aSize;
      uniform float uTime;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDist;
      void main() {
        vUv = position.xy + vec2(0.5, 0.0);
        vSeed = aSize.z;
        // Drift slowly sideways
        vec3 center = aCenter + vec3(sin(uTime * 0.05 + aSize.z * 40.0) * 2.0, 0.0, cos(uTime * 0.04 + aSize.z * 25.0) * 2.0);
        vec4 view = viewMatrix * vec4(center, 1.0);
        // Facing the camera, but staying upright
        view.xy += position.xy * aSize.xy;
        vDist = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uNear;
      uniform float uFar;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDist;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        // A soft oval bank, wispy at its edges, fading into the ground below
        vec2 c = vUv - vec2(0.5, 0.42);
        float shape = 1.0 - smoothstep(0.15, 0.5, length(c * vec2(1.0, 1.6)));
        float wisps = noise(vUv * vec2(4.0, 2.0) + vec2(uTime * 0.03 + vSeed * 9.0, 0.0)) * 0.6 + 0.4;
        float ground = smoothstep(0.0, 0.25, vUv.y);
        float near = smoothstep(uNear, uNear * 2.5, vDist); // gone as you walk into it
        float far = 1.0 - smoothstep(uFar * 0.6, uFar, vDist);
        float a = shape * wisps * ground * near * far * uOpacity;
        if (a < 0.003) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  // Each frame: the fog's color, and how thick the mist is at this time of day
  function update(time, fogColor, day) {
    uniforms.uTime.value = time;
    uniforms.uColor.value.copy(fogColor).lerp(new THREE.Color(1, 1, 1), 0.25);
    const dawnDusk = Math.max(1 - day / m.dawnUntil, (day - m.duskFrom) / (1 - m.duskFrom), 0);
    uniforms.uOpacity.value = m.opacity * lerp(m.midday, 1, Math.min(1, dawnDusk));
  }

  return { mesh, update };
}
