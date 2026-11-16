import * as THREE from 'three';
import '@fontsource/alfa-slab-one';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './ui/styles.css';

import { config } from './config.js';
import { stops } from './content/stops.js';
import { detectQuality } from './utils/quality.js';
import { palettes } from './scene/palette.js';
import { createRenderer } from './scene/renderer.js';
import { createSky } from './scene/sky.js';
import { hillHeight, createTerrain, createTrailRibbon } from './scene/terrain.js';
import { createTreePlaceholders } from './scene/trees/scatter.js';
import { createStopPlaceholders } from './scene/props/checkpoint.js';
import { createTrail } from './camera/trailPath.js';
import { createCameraRig } from './camera/cameraRig.js';
import { createScrollController } from './scroll/scrollController.js';

const params = new URLSearchParams(location.search);
const tier = detectQuality();
const palette = palettes[config.palette];

// --- World ---
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(palette.horizon, config.fog.density);

const sky = createSky(palette);
scene.add(sky.mesh);

const hemiLight = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, config.light.hemiIntensity);
const sunLight = new THREE.DirectionalLight(palette.sunLight, config.light.sunIntensity);
sunLight.position.copy(sky.sunDirection);
scene.add(hemiLight, sunLight);

const trail = createTrail(hillHeight);
const terrain = createTerrain(trail, palette);
scene.add(
  terrain.mesh,
  createTrailRibbon(trail, palette),
  createTreePlaceholders(trail, terrain, palette, tier),
  createStopPlaceholders(stops, trail, terrain, palette),
);

// --- Camera, renderer, scroll ---
const rig = createCameraRig(trail);
const renderer = createRenderer(document.getElementById('scene'), rig.camera, tier);
const scroll = createScrollController(document.getElementById('scroll-spacer'));
const hint = document.getElementById('scroll-hint');

if (params.has('debug')) setupDebug();

// --- The one render loop ---
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  scroll.update(dt);
  rig.update(scroll.progress);
  sky.update(rig.camera);
  hint.classList.toggle('is-hidden', scroll.progress > 0.005);

  renderer.render(scene, rig.camera);
});

// --- Dev tuning panel (?debug). Add &p=0.5 to start partway down the trail. ---
async function setupDebug() {
  if (params.has('p')) scroll.jumpTo(parseFloat(params.get('p')) || 0);

  const { default: GUI } = await import('lil-gui');
  const gui = new GUI({ title: `Rohan's Woods (${tier})` });

  const readout = { progress: 0, velocity: 0, drawCalls: 0 };
  const stats = gui.addFolder('Readout');
  stats.add(readout, 'progress').listen().disable();
  stats.add(readout, 'velocity').listen().disable();
  stats.add(readout, 'drawCalls').listen().disable();
  setInterval(() => {
    readout.progress = +scroll.progress.toFixed(3);
    readout.velocity = +scroll.velocity.toFixed(2);
    readout.drawCalls = renderer.info.render.calls;
  }, 100);

  const fog = gui.addFolder('Fog');
  fog.add(config.fog, 'density', 0, 0.06, 0.0005).onChange((v) => (scene.fog.density = v));

  const skyFolder = gui.addFolder('Sky');
  const colors = { top: palette.skyTop, horizon: palette.horizon, sun: palette.sun };
  skyFolder.addColor(colors, 'top').onChange((v) => sky.uniforms.topColor.value.set(v));
  skyFolder.addColor(colors, 'horizon').onChange((v) => {
    sky.uniforms.horizonColor.value.set(v);
    scene.fog.color.set(v);
  });
  skyFolder.addColor(colors, 'sun').onChange((v) => sky.uniforms.sunColor.value.set(v));
  const applySky = () => {
    sky.applyConfig();
    sunLight.position.copy(sky.sunDirection);
  };
  skyFolder.add(config.sky, 'gradientExponent', 0.2, 2, 0.01).onChange(applySky);
  skyFolder.add(config.sky, 'sunElevation', 0, 60, 0.5).onChange(applySky);
  skyFolder.add(config.sky, 'sunAzimuth', -180, 180, 1).onChange(applySky);
  skyFolder.add(config.sky, 'sunSize', 0.5, 10, 0.1).onChange(applySky);
  skyFolder.add(config.sky, 'sunGlow', 0, 1, 0.01).onChange(applySky);

  const light = gui.addFolder('Light');
  light.add(config.light, 'hemiIntensity', 0, 5, 0.05).onChange((v) => (hemiLight.intensity = v));
  light.add(config.light, 'sunIntensity', 0, 6, 0.05).onChange((v) => (sunLight.intensity = v));

  const cam = gui.addFolder('Camera');
  cam.add(config.camera, 'fov', 40, 100, 1).onChange(rig.applyConfig);
  cam.add(config.camera, 'eyeHeight', 0.5, 3, 0.05);
  cam.add(config.camera, 'lookAhead', 2, 30, 0.5);

  const scrollFolder = gui.addFolder('Scroll');
  scrollFolder.add(config.scroll, 'progressDamping', 1, 15, 0.1);
  scrollFolder.add(config.scroll, 'velocityDamping', 1, 15, 0.1);
  scrollFolder.add(config.scroll, 'velocityMax', 500, 6000, 50);
}
