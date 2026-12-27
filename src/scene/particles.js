import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, smoothstep } from '../utils/random.js';

// Drifting leaves and dust motes. Both live in a box that wraps around the
// camera, so a few hundred points fill the whole trail.

const vertexShader = /* glsl */ `
  attribute float aSeed;
  uniform vec3 uCamera;
  uniform vec3 uBox;
  uniform vec3 uFlow;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixels; // drawing-buffer pixels per world unit at distance 1
  uniform float uFall;
  varying float vSeed;
  varying float vFade;
  varying float vDepth;

  void main() {
    vSeed = aSeed;
    // Own slow wander, a steady fall, and the rush from the run
    vec3 p = position + uFlow;
    p.x += sin(uTime * 0.31 + aSeed * 30.0) * 0.8;
    p.z += cos(uTime * 0.27 + aSeed * 17.0) * 0.8;
    p.y += sin(uTime * 0.2 + aSeed * 50.0) * 0.4 - uTime * uFall * (0.6 + aSeed * 0.8);

    // Wrap into the box centered on the camera
    vec3 local = mod(p - uCamera + uBox * 0.5, uBox) - uBox * 0.5;
    vec4 view = viewMatrix * vec4(local + uCamera, 1.0);
    vDepth = -view.z;

    // Fade toward the box walls so nothing pops as it wraps
    vec3 edge = abs(local) / (uBox * 0.5);
    vFade = 1.0 - smoothstep(0.7, 1.0, max(edge.x, max(edge.y, edge.z)));

    gl_Position = projectionMatrix * view;
    gl_PointSize = uSize * (0.6 + aSeed * 0.8) * uPixels / max(vDepth, 0.1);
  }
`;

const dustFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying float vSeed;
  varying float vFade;
  varying float vDepth;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.8 + vSeed * 1.6) + vSeed * 60.0);
    float alpha = smoothstep(0.5, 0.1, d) * twinkle * vFade * smoothstep(0.4, 2.0, vDepth) * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
    #include <colorspace_fragment>
  }
`;

const leafFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uColorB;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uOpacity;
  uniform float uTime;
  varying float vSeed;
  varying float vFade;
  varying float vDepth;

  void main() {
    // A small pointed leaf, spinning flat and tumbling edge-on
    float spin = uTime * (0.6 + vSeed * 1.2) + vSeed * 40.0;
    vec2 c = gl_PointCoord - 0.5;
    c = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * c;
    c.y /= 0.25 + 0.75 * abs(cos(spin * 0.7 + vSeed * 9.0));
    float leaf = step(abs(c.x) * 2.0 + abs(c.y) * 3.4, 0.9);
    if (leaf * vFade < 0.5 || vDepth < 1.6) discard;

    vec3 color = mix(uColor, uColorB, fract(vSeed * 7.3));
    float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
    gl_FragColor = vec4(mix(color, uFogColor, fog), uOpacity);
    #include <colorspace_fragment>
  }
`;

function createField(rng, count, fragmentShader, extraUniforms, materialOptions) {
  const [bx, by, bz] = config.particles.box;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([rng() * bx, rng() * by, rng() * bz], i * 3);
    seeds[i] = rng();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const uniforms = {
    uCamera: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3(bx, by, bz) },
    uFlow: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uSize: { value: 1 },
    uPixels: { value: 1 },
    uFall: { value: 0 },
    uOpacity: { value: 1 },
    ...extraUniforms,
  };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, ...materialOptions }),
  );
  points.frustumCulled = false;
  points.renderOrder = 3;
  return { points, uniforms };
}

export function createParticles(world, tier) {
  const { palette } = world;
  const p = config.particles;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'particles');
  const group = new THREE.Group();

  const dust = createField(
    rng,
    Math.round(p.dust * density),
    dustFragment,
    { uColor: { value: new THREE.Color(palette.sunLight) } },
    { blending: THREE.AdditiveBlending },
  );
  const leaves = createField(rng, Math.round(p.leaves * density), leafFragment, {
    uColor: { value: new THREE.Color(palette.aspenLeaf) },
    uColorB: { value: new THREE.Color(palette.aspenLeafGold) },
    uFogColor: { value: new THREE.Color(palette.horizon) },
    uFogDensity: { value: config.fog.density },
  });
  leaves.uniforms.uFall.value = 0.35;
  group.add(dust.points, leaves.points);

  const flow = new THREE.Vector3();
  const drift = new THREE.Vector3(); // the leaves' own: they stream on up the trail
  const forward = new THREE.Vector3();
  const size = new THREE.Vector2();

  // velocity is -1..1; the faster the run, the faster everything streams past
  // heading: the way the trail runs ahead (toward the next stop)
  function update(time, dt, camera, renderer, velocity, progress, fogDensity, heading) {
    drift.addScaledVector(heading, p.guide * dt);
    drift.set(drift.x % p.box[0], 0, drift.z % p.box[2]);
    camera.getWorldDirection(forward);
    flow.addScaledVector(forward, -Math.abs(velocity) * p.rush * dt);
    // Keep it inside one box length: the shader wraps anyway, and small numbers stay precise
    flow.set(flow.x % p.box[0], flow.y % p.box[1], flow.z % p.box[2]);

    renderer.getDrawingBufferSize(size);
    const pixels = size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    // Leaves belong to the forest: they thin out to nothing over the meadow
    const inForest = 1 - smoothstep(config.zones.meadowStart - 0.04, config.zones.meadowStart + 0.06, progress);

    for (const field of [dust, leaves]) {
      const u = field.uniforms;
      u.uCamera.value.copy(camera.position).y += p.box[1] * 0.3; // most of the box sits above eye level
      u.uFlow.value.copy(flow);
      if (field === leaves) u.uFlow.value.add(drift);
      u.uTime.value = time;
      u.uPixels.value = pixels;
    }
    // Brighter motes at the trailhead, settling as the run starts
    const welcome = 1 + p.trailheadDust * (1 - smoothstep(0, 0.04, progress));
    dust.uniforms.uSize.value = p.dustSize * welcome;
    dust.uniforms.uOpacity.value = p.dustOpacity * welcome;
    leaves.uniforms.uSize.value = p.leafSize;
    leaves.uniforms.uOpacity.value = inForest;
    leaves.uniforms.uFogDensity.value = fogDensity;
    leaves.points.visible = inForest > 0.01;
  }

  return { group, update, uniforms: { dust: dust.uniforms, leaves: leaves.uniforms } };
}
