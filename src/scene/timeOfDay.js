import * as THREE from 'three';
import { config } from '../config.js';
import { smoothstep } from '../utils/random.js';
import { palettes } from './palette.js';
import { tintBlades } from './foliage.js';

// The sky-and-light part of a palette: the only keys that change through the day
const KEYS = ['skyTop', 'horizon', 'sun', 'sunLight', 'hemiSky', 'hemiGround'];

// The day passes as the bear runs: dawn at the trailhead, a high bright sun in
// the middle of the trail, dusk by the time it stands in the lookout. Only
// the sky, fog and light change; the forest's own colors are painted once and
// take the new light.
//
// `parts` are the things that carry those colors:
//   { scene, sky, ridge, hemiLight, sunLight, shafts, particles }
export function createTimeOfDay(parts) {
  const { scene, sky, ridge, hemiLight, sunLight, shafts, particles } = parts;
  const read = (name) => Object.fromEntries(KEYS.map((key) => [key, new THREE.Color(palettes[name][key])]));

  const keys = config.timeOfDay.keys.map((k) => ({ ...k, colors: read(k.palette) }));
  // With the shift switched off, the one fixed time of day
  const fixed = { colors: read(config.palette), elevation: config.sky.sunElevation, sun: 1, hemi: 1 };
  const now = read(config.palette);
  const tint = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  // What the unlit grass was matched to: its tint is today's light relative to this
  const reference = lightColor(fixed.colors, 1, 1, new THREE.Color());

  function lightColor(colors, sun, hemi, out) {
    const l = config.light;
    return out
      .copy(colors.hemiSky)
      .multiplyScalar(l.hemiIntensity * hemi * 0.5)
      .add(tint.copy(colors.hemiGround).multiplyScalar(l.hemiIntensity * hemi * 0.2))
      .add(tint.copy(colors.sunLight).multiplyScalar(l.sunIntensity * sun * 0.35));
  }

  const grass = new THREE.Color();
  const cool = new THREE.Color();
  let last = null;

  // day: 0..1 through the day (0 = trailhead, 1 = inside the lookout)
  function update(day) {
    const on = config.timeOfDay.enabled;
    const stamp = on ? day : -1;
    if (stamp === last && !config.timeOfDay.dirty) return;
    last = stamp;
    config.timeOfDay.dirty = false;

    let a = fixed;
    let b = fixed;
    let t = 0;
    if (on) {
      let i = 0;
      while (i < keys.length - 2 && day > keys[i + 1].at) i++;
      a = keys[i];
      b = keys[i + 1];
      t = smoothstep(a.at, b.at, day);
    }
    for (const key of KEYS) now[key].copy(a.colors[key]).lerp(b.colors[key], t);
    const mix = (x, y) => x + (y - x) * t;
    const sun = mix(a.sun ?? 1, b.sun ?? 1);
    const hemi = mix(a.hemi ?? 1, b.hemi ?? 1);

    sky.uniforms.topColor.value.copy(now.skyTop);
    sky.uniforms.horizonColor.value.copy(now.horizon);
    sky.uniforms.sunColor.value.copy(now.sun);
    sky.setElevation(mix(a.elevation, b.elevation));
    scene.fog.color.copy(now.horizon);
    ridge.setHorizon(now.horizon);

    hemiLight.color.copy(now.hemiSky).lerp(cool.set(config.light.coolColor), config.light.coolShade);
    hemiLight.groundColor.copy(now.hemiGround);
    hemiLight.intensity = config.light.hemiIntensity * hemi;
    sunLight.color.copy(now.sunLight);
    sunLight.intensity = config.light.sunIntensity * sun;
    sunLight.position.copy(sky.sunDirection);

    shafts.uniforms.uColor.value.copy(now.sunLight);
    particles.uniforms.dust.uColor.value.copy(now.sunLight);
    particles.uniforms.leaves.uFogColor.value.copy(now.horizon);

    // Grass and flowers are unlit, so they are tinted by hand to follow the light
    lightColor(now, sun, hemi, grass);
    grass.setRGB(grass.r / reference.r, grass.g / reference.g, grass.b / reference.b);
    tintBlades(grass.lerp(white, 1 - config.timeOfDay.grassFollow));
  }

  return { update };
}
