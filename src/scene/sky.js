import * as THREE from 'three';
import { config } from '../config.js';

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 sunColor;
  uniform vec3 sunDirection;
  uniform float gradientExponent;
  uniform float sunCos;
  uniform float sunGlow;
  uniform float clouds;
  uniform float drift;
  varying vec3 vDir;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    return noise(p) * 0.55 + noise(p * 2.13 + 7.0) * 0.28 + noise(p * 4.7 + 19.0) * 0.17;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = pow(clamp(dir.y, 0.0, 1.0), gradientExponent);
    vec3 color = mix(horizonColor, topColor, h);

    // Painted clouds: broad flat-bottomed banks, lit toward the sun. None right
    // on the horizon, whose color the fog has to match
    float band = smoothstep(0.035, 0.14, dir.y) * (1.0 - smoothstep(0.45, 0.75, dir.y));
    if (band > 0.0) {
      vec2 p = vec2(atan(dir.x, -dir.z) * 2.6 + drift, dir.y * 11.0);
      float body = fbm(p);
      float shape = smoothstep(0.52, 0.66, body);
      float lit = smoothstep(0.52, 0.8, fbm(p + vec2(0.0, -0.45)));
      vec3 white = mix(vec3(1.0, 0.97, 0.93), sunColor, 0.45);
      vec3 cloud = mix(mix(horizonColor, topColor, 0.35) * 1.04, white, 0.35 + 0.65 * (1.0 - lit));
      color = mix(color, cloud, shape * band * clouds);
    }

    float s = dot(dir, sunDirection);
    float disc = smoothstep(sunCos, mix(sunCos, 1.0, 0.25), s);
    float glow = pow(max(s, 0.0), 28.0) * sunGlow;
    color = mix(color, sunColor, clamp(disc + glow, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

// Gradient sky dome + sun disc. The horizon color doubles as the fog color,
// so distant trees dissolve into the sky.
export function createSky(palette) {
  const uniforms = {
    topColor: { value: new THREE.Color(palette.skyTop) },
    horizonColor: { value: new THREE.Color(palette.horizon) },
    sunColor: { value: new THREE.Color(palette.sun) },
    sunDirection: { value: new THREE.Vector3() },
    gradientExponent: { value: 1 },
    sunCos: { value: 1 },
    sunGlow: { value: 0 },
    clouds: { value: config.sky.clouds },
    drift: { value: 0 },
  };

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(config.sky.radius, 32, 16),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;

  const sunDirection = uniforms.sunDirection.value;

  // Call after changing sky values in config (debug panel)
  let sunElevation = config.sky.sunElevation;

  // The time of day moves the sun up and down (degrees above the horizon)
  function setElevation(degrees) {
    if (degrees === sunElevation) return;
    sunElevation = degrees;
    applyConfig();
  }

  function applyConfig() {
    const { sunAzimuth, sunSize, sunGlow, gradientExponent } = config.sky;
    const elevation = THREE.MathUtils.degToRad(sunElevation);
    const azimuth = THREE.MathUtils.degToRad(sunAzimuth);
    // The trail heads toward -Z; azimuth swings the sun to the right of it
    sunDirection.set(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      -Math.cos(azimuth) * Math.cos(elevation),
    );
    uniforms.sunCos.value = Math.cos(THREE.MathUtils.degToRad(sunSize));
    uniforms.sunGlow.value = sunGlow;
    uniforms.gradientExponent.value = gradientExponent;
  }
  applyConfig();

  // Keep the dome centered on the camera so it never gets closer
  function update(camera, time = 0) {
    mesh.position.copy(camera.position);
    uniforms.clouds.value = config.sky.clouds;
    uniforms.drift.value = time * config.sky.cloudDrift * 10;
  }

  return { mesh, uniforms, sunDirection, applyConfig, setElevation, update };
}
