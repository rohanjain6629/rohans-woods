// ALL tunable numbers live here. Scene files read from this object and the
// ?debug panel edits it live. Distances are in world units (roughly meters).

export const config = {
  seed: 20261116,
  palette: 'goldenMorning',

  scroll: {
    spacerVh: 900, // height of the scroll spacer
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
    lookDamping: 5, // higher = the view turns into bends faster
    rollMax: 4, // degrees: cap on the lean into curves
    rollGain: 8.5, // degrees of lean per unit of turn
    rollAhead: 6, // distance over which the turn is measured
    rollDamping: 3,
    fovKick: 8, // degrees added at a full sprint
    fovDamping: 2.5,
  },

  bear: {
    shoulder: [0.37, -0.78, -0.12], // camera space; x is mirrored for the left paw
    armLength: 0.62,
    toeIn: 6, // degrees the paws angle in toward the middle
    restPitch: 2, // degrees: forearm angle at rest (paws just below the frame)
    runPitch: 32, // ...and the middle of its swing while running
    swing: 22, // degrees swung either side of that at a full sprint
    reach: 0.12, // how far the shoulder thrusts forward with each stride
    lift: 0.05,
    flick: 0.55, // radians of wrist flick through the stride
    strideMin: 1.1, // strides per second at a walk...
    strideMax: 2.7, // ...and at a full sprint
    paceGain: 1.6, // scroll velocity to pace
    paceDamping: 4,
    breathe: 0.012,
    bob: 0.05, // head dip per footfall
    sway: 0.025, // side-to-side head sway
  },

  trail: {
    // Control points: [distance from trailhead, lateral offset, height].
    // Bends alternate left / right; A and B are the two tight S-curves.
    points: [
      [0, 0, 0],
      [35, 0, 0.2],
      [80, 12, 1.0],
      [135, -11, 2.2],
      [185, 9, 1.0],
      [217, -12, -0.4], // S-curve A
      [249, 11, -1.0],
      [281, -9, -0.2],
      [330, 6, 1.4],
      [385, -13, 2.6],
      [440, 10, 1.6],
      [472, -11, 0.4], // S-curve B
      [504, 12, -0.6],
      [536, -8, 0.0],
      [585, 4, 1.4],
      [625, -4, 3.0], // the crest: the meadow opens beyond it
      [665, 2, 1.2],
      [710, 8, 0.4],
      [755, 2, 1.0],
      [790, 0, 2.2], // foot of the lookout hill
    ],
    width: 2.6,
    ribbonSegments: 1200,
    lift: 0.06, // ribbon sits this far above the ground
    runout: 20, // the ribbon carries on this far past the trail's end, up the lookout hill
    searchRadius: 22, // true distance to the trail is exact within this range
  },

  terrain: {
    width: 440,
    marginStart: 80, // ground behind the trailhead
    marginEnd: 175, // ground beyond the end of the trail
    cellSize: 3,
    hillHeight: 2.6,
    hillScale: 0.035,
    meadowHillScale: 0.45, // the meadow floor is calmer than the forest floor
    roughness: 0.3, // random height jitter that gives the facets something to catch
    flatRadius: 2.5, // ground is level this close to the trail center
    blendRadius: 16, // ...and fully follows the hills beyond this
    valleyStart: 30, // ground starts rising this far from the trail / meadow edge
    valleyEnd: 130,
    valleyRise: 14,
    uvScale: 0.11, // grain texture tiling on the ground
    vergeWidth: 5, // bare dirt fades out this far from the trail center
    vergeStrength: 0.8,
  },

  texture: {
    size: 128,
    grain: 0.24, // 0 = no grain, 1 = grain down to black
  },

  fog: {
    density: 0.015, // in the forest
    meadowDensity: 0.0055, // thinner in the meadow so the far treeline reads
    openStart: 0.76, // progress range over which the fog thins
    openEnd: 0.88,
  },

  sky: {
    radius: 400,
    gradientExponent: 0.55, // lower = top color reaches further down
    sunElevation: 13, // degrees above the horizon
    sunAzimuth: 18, // degrees to the right of the trail's heading
    sunSize: 3.2, // angular radius in degrees
    sunGlow: 0.45,
  },

  ridge: {
    radius: 370, // follows the camera like the sky
    segments: 120,
    near: { height: 46, variation: 30, fade: 0.55 }, // fade = how far its color sits toward the horizon
    far: { height: 78, variation: 44, fade: 0.76 },
  },

  light: {
    hemiIntensity: 2.1,
    sunIntensity: 2.4,
  },

  // Forest zones along the trail, in progress (0..1)
  zones: {
    aspenStart: 0.3,
    aspenEnd: 0.65,
    thinStart: 0.65, // pines thin out from here...
    meadowStart: 0.82, // ...to the meadow
    thinKeep: 0.4, // share of trees left at the end of the thinning zone
    blend: 0.03, // how softly one zone mixes into the next
  },

  meadow: {
    centerU: 0.935, // where on the trail the clearing is centered
    radius: 95,
    wobble: [0.1, 0.06, 0.04], // how irregular the clearing's edge is
    hillHeight: 4.5, // the lookout's low hill
    hillRadius: 38,
    treelineWidth: 60, // depth of the tree ring around the clearing
    // Lone trees, offset from the clearing's center
    loneTrees: [
      { dx: 36, dz: 16, kind: 'pine', scale: 1.5 },
      { dx: -46, dz: -24, kind: 'aspen', scale: 1.35 },
    ],
  },

  trees: {
    corridor: 3.6, // no trunks closer than this to the trail center (true distance)
    spread: 70, // trees reach this far out from the corridor
    falloff: 2.2, // higher = more of them crowd the trail
    ringShare: 0.3, // share of the tree budget spent on the meadow's treeline
    ringAspens: 0.2,
    variants: 3, // distinct geometries per species
    shadowOpacity: 0.42,
    pine: {
      heightMin: 11,
      heightMax: 16,
      trunkMin: 0.28,
      trunkMax: 0.42,
      tiers: 4, // sometimes one more
      crownMin: 0.3, // boughs start this far up the trunk (fraction of height)
      crownMax: 0.42,
      boughRadius: 2.7,
      sunlit: 0.6, // how far bough rims move from deep green toward sage
      scaleMin: 0.75,
      scaleMax: 1.45,
      shadow: 2.4,
    },
    aspen: {
      heightMin: 11,
      heightMax: 15,
      trunkMin: 0.15,
      trunkMax: 0.21,
      marks: 10, // dark eye marks per trunk
      blobs: 9, // canopy clusters (sometimes one more)
      barkGlow: 1.3,
      leafGlow: 1.55,
      canopySpread: 1.5,
      scaleMin: 0.8,
      scaleMax: 1.25,
      shadow: 1.5,
    },
  },

  // Counts are for the high tier; other tiers scale them by quality.density
  undergrowth: {
    rocks: 340,
    boulders: 34, // in the meadow
    logs: 70,
    stumps: 90,
    snags: 60,
  },

  // Soft undergrowth and meadow cover (high-tier counts)
  foliage: {
    grass: 13000, // clumps along the trail's edges
    ferns: 1500,
    shrubs: 560,
    flowers: 700, // small wildflower clusters in the forest
    meadowGrass: 30000, // waist-high tufts across the clearing
    meadowGrassHeight: 1.0,
    flowerPatches: 46,
    flowersPerPatch: 44,
    brightness: 0.82, // grass is unlit, so this matches it to the lit ground
  },

  wind: {
    strength: 0.09, // how far grass tips swing
    speed: 1,
  },

  shafts: {
    count: 34, // light shafts along the forested part of the trail
    elevation: 42, // degrees: steeper than the sun itself so they read as diagonals
    widthMin: 2.5,
    widthMax: 6,
    lengthMin: 20,
    lengthMax: 32,
    spread: 13, // how far to either side of the trail they land
    opacity: 0.3,
  },

  particles: {
    dust: 520,
    leaves: 90,
    box: [40, 14, 40], // the volume around the camera that particles wrap inside
    dustSize: 0.045,
    dustOpacity: 0.45,
    leafSize: 0.13,
    rush: 5, // extra drift past the camera at a full sprint
  },

  post: {
    enabled: true,
    grain: 0.05,
    vignette: 0.32,
  },

  stops: {
    sideOffset: 3.4, // how far off the trail center a stop prop stands
    ahead: 10, // props stand this far past their stop so the camera faces them
    lookoutDistance: 24, // tower stands this far past the end of the trail
  },

  quality: {
    high: { pixelRatio: 2, trees: 4200, density: 1 },
    medium: { pixelRatio: 1.5, trees: 2500, density: 0.6 },
    low: { pixelRatio: 1, trees: 1400, density: 0.35 },
  },
};
