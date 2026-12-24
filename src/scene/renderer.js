import * as THREE from 'three';
import { config } from '../config.js';

// WebGLRenderer with resize handling and a per-tier pixel-ratio cap.
export function createRenderer(canvas, camera, tier) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });

  let cap = config.quality[tier].pixelRatio;

  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  resize();

  // The governor: when most frames over a few seconds are slow, give up some
  // resolution. It only ever steps down, so the picture never pumps.
  let slow = 0;
  let watched = 0;
  renderer.userData = {
    // Call once per frame with the real frame time in seconds
    watch(frameTime) {
      const g = config.governor;
      if (document.hidden || frameTime > 0.5) return; // a background tab or a hitch, not the GPU
      watched += frameTime;
      if (frameTime * 1000 > g.slowFrame) slow += frameTime;
      if (watched < g.patience) return;
      const struggling = slow / watched > 0.6;
      slow = watched = 0;
      const current = renderer.getPixelRatio();
      const floor = tier === 'high' ? g.minPixelRatioHigh : g.minPixelRatio;
      if (!struggling || current <= floor) return;
      cap = Math.max(floor, current - g.step);
      resize();
      window.dispatchEvent(new Event('resize')); // the post pass sizes itself off this
    },
  };

  return renderer;
}
