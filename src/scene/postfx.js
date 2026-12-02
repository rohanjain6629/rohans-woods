import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { config } from '../config.js';

const GrainVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0 },
    uVignette: { value: 0 },
    uShadowTint: { value: new THREE.Color() },
    uHighlightTint: { value: new THREE.Color() },
    uSplit: { value: 0 },
    uContrast: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uSplit;
    uniform float uContrast;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);

      // Color grade: ease the contrast, then split-tone, shadows cool and highlights warm
      color.rgb = mix(vec3(0.5), color.rgb, uContrast);
      float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = mix(color.rgb, color.rgb * uShadowTint * 2.0, (1.0 - smoothstep(0.0, 0.55, lum)) * uSplit);
      color.rgb = mix(color.rgb, color.rgb * uHighlightTint * 1.15, smoothstep(0.45, 1.0, lum) * uSplit);

      // Film grain, re-rolled 24 times a second like film
      float frame = floor(uTime * 24.0);
      float noise = hash(gl_FragCoord.xy + vec2(frame * 37.0, frame * 91.0)) - 0.5;
      color.rgb += noise * uGrain;

      // Vignette: darken toward the corners
      vec2 q = (vUv - 0.5) * vec2(1.0, 0.9);
      color.rgb *= 1.0 - smoothstep(0.32, 0.85, length(q)) * uVignette;

      gl_FragColor = color;
    }
  `,
};

// The post pass: scene → output color → subtle film grain + vignette.
// config.post.enabled (and the ?debug panel) switches it off.
export function createPostFx(renderer, scene, camera, samples = 4) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  // Multisampled so the composer doesn't cost us antialiasing
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());
  const grain = new ShaderPass(GrainVignetteShader);
  composer.addPass(grain);

  function resize() {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);
  resize();

  function render(time, dt) {
    grain.uniforms.uTime.value = time;
    grain.uniforms.uGrain.value = config.post.grain;
    grain.uniforms.uVignette.value = config.post.vignette;
    grain.uniforms.uShadowTint.value.set(config.post.shadowTint);
    grain.uniforms.uHighlightTint.value.set(config.post.highlightTint);
    grain.uniforms.uSplit.value = config.post.split;
    grain.uniforms.uContrast.value = config.post.contrast;
    composer.render(dt);
  }

  return { render };
}
