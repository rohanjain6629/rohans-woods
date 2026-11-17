import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';
import { treeDensity } from './zones.js';

const vertexShader = /* glsl */ `
  attribute float aSeed;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;

  void main() {
    vUv = uv;
    vSeed = aSeed;
    vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uFogDensity;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;

  void main() {
    // Soft across the beam, fading out toward the canopy and the ground
    float across = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
    float along = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
    // Finer rays inside the beam
    float rays = 0.72 + 0.28 * sin(vUv.x * (14.0 + vSeed * 22.0) + vSeed * 31.0);
    // Each shaft slowly breathes on its own clock
    float breathe = 0.62 + 0.38 * sin(uTime * (0.22 + vSeed * 0.3) + vSeed * 40.0);
    // Fade out right at the camera (no popping when running through one) and into the fog
    float nearFade = smoothstep(1.5, 9.0, vDepth);
    float fog = exp(-uFogDensity * uFogDensity * vDepth * vDepth);

    float alpha = across * along * rays * breathe * nearFade * fog * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
    #include <colorspace_fragment>
  }
`;

// God rays: pairs of crossed, additive planes slanting down through the
// canopy along the forested part of the trail.
export function createLightShafts(world, sky, tier) {
  const { trail, terrain, palette } = world;
  const s = config.shafts;
  const rng = createRng(config.seed, 'shafts');
  const count = Math.round(s.count * config.quality[tier].density);

  // Shafts follow the sun's compass direction but come in steeper
  const elevation = THREE.MathUtils.degToRad(s.elevation);
  const flat = new THREE.Vector3(sky.sunDirection.x, 0, sky.sunDirection.z).normalize();
  const beam = flat.multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation)).normalize();

  const geometry = new THREE.PlaneGeometry(1, 1);
  const seeds = new Float32Array(count * 2);
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

  const uniforms = {
    uColor: { value: new THREE.Color(palette.sunLight) },
    uOpacity: { value: s.opacity },
    uTime: { value: 0 },
    uFogDensity: { value: config.fog.density },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count * 2);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const across = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const basis = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const meadowStart = config.zones.meadowStart;
  let placed = 0;

  for (let i = 0; i < count; i++) {
    // Spread along the forest, fewer where the trees thin out
    const u = lerp(0.01, meadowStart - 0.02, (i + rng()) / count);
    const offset = (rng() < 0.5 ? -1 : 1) * lerp(1.5, s.spread, rng());
    const width = lerp(s.widthMin, s.widthMax, rng());
    const length = lerp(s.lengthMin, s.lengthMax, rng());
    const seed = rng();
    if (rng() > treeDensity(u)) continue;

    trail.curve.getPointAt(u, point);
    trail.curve.getTangentAt(u, tangent);
    side.crossVectors(tangent, up).normalize();
    point.addScaledVector(side, offset);
    point.y = terrain.heightAt(point.x, point.z);
    // The beam's foot sits just under the ground; it climbs toward the sun from there
    point.addScaledVector(beam, length * 0.42);

    // One plane faces down the trail, its twin stands across it
    facing.copy(tangent).addScaledVector(beam, -tangent.dot(beam)).normalize();
    across.crossVectors(beam, facing).normalize();
    for (let twin = 0; twin < 2; twin++) {
      if (twin === 0) basis.makeBasis(across, beam, facing);
      else basis.makeBasis(facing, beam, across.clone().negate());
      matrix.copy(basis).scale(scale.set(width, length, 1)).setPosition(point);
      mesh.setMatrixAt(placed, matrix);
      seeds[placed] = seed;
      placed++;
    }
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;

  function update(time, fogDensity) {
    uniforms.uTime.value = time;
    uniforms.uFogDensity.value = fogDensity;
    uniforms.uOpacity.value = config.shafts.opacity;
  }

  return { mesh, update, uniforms };
}
