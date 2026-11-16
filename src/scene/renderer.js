import * as THREE from 'three';
import { config } from '../config.js';

// WebGLRenderer with resize handling and a per-tier pixel-ratio cap.
export function createRenderer(canvas, camera, tier) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });

  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.quality[tier].pixelRatio));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  resize();

  return renderer;
}
