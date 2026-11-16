import * as THREE from 'three';

// Palette definitions. 'goldenMorning' is the single time of day in use.
// dawn / midday / dusk are defined for the later time-of-day shift but are
// NOT wired to scroll yet.

const base = {
  // sky + light
  skyTop: '#B9D6D2',
  horizon: '#F2DBA4',
  sun: '#FFF4D2',
  sunLight: '#FFE0A8',
  hemiSky: '#E4E6C8',
  hemiGround: '#4A5632',

  // ground
  groundDark: '#2F4A2C',
  groundLight: '#6F8C52',
  trail: '#B99769',
  trailDark: '#A38258',

  // trees
  pineDeep: '#17301F',
  pineSage: '#86A877',
  aspenBark: '#EDE8DA',
  aspenMark: '#2B2B2A',
  aspenLeaf: '#B8C46A',

  // props + UI
  wood: '#8A5A3B',
  post: '#6B4A30',
  paper: '#F5EAD0',
  ink: '#3A2A1C',
};

export const palettes = {
  goldenMorning: base,
  dawn: {
    ...base,
    skyTop: '#A9B8D4',
    horizon: '#F4C9A8',
    sun: '#FFE3C4',
    sunLight: '#FFC79A',
    hemiSky: '#D6CFD8',
    hemiGround: '#3F4A38',
  },
  midday: {
    ...base,
    skyTop: '#9CCBE0',
    horizon: '#E6EBCF',
    sun: '#FFFDF0',
    sunLight: '#FFF6DC',
    hemiSky: '#E6F0E0',
    hemiGround: '#50603A',
  },
  dusk: {
    ...base,
    skyTop: '#6E6A9A',
    horizon: '#F0A070',
    sun: '#FFD0A0',
    sunLight: '#FF9E66',
    hemiSky: '#C8A8B0',
    hemiGround: '#3A3A38',
  },
};

const _a = new THREE.Color();
const _b = new THREE.Color();

// Mix two hex colors, returns a hex string.
export function lerpColor(a, b, t) {
  return `#${_a.set(a).lerp(_b.set(b), t).getHexString()}`;
}

// Mix two whole palettes key by key.
export function lerpPalette(a, b, t) {
  const out = {};
  for (const key of Object.keys(a)) out[key] = lerpColor(a[key], b[key], t);
  return out;
}
