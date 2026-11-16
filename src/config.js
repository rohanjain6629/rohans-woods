// ALL tunable numbers live here. Scene files read from this object and the
// ?debug panel edits it live. Distances are in world units (roughly meters).

export const config = {
  seed: 20261116,
  palette: 'goldenMorning',

  scroll: {
    spacerVh: 800, // height of the scroll spacer
    progressDamping: 5, // higher = camera catches up to the scrollbar faster
    velocityDamping: 4, // higher = run speed reacts faster
    velocityMax: 2500, // px/s of scrolling that counts as a full sprint (velocity = 1)
  },

  camera: {
    fov: 70,
    near: 0.1,
    far: 500,
    eyeHeight: 1.2, // a bear on all fours
    lookAhead: 9, // how far down the trail the camera looks
  },

  trail: {
    length: 600, // straight-line distance from trailhead to lookout
    pointSpacing: 40, // distance between curve control points
    wander: 13, // how far the trail winds side to side
    straightStart: 60, // the trail eases into its winding over this distance
    width: 2.6,
    ribbonSegments: 600,
    lift: 0.05, // ribbon sits this far above the ground
  },

  terrain: {
    width: 320,
    marginStart: 80, // ground behind the trailhead
    marginEnd: 140, // ground beyond the lookout
    cellSize: 2.5,
    hillHeight: 3,
    hillScale: 0.035,
    roughness: 0.45, // random height jitter that gives the facets something to catch
    flatRadius: 2.5, // ground is level this close to the trail center
    blendRadius: 16, // ...and fully follows the hills beyond this
    valleyStart: 30, // ground starts rising away from the trail here
    valleyEnd: 130,
    valleyRise: 14,
  },

  fog: {
    density: 0.016,
  },

  sky: {
    radius: 400,
    gradientExponent: 0.55, // lower = top color reaches further down
    sunElevation: 13, // degrees above the horizon
    sunAzimuth: 18, // degrees to the right of the trail's heading
    sunSize: 3.2, // angular radius in degrees
    sunGlow: 0.45,
  },

  light: {
    hemiIntensity: 1.9,
    sunIntensity: 2.2,
  },

  // Forest zones along the trail, in progress (0..1)
  zones: {
    aspenStart: 0.3,
    aspenEnd: 0.7,
    blend: 0.03, // how softly one zone mixes into the next
  },

  trees: {
    corridor: 3.2, // no trunks closer than this to the trail center
    spread: 70, // trees reach this far out from the corridor
    falloff: 2.2, // higher = more of them crowd the trail
    clearingRadius: 16, // open ground around the lookout
  },

  stops: {
    sideOffset: 3.4, // how far off the trail center a stop prop stands
    ahead: 10, // props stand this far past their stop so the camera faces them
    lookoutDistance: 14, // tower stands this far past the end of the trail
  },

  quality: {
    high: { pixelRatio: 2, trees: 1800 },
    medium: { pixelRatio: 1.5, trees: 1100 },
    low: { pixelRatio: 1, trees: 600 },
  },
};
