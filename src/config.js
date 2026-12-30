// ALL tunable numbers live here. Scene files read from this object and the
// ?debug panel edits it live. Distances are in world units (roughly meters).

export const config = {
  seed: 20261116,
  phoneFps: 30, // frame rate cap on phones
  palette: 'goldenMorning',

  // The run is a gas pedal (scroll/movement.js): scrolling pushes, the bear glides to a stop
  move: {
    push: 3.5, // how hard one mouse-wheel notch pushes (about 2.5 m of travel with the glide and friction below)
    topSpeed: 12, // units per second: the bear never runs faster, however hard the scrolling
    glide: 0.5, // seconds: how long the run coasts after the last push (higher = longer glide)
    friction: 2.7, // units per second, per second of steady friction while coasting, so the glide ends crisply
    queue: 1, // how much push can wait to be delivered, as a share of top speed (less = stops sooner after a flick)
    accel: 24.2, // units per second, per second: how fast a push winds the run up
    maxNotches: 3, // one wheel event counts as at most this many notches (tames trackpad flicks)
    touch: 1.2, // a finger dragging 100 px counts as this many notches
    key: 1.5, // an arrow-key press counts as this many notches (Space 2x, Page Down 3x)
    brake: 5, // units per second, per second: how hard the bear brakes into a stop
    creep: 1.5, // units per second it still makes as it reaches the stop
    settle: 4, // how briskly it eases onto the stop's exact spot once the card opens
  },

  camera: {
    fov: 70,
    near: 0.1,
    far: 500,
    eyeHeight: 1.2, // a bear on all fours
    lookAhead: 9, // how far down the trail the camera looks
    lookDamping: 3.5, // higher = the view turns into bends faster
    rollMax: 4, // degrees: cap on the lean into curves
    rollGain: 8.5, // degrees of lean per unit of turn
    rollAhead: 6, // distance over which the turn is measured
    rollDamping: 2,
    fovKick: 5, // degrees added at a full sprint
    fovDamping: 2.5,
    minHorizontalFov: 62, // on tall, narrow screens the view widens to keep at least this much across...
    maxFov: 92, // ...up to this vertical FOV
  },

  bear: {
    shoulder: [0.48, -0.79, -0.05], // camera space; x is mirrored for the left paw
    armLength: 0.62,
    toeIn: 6, // degrees the paws angle in toward the middle
    restPitch: -4, // degrees: forearm angle at rest (paws just below the frame)
    runPitch: 34, // ...and the middle of its swing while running
    swing: 7, // degrees the forearm tips through the stride (small: the stride runs fore and aft along the ground, not up and down)
    reach: 0.3, // how far the paw travels fore and aft: planted ahead, dragged back under the body
    lift: 0.035, // how far the paw rises as it swings forward (low and quick)
    dragBack: 0.45, // share of that travel spent behind the shoulder (the rest is reaching ahead)
    press: 0.03, // how far it presses down into the ground mid-drag
    grip: 0.35, // how much the paw flattens and grips while dragging
    paddle: 0.04, // how far the paw swings in toward the middle at the top of its reach
    roll: 6, // degrees the forearm rolls through the stride
    stance: 0.6, // share of the stride the paw spends planted, dragging back
    gallopOffset: 0.6, // radians between the two front paws' strides (a gallop; π would be a trot)
    wristLag: 0.3, // radians the wrist trails the arm
    lagStiffness: 60, // the paws' lag behind turns: spring stiffness...
    lagDamping: 0.8, // ...damping (1 = no overshoot)...
    lagPush: 0.05, // ...how hard turning pushes them...
    lagRoll: 1.2, // ...and how much they tilt with it
    flick: 0.55, // radians of wrist flick through the stride
    strideMin: 0.9, // strides per second at a walk...
    strideMax: 1.9, // ...and at a full sprint
    sprintSpeed: 12, // camera speed (units per second) that counts as a full sprint (match config.move.topSpeed)
    paceSpring: 4.5, // how quickly the stride winds up and down (a critically damped spring; lower = more gradual)
    activityPace: 0.22, // pace at which the paws are fully in the running pose
    breathe: 0.012,
    rim: 0.12, // strength of the warm rim light round the paws' edges
    holdPitch: 58, // degrees: forearm angle while holding up the stop card
    holdRoll: 0.45, // radians the paws turn in toward the card's edges
    holdWrist: 0.2, // radians the paws tip up at the wrist while holding
    holdDepth: 1.3, // how far in front of the camera the holding paws sit (further = smaller)
    holdOutset: 44, // px from the card's edge out to the middle of each paw
    holdHeight: 0.8, // where on the card the wrists sit: 0 = its top edge, 1 = its bottom
    waveTime: 1.4, // seconds: the wave the right paw gives when a stop card is closed
    restDrop: 0.6, // on a tall screen (wider view) the resting paws sink this much further, per unit of extra view
    bob: 0.03, // head dip per stride
    sway: 0.025, // side-to-side head sway
  },

  trail: {
    // Control points: [distance from trailhead, lateral offset, height].
    // Bends alternate left / right; A and B are the two tight S-curves.
    points: [
      [0, 0, 0],
      [22, 0, 0.2],
      [49, 9, 1.0],
      [82, -8, 2.0],
      [114, 6.5, 0.8],
      [138, -9, -0.4], // S-curve A
      [162, 8, -1.0],
      [186, -6.5, -0.2],
      [221, 7, 1.6],
      [245, -9, 0.4], // S-curve B
      [269, 9, -0.6],
      [293, -5.5, 0.2],
      [321, 3, 1.6],
      [345, -2.5, 3.0], // the crest: the meadow opens beyond it
      [364, 1.5, 0.8],
      [378, 2.2, -1.1], // the river crossing: the trail dips down to the water and climbs out
      [392, 1.5, 0.3],
      [404, 0, 1.8], // foot of the lookout hill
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
    cellSize: 2, // ground grid spacing: smaller = smoother banks along the water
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

  // Photo detail on the ground (public/textures/): repeats per unit, and how strongly it shows
  ground: {
    scale: 0.32, // forest floor: one repeat about every 3 units
    detail: 0.85,
    trailScale: 0.45,
    trailDetail: 0.75,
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
    clouds: 0.75, // soft painted clouds: 0 = none
    cloudDrift: 0.004,
    radius: 400,
    gradientExponent: 0.55, // lower = top color reaches further down
    sunElevation: 13, // degrees above the horizon
    sunAzimuth: 18, // degrees to the right of the trail's heading
    sunSize: 3.2, // angular radius in degrees
    sunGlow: 0.45,
  },

  // The day passes along the route: `at` is 0 at the trailhead and 1 inside the
  // lookout. Each key names a palette (palette.js), the sun's height in
  // degrees, and how strong the sun and sky light are there.
  timeOfDay: {
    enabled: true,
    keys: [
{ at: 0, palette: 'dawn', elevation: 7, sun: 0.85, hemi: 0.9 },
      { at: 0.25, palette: 'goldenMorning', elevation: 14, sun: 1, hemi: 1 },
      { at: 0.48, palette: 'midday', elevation: 30, sun: 1.05, hemi: 1.05 },
      { at: 0.66, palette: 'goldenMorning', elevation: 15, sun: 1, hemi: 1 },
      { at: 0.86, palette: 'dusk', elevation: 6, sun: 0.9, hemi: 0.85 }, // sunset over the meadow, before the climb
      { at: 1, palette: 'dusk', elevation: 4, sun: 0.8, hemi: 0.8 },
    ],
    grassFollow: 0.85, // how far the unlit grass and flowers take on the light's tint
  },

  ridge: {
    radius: 370, // follows the camera like the sky
    segments: 120,
    near: { height: 46, variation: 30, fade: 0.55 }, // fade = how far its color sits toward the horizon
    far: { height: 78, variation: 44, fade: 0.76 },
  },

  // Real sun shadows (high tier only): one shadow map following the camera (PCF filtered)
  shadows: {
    enabled: true,
    mapSize: 2048,
    radius: 42, // half the width of the shadowed box around the view
    ahead: 26, // the box is centered this far ahead of the camera
    distance: 120, // the shadow camera sits this far back along the sun's direction
    bias: -0.0004,
    normalBias: 0.05,
  },

  light: {
    hemiIntensity: 1.95, // the sky's fill: less of it, so shade reads as shade...
    sunIntensity: 3.1, // ...and more sun
    coolShade: 0.45, // how far the sky fill is pulled toward a cool blue
    coolColor: '#7F97D8',
    wrap: 0.45, // sunlight wraps this far round the dark side: soft value ramps instead of hard terminators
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
    centerU: 0.985, // where on the trail the clearing is centered
    radius: 72,
    wobble: [0.1, 0.06, 0.04], // how irregular the clearing's edge is
    hillHeight: 4.5, // the lookout's low hill
    hillRadius: 38,
    treelineWidth: 60, // depth of the tree ring around the clearing
    // Lone trees, offset from the clearing's center
    loneTrees: [
      { dx: 34, dz: 22, kind: 'pine', scale: 1.5 },
      { dx: -42, dz: -6, kind: 'aspen', scale: 1.35 },
    ],
  },

  // The river: it leaves the lake, runs across the trail just before the lookout
  // hill (crossed on stepping stones), and winds off into the trees on the left.
  // path: [to the right of the trail, along the trail] from the crossing point,
  // starting at the lake's first pool.
  river: {
    distance: 378, // where along the trail it crosses (match the dip in trail.points)
    below: 0.32, // the water sits this far below the trail at the crossing (the lake shares its level; banks are raised to suit)
    width: 5, // across the water
    bankSlope: 0.4, // how steeply the river's banks rise from the water (the ground is only ever lowered)
    path: [
      [11, -1], // out of the lake (it flows right to left across the trail)...
      [0, 0], // ...under the stepping stones...
      [-6, 0],
      [-10.4, -1], // ...then bends back toward the trailhead, left of the trail
      [-12.5, -4.2],
      [-12.5, -9], // the three falls are on this stretch, facing the approach
      [-12.5, -15],
      [-12.5, -20],
      [-14, -24],
      [-17.5, -28], // ...and off into the meadow and trees
      [-23, -31],
      [-32, -33],
    ],
    taper: 0.25, // the last share of its length narrows as it disappears into the trees
    wobble: 1.2, // how ragged its banks are
    stones: { spacing: 1.2, size: [0.95, 1.3], height: 0.3, sway: 0.28 },
  },

  // The waterfall (scene/waterfall.js, layout in meadow.js createFalls): just
  // left of the trail crossing the river tips over a few steps and runs on lower
  waterfall: {
    steps: 3,
    drop: 0.7, // height of each fall
    start: 15, // the first lip: metres downstream of the trail crossing
    run: 5.2, // ...and each next lip this much further (the pools the salmon swim between leaps)
    glance: 0.5, // how far the camera turns toward the falls on the approach
    glanceFrom: 34, // it starts turning this many metres before the crossing...
    glanceTo: 4, // ...and has let go by this many, so the stones are crossed looking ahead
  },
  salmon: {
    swimmers: 22,
    swimSpeed: 1.3, // metres per second upstream
    size: 1.05, // length in metres
    school: 3, // fish travel in little groups of this many
    splash: 0.2, // droplet size at each jump
    leapTime: 0.95, // seconds in the air
    leapHeight: 0.7, // how far above the lip a leap peaks
    makeIt: 0.6, // share of leaps that clear the lip
    catchChance: 0.35, // share of good leaps at the bear's lip it catches
    holdTime: 2.6, // seconds it holds a catch
    bearScale: 1.1,
    // The bears, by where they stand: metres downstream of the last fall, metres
    // across the river (sign picks the bank), wading depth or on the bank, extra
    // turn from facing upstream, size, and how far they lean in to watch.
    // The first one lunges at the leapers.
    // The bear fishing at the foot of the falls: metres downstream of the last
    // one and across the river, how deep it wades, its extra turn from facing
    // upstream, size, and how far it leans in to watch. (The two wandering
    // bears, one below the falls and one above, are in config.bears.roam.)
    bears: [{ downstream: 2.2, across: 0.7, wade: 0.5, turn: -0.2, scale: 1, lean: 0.14 }],
    awake: 140, // only animated within this distance of the camera
  },

  // The water's look (scene/water.js); live in ?debug → Water
  water: {
    flowSpeed: 1.2, // how fast the river's current runs downstream (negative runs it upstream)
    flowAngle: 30, // degrees: which way the lake's surface drifts
    rippleScale: 1, // bigger = finer ripples and current lines
    foamIntensity: 0.9,
    baseColor: '#4E6E86', // muted slate blue
    highlightColor: '#F4C29F', // warm light on the ripple crests
    skyColor: '#FFE0B5', // what the water reflects at grazing angles (mixed with the live horizon)
    follow: 0.5, // how far the highlight and reflection follow the time of day's sun and horizon
    glow: 0.1, // the water's own glow, so it reads as lit water
  },

  // The lake beside the lookout: it wraps from the right of the tower round
  // behind it, so from the cab the tower looks out over water
  lake: {
    // Pools merged into one shoreline, each [right of the tower, toward the trail, radius]
    pools: [
      [30, 34, 17], // beside the last stretch of trail, so it shows on the way up
      [38, 4, 22],
      [24, -34, 27],
      [-14, -52, 25],
      [-38, -26, 23], // ...and round the far side: the tower stands on a point
    ],
    blend: 12, // how softly the pools run into each other
    wobble: 7, // how ragged the shoreline is
    towerClear: 12, // the water stays this far from the tower...
    trailClear: 9, // ...and from the trail
    depth: 2.6,
    bank: 5, // the ground slopes down to the water over this distance
    margin: 1.5, // trees, rocks and grass stay this far back from the water
    cell: 1.5, // size of the water's facets (smaller = a smoother edge against the banks)
    shoreGrass: 0.35, // meadow grass shrinks to this height at the water's edge, to open the view
    reeds: 1300, // high-tier count, along the shore
    lilyPads: 70,
  },

  trees: {
    corridor: 3.6, // no trunks closer than this to the trail center (true distance)
    spread: 70, // trees reach this far out from the corridor
    falloff: 2.2, // higher = more of them crowd the trail
    ringShare: 0.3, // share of the tree budget spent on the meadow's treeline
    ringAspens: 0.2,
    variants: 3, // distinct geometries per species
    // The downloaded trees (public/models/woods.glb), used near the trail on the medium and high tiers
    models: {
      reach: 38, // trees closer than this to the trail are models; further out, the code-built ones
      ringDepth: 18, // ...and the meadow's treeline is models this deep from its inner edge
      pines: ['Pine_4', 'Pine_2', 'Pine_5'],
      aspens: ['BirchTree_1', 'BirchTree_2', 'BirchTree_3', 'BirchTree_4', 'BirchTree_5'],
      leafy: ['CommonTree_2', 'CommonTree_4'],
      autumn: ['CommonTree_Autumn_2'],
      leafyShare: 0.08, // share of near pines that are leafy trees instead
      autumnShare: 0.05, // ...and of near trees that are autumn trees
      leafyHeight: [8, 12],
      autumnHeight: [6, 9],
      brightness: 1, // instance color multiplier for the model trees
      chunk: 48, // tile size
    },
    shadowOpacity: 0.42,
    pine: {
      heightMin: 11,
      heightMax: 16,
      trunkMin: 0.28,
      trunkMax: 0.42,
      tiers: 4, // sometimes one more
      crownMin: 0.36, // boughs start this far up the trunk (fraction of height)
      crownMax: 0.48,
      canopyLift: 0.8, // how much the boughs' soft normals tip up toward the sky (more = brighter tops)
      nearThin: 0.45, // share of pines kept right beside the trail, so their boughs don't roof it over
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
      blobs: 7, // canopy clusters (sometimes one more)
      blobSize: 1.2, // ...fewer, bigger ones read as softer masses
      canopyLow: 0.45, // the canopy starts between these fractions of the height, tree to tree
      canopyHigh: 0.72,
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
    rocks: 240,
    boulders: 26, // in the meadow
    logs: 50,
    stumps: 64,
    snags: 42,
    nearLogs: 70, // short logs just off the trail
    nearStumps: 80, // low stumps just off the trail
    litter: 7000, // fallen leaves
    litterColors: ['#8A5A2B', '#B0813A', '#6E4A26', '#9C4F25', '#A99A45'],
    rockModels: ['Environment_Rock_4', 'Resource_Rock_1', 'Resource_Rock_2', 'Rock_Medium_3', 'Rock_Moss_3'],
    logModels: ['WoodLog'],
  },

  // Downloaded ground cover (scene/foliage.js addModelCover), medium and high tiers. High-tier counts.
  cover: {
    ferns: 2600,
    fernModels: ['fern_02_a', 'fern_02_b', 'fern_02_c', 'fern_02_d'],
    fernSize: [2.2, 3.6], // scale on the models (about 0.4 tall as they come)
    bushes: 700,
    bushModels: ['Bush', 'Bush_Flowers', 'Plant_1', 'Plant_2', 'Plant_Flowers'],
    bushSize: [0.8, 1.8],
    bushTint: 0.68, // the bush models are a vivid lime: tone them toward the forest
    clumps: 2200, // tall and dry grass clumps along the trail's edges
    tallModels: ['Grass_Common_Tall'],
    dryModels: ['Grass_Wispy_Short'],
    clumpSize: [0.28, 0.6],
    tallTint: 0.72, // the tall grass model is a vivid green: tone it toward the field
    branches: 380,
    branchModels: ['dry_branches_medium_01_a', 'dry_branches_medium_01_b', 'dry_branches_medium_01_c'],
    branchSize: [1.8, 3.2],
    saplings: 520, // young pines and birches at eye level between the big trees
    saplingHeight: [1.4, 4.2],
    chunk: 44, // tile size for all of the cover
  },

  // Soft undergrowth and meadow cover (high-tier counts)
  foliage: {
    grass: 9200, // clumps along the trail's edges
    ferns: 1060,
    shrubs: 400,
    flowers: 500, // small wildflower clusters in the forest
    meadowGrass: 23000, // waist-high tufts across the clearing
    meadowGrassHeight: 1.0,
    flowerPatches: 34,
    flowersPerPatch: 44,
    brightness: 0.82, // grass is unlit, so this matches it to the lit ground
  },

  // The grass (scene/grass.js): high-tier tuft counts, scaled per tier by quality.density
  grass: {
    tuft: { blades: 10, segments: 4, radius: 0.3, width: 0.036, lean: 0.5 },
    forest: 46000, // tufts beside the trail through the forest...
    reach: 24, // ...out to this far from it
    falloff: 1.7, // higher = more of them crowd the trail
    underPines: 0.38, // share kept under the pines (the aspens get them all)
    heightMin: 0.32,
    heightMax: 0.72,
    meadowNear: 17000, // meadow tufts near the trail...
    meadowFar: 15000, // ...and across the clearing
    meadowMin: 0.75,
    meadowMax: 1.2,
    rootDark: 0.68, // root color, as a share of the palette's grass color
    tipBright: 1.2, // tip color, as a share of the palette's grass tip color
    sheen: 0.35, // how much brighter the blades flash as a gust bows them
    gust: 2.4, // how hard the gusts push, on top of the steady lean
    chunk: 28, // tile size: tiles behind the camera or deep in the fog aren't drawn
  },

  wind: {
    strength: 0.09, // how far grass tips swing
    speed: 1,
  },

  // The berry bushes just past the river crossing, left of the trail (scene/props/berryBush.js)
  berries: {
    bushes: [
      { distance: 386.5, offset: -4.6, size: 1.9 }, // [metres down the trail, metres from it (negative = left), height]
      { distance: 388.5, offset: -6, size: 1.35 },
      { distance: 384.5, offset: -6.4, size: 1.1 },
    ],
    clumps: 74, // leaf clumps per bush...
    leaves: 11, // ...and leaves in each
    bunches: 11, // bunches of fruit
    tracks: { from: 380, to: 387, steps: 14, veer: 2.9 }, // bear prints up the trail, turning off to the bushes
    leafDeep: '#8C9A2E',
    leafLight: '#EEEC72',
    wood: '#8A7442',
    fruit: '#D2341C',
    fruitLight: '#F08A2C',
  },

  // Looking around on the trail: the mouse toward a side of the window turns the
  // view that way; on a touch screen a sideways drag does
  look: {
    yaw: 55, // degrees at the window's edge
    deadZone: 0.22, // the middle share of the half-width that doesn't turn
    dragMax: 110, // degrees a drag can turn the view on the trail
    damping: 4,
  },

  // Little camp scenes beside the trail (scene/props/camps.js)
  camps: {
    spots: [[183, -3.8], [263, 3.8]], // [metres down the trail, metres to the side]
    tin: '#A9B4B8',
    rod: '#7A4E2C',
    cork: '#C79A62',
    line: '#D8D2C0',
    float: '#C9452E',
    char: '#231A14',
  },

  // Low mist banks between the trees (scene/mist.js); high-tier count
  mist: {
    count: 140,
    minDist: 5, // from the trail's center...
    maxDist: 45, // ...out into the trees
    width: [10, 22],
    lift: -0.6, // banks start a little below the ground, so their lower edge melts into it
    opacity: 0.32,
    midday: 0.35, // share of that left at midday (thickest at dawn and dusk)
    dawnUntil: 0.3, // share of the route that still counts as dawn...
    duskFrom: 0.75, // ...and from where dusk sets in
    near: 4, // banks fade out as the camera comes this close
    far: 120,
  },

  shafts: {
    count: 24, // light shafts along the forested part of the trail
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
    trailheadDust: 0.9, // extra dust glow at the welcome card: opacity and size, as a fraction on top
    leafSize: 0.13,
    rush: 5, // extra drift past the camera at a full sprint
    guide: 1.7, // leaves drift this fast up the trail, toward the next stop (units per second)
  },

  // Small birds that burst from the grass as you come near (scene/birds.js)
  birds: {
    spots: [[62, 2.8], [128, -3], [236, 2.6], [322, -2.8], [347, 3], [393, 3.2]], // [metres down the trail, metres to the side]
    perFlock: 7,
    startle: 11, // they take off when you're this close...
    settle: 45, // ...and hide again once you're this far
    flight: 3.2, // seconds in the air before they're gone
    color: '#3A2C22',
  },

  // Ambient sound (off until the visitor turns it on). Each number is a loudness.
  sound: {
    volume: 0.75, // overall
    wind: 0.42,
    rustle: 0.07, // leaves and grass while running
    birds: 0.045,
    crickets: 0.012, // toward dusk
    steps: 0.5, // footfalls
    river: 0.42, // the river, at the crossing
    falls: 0.9, // the waterfall, up close
    splash: 0.5,
    bubbles: 0.11, // the river's gurgles
    bubbleRate: 16, // ...this many a second, up close // paws over the water
    chime: 0.18, // arriving at a stop
    radio: 0.25, // the lookout's radio
  },

  post: {
    enabled: true,
    grain: 0.05,
    vignette: 0.32,
    // Color grade: shadows pulled cool, highlights warmed, contrast eased a little
    shadowTint: '#3D4F92',
    highlightTint: '#FFD89A',
    split: 0.15,
    contrast: 0.97,
  },

  stops: {
    sideOffset: 3.4, // how far off the trail center a stop prop stands
    seenFrom: 16, // plants are cleared so each checkpoint's sign shows from this far back
    stackBefore: 14, // a stone stack stands this far before each checkpoint...
    stackOffset: 1.95, // ...this far from the trail's center...
    stackSize: 1.9, // ...at this scale
    ahead: 10, // props stand this far past their stop so the camera faces them
    lookoutDistance: 20, // tower stands this far past the end of the trail
    slowZone: 18, // the camera turns toward a stop's prop over this distance; a stop re-arms once the bear is this far clear
    openRange: 1.5, // the stop card opens within this distance of a stop
    welcomeRearm: 2, // the welcome card comes back after even a short run out (keep above openRange)
    lookStrength: 0.65, // how far the camera turns toward the stop's prop
    lookRelease: 6, // it lets go over this distance past the stop
    holdDamping: 5, // how briskly the card and paws rise and drop
    welcome: { width: 3.8, height: 2.5, postHeight: 3.3, ahead: 6.5 }, // the trailhead board: the welcome and a notice about Rohan
    marker: { width: 1.15, height: 0.85, postHeight: 2 },
    // The special stop (prop: 'tree' in stops.js): a bear has chased a squirrel up a pine
    tree: {
      scale: 0.9,
      trunk: 0.42, // roughly the trunk's radius where the board hangs
      boardHeight: 1.0, // low, so the bear's paws and face show above it
      rear: 1.12, // radians the bear is tipped up onto its hind legs
      bearSide: 1.22, // how far to the side of the trunk it stands
      bearScale: 0.95,
      branchHeight: 2.6, // the squirrel's branch
      squirrelScale: 1.5, // bigger than life, so it reads from the trail
      lookHeight: 2.6,
    },
  },

  // Background bears: each walks its own loop beside the trail (u = where along
  // the trail, offset = how far to the right of it, negative = left)
  bears: {
    speed: 1.1, // units per second at an amble
    stride: 1.5, // ground covered per walk cycle
    restRate: 0.22, // how often they stop to stand
    notice: 17, // they stop and watch a visitor who comes this close
    roam: [
      { u: 0.44, offset: -15, radius: 5.5, scale: 1, turn: 1, clear: true }, // in the aspen grove
      // By the waterfall: one on the far bank below it, one above it by the berry bush
      // (distance = metres down the trail, offset = negative is left of it)
      { distance: 373, offset: -16.5, radius: 1.8, scale: 1.05, turn: 1, clear: true },
      { distance: 389, offset: -10.5, radius: 2.8, scale: 1.1, turn: -1, clear: true },
    ],
  },

  // The fire lookout at the trail's end. Sizes are in the tower's own space:
  // y = 0 at its base, +z facing back down the trail.
  lookout: {
    floorHeight: 8.5, // cab floor above the ground
    cabHalf: 2.7, // half the cab's width
    catwalk: 1.25, // width of the deck around the cab; the stairs wrap the tower in the same strip
    stairWidth: 1.1,
    footReach: 1.6, // the first flight starts this far out in front of the tower
    wallHeight: 2.7,
    sill: 0.95, // windows run from here...
    lintel: 2.2, // ...up to here
    roofRise: 1.9,
    roofOverhang: 0.9,
    legTop: 2.35, // half-spacing of the stilts under the cab...
    legBase: 2.6, // ...and at the ground
    railHeight: 0.95,
    clearRadius: 6, // nothing is planted this close to the tower
    shadow: 6.2,
    // The climb
    climbSpeed: 0.4, // fraction of full speed on the stairs
    lookAhead: 3.2, // the camera looks this far ahead on the stairs (shorter than on the trail)
    eyeHeight: 1.75, // inside the cab the bear stands up
    standUp: 3.2, // ...over this last stretch of the climb
    stand: [0, 0.75], // where the bear ends up inside the cab (x, z)
    standNarrow: [0, 2.4], // ...further back on a narrow screen, so the whole poster wall fits
    gazeAt: 4.5, // the view settles on the poster wall over this last stretch
    // Inside
    lamp: 9, // lantern light intensity
    lampReach: 11,
    binocularFov: 14, // the view through the binoculars
    glass: 0.1, // window pane opacity
    poster: { width: 0.5, height: 0.68 },
    lookYaw: 14, // degrees the mouse's position turns the view inside the cab
    lookPitch: 6,
    dragTurn: 2.4, // radians turned by dragging across the whole window
    lookDamping: 4,
  },

  map: {
    lateral: 2.6, // the trail's bends are exaggerated this much on the paper map
    doodles: 34, // little trees drawn beside the mapped trail
    fade: 0.22, // seconds: paper fade when the map jumps the bear to a stop
  },

  // post: run the film-grain pass; samples: its antialiasing (0 = none)
  quality: {
    high: { pixelRatio: 2, trees: 3000, density: 1, post: true, samples: 4 },
    medium: { pixelRatio: 1.5, trees: 1800, density: 0.6, post: true, samples: 2 },
    low: { pixelRatio: 1, trees: 1000, density: 0.35, post: false, samples: 0 },
  },

  // If frames run slow anyway, the resolution steps down until they don't
  governor: {
    slowFrame: 40, // ms: a frame slower than this counts against the device (25 fps). Above 33 ms on purpose: a browser capped at
    // 30 fps (Chrome's Energy Saver on battery, low-power modes) runs every frame at 33 ms with the GPU idle, and isn't struggling
    patience: 2.5, // seconds of mostly slow frames before stepping down
    step: 0.25, // how much pixel ratio each step gives up
    minPixelRatio: 0.75, // the floor on medium and low...
    minPixelRatioHigh: 1, // ...and on the high tier, which never drops below the screen's own pixels
  },

  // prefers-reduced-motion: no bob, kick or roll, and stops are cross-faded between instead of run
  reducedMotion: {
    fade: 0.5, // seconds for the cross-fade between stops
  },
};
