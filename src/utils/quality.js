import { config } from '../config.js';

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  } catch {
    return '';
  }
}

// Device tier: 'high' | 'medium' | 'low'. Override with ?quality=low.
export function detectQuality() {
  const override = new URLSearchParams(location.search).get('quality');
  if (override && override in config.quality) return override;

  if (/swiftshader|llvmpipe|software/i.test(gpuName())) return 'low';

  const smallScreen = Math.min(screen.width, screen.height) < 600;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && smallScreen) return (navigator.hardwareConcurrency || 4) >= 8 ? 'medium' : 'low';
  if (touch || (navigator.hardwareConcurrency || 8) <= 4) return 'medium';
  return 'high';
}

// True when the visitor has asked for less motion. Override with ?motion=reduced or ?motion=full.
export function prefersReducedMotion() {
  const override = new URLSearchParams(location.search).get('motion');
  if (override === 'reduced') return true;
  if (override === 'full') return false;
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}
