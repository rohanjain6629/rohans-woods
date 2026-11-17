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
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = pow(clamp(dir.y, 0.0, 1.0), gradientExponent);
    vec3 color = mix(horizonColor, topColor, h);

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
  function update(camera) {
    mesh.position.copy(camera.position);
  }

  return { mesh, uniforms, sunDirection, applyConfig, setElevation, update };
}
