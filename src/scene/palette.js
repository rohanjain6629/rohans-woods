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
  hemiGround: '#6A7040',
  ridgeNear: '#4F7470',
  ridgeFar: '#7FA09B',

  // ground, by zone
  floorPine: '#2C3F26',
  floorPineLight: '#4C5E36',
  litter: '#5E4B30', // needle litter under the pines
  floorAspen: '#547B38',
  floorAspenLight: '#8FAE52',
  meadowGrass: '#93A84E',
  meadowGold: '#C9BC62',
  trail: '#B99769',
  trailDark: '#8C6E48',
  shadow: '#0F1C12',
  shore: '#8E7F5A', // wet mud and sand at the water's edge
  water: '#5E9AA0',
  waterDeep: '#2F6170',
  reed: '#56693A',
  reedTip: '#B3A45E',
  lilyPad: '#4F7A3A',

  // trees
  pineDeep: '#17301F',
  pineSage: '#86A877',
  pineBark: '#73553D',
  pineBarkDark: '#2E221A',
  aspenBark: '#EDE8DA',
  aspenMark: '#2B2B2A',
  aspenLeaf: '#B8C46A',
  aspenLeafDark: '#7F9446',
  aspenLeafGold: '#D8C458',

  // undergrowth
  rock: '#C6C1B2',
  rockDark: '#8F8C80',
  moss: '#5E7A3C',
  deadWood: '#B5AD9C',
  cutWood: '#C9A877',
  fern: '#3F6B34',
  fernLight: '#6E9A48',
  shrub: '#35592F',
  shrubLight: '#7C9C4C',
  grass: '#4F7434',
  grassTip: '#A9BE62',
  flowers: ['#F4F1E4', '#E9C84A', '#B58BC9', '#E88B5A'],

  // the bear
  fur: '#4A3526',
  furLight: '#75583F',
  pad: '#1C1512',
  claw: '#D9CFBB',
  squirrel: '#A8562A',

  // props + UI
  wood: '#8A5A3B',
  post: '#6B4A30',
  paper: '#F5EAD0',
  ink: '#3A2A1C',

  // the lookout
  plank: '#B08458', // lighter boards inside the cab
  lining: '#CDAE84', // paler still: the cab's inside walls and ceiling
  roof: '#3E4A3B',
  iron: '#2A2623',
  blanket: '#B8483A',
  canvas: '#5C7A5A',
  lampGlow: '#FFD98A',
  lampLight: '#FFC983',
  posters: ['#C8553D', '#2F6F6A', '#D9A441', '#4B5D8A'],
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
  for (const key of Object.keys(a)) {
    out[key] = Array.isArray(a[key])
      ? a[key].map((color, i) => lerpColor(color, b[key][i], t))
      : lerpColor(a[key], b[key], t);
  }
  return out;
}
