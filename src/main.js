import * as THREE from 'three';
import '@fontsource/alfa-slab-one';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './ui/styles.css';

import { config } from './config.js';
import { stops as allStops } from './content/stops.js';
import { detectQuality, prefersReducedMotion } from './utils/quality.js';
import { clamp, lerp, smoothstep } from './utils/random.js';
import { palettes } from './scene/palette.js';
import { createRenderer } from './scene/renderer.js';
import { createSky } from './scene/sky.js';
import { createMeadowShape, createMeadowCover } from './scene/meadow.js';
import { createLake } from './scene/lake.js';
import { wrapLighting } from './scene/textures.js';
import { createTerrain, createTrailRibbon, createRidgeline } from './scene/terrain.js';
import { createForest } from './scene/trees/scatter.js';
import { createUndergrowth } from './scene/undergrowth.js';
import { bearClearings, createBears } from './scene/bears.js';
import { createFoliage, updateWind } from './scene/foliage.js';
import { createGrass } from './scene/grass.js';
import { cullChunks, fogReach } from './scene/chunks.js';
import { loadAssets } from './scene/assets.js';
import { createMist } from './scene/mist.js';
import { createWaterfall } from './scene/waterfall.js';
import { createSalmonRun } from './scene/salmon.js';
import { createBirds } from './scene/birds.js';
import { berryClearings, createBerryBushes } from './scene/props/berryBush.js';
import { createLightShafts } from './scene/lightShafts.js';
import { createParticles } from './scene/particles.js';
import { createPostFx } from './scene/postfx.js';
import { createTimeOfDay } from './scene/timeOfDay.js';
import { createStops, layoutStops } from './scene/props/checkpoint.js';
import { createLookoutAscent } from './scene/props/lookout.js';
import { createTrail } from './camera/trailPath.js';
import { createRoute } from './camera/route.js';
import { createCameraRig } from './camera/cameraRig.js';
import { createStopEasing } from './camera/stopEasing.js';
import { createStopCard, isReady } from './ui/stopCard.js';
import { createQuickLinks } from './ui/quickLinks.js';
import { createLookoutThings } from './ui/lookoutThings.js';
import { createSasquatch } from './scene/props/sasquatch.js';
import { campClearings, createCamps } from './scene/props/camps.js';
import { createLogbook } from './ui/logbook.js';
import { createTrailMap } from './ui/trailMap.js';
import { createLookoutLinks } from './ui/lookoutLinks.js';
import { createStepper } from './ui/stepper.js';
import { createSoundToggle } from './ui/soundToggle.js';
import { createAmbience } from './audio/ambience.js';
import { createMovement } from './scroll/movement.js';
import { createPaws } from './bear/paws.js';
import { createGait } from './bear/gait.js';

// Links without a real address yet (href 'TODO') are left out everywhere:
// visitors never see a placeholder
const stops = allStops.map((stop) => (stop.links ? { ...stop, links: stop.links.filter(isReady) } : stop));

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const tier = detectQuality();
const quality = config.quality[tier];
const palette = palettes[config.palette];
// Before any material compiles: sunlight wraps softly round every lit surface
wrapLighting(config.light.wrap);
config.post.enabled &&= quality.post;

// Reduced motion: no head bob, FOV kick or roll, and the run itself is
// replaced by cross-fades from stop to stop (see travelTo and the stepper)
const reduced = prefersReducedMotion();
if (reduced) {
  Object.assign(config.bear, { bob: 0, sway: 0 });
  Object.assign(config.camera, { fovKick: 0, rollMax: 0 });
  document.documentElement.classList.add('reduced-motion');
}

// --- World ---
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(palette.horizon, config.fog.density);

const sky = createSky(palette);
const ridge = createRidgeline(palette);
scene.add(sky.mesh, ridge.group);

const hemiLight = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, config.light.hemiIntensity);
const sunLight = new THREE.DirectionalLight(palette.sunLight, config.light.sunIntensity);
sunLight.position.copy(sky.sunDirection);
scene.add(hemiLight, sunLight);

// The downloaded models (public/models/woods.glb). The low tier keeps the
// code-built forest, and if the file can't load the woods still draw without it.
const assets = tier === 'low' ? null : await loadAssets().catch((error) => (console.warn('models unavailable', error), null));
// Real sun shadows: the top tier only (the others ground things with blob shadows)
const shadows = tier === 'high' && config.shadows.enabled;

// Everything that places things in the world shares this
const trail = createTrail();
const meadow = createMeadowShape(trail);
const terrain = createTerrain(trail, meadow, palette);
const stopLayout = layoutStops(stops, trail, meadow);
// The route is the trail plus the climb into the lookout. Stops keep their t
// in stops.js; the lookout's stop sits at the very end of the route, in the cab.
const endIndex = stops.findIndex((stop) => stop.type === 'end');
const ascent = createLookoutAscent(trail, terrain, stopLayout.spots[endIndex]);
const route = createRoute(trail, ascent);
const journey = stops.map((stop) => (stop.type === 'end' ? { ...stop, t: route.max } : stop));
const world = { trail, meadow, terrain, palette, ascent, assets, shadows, keepClear: [...stopLayout.keepClear, ...bearClearings(trail), ...berryClearings(trail), ...campClearings(trail)], lowSpots: campClearings(trail) };

const forest = createForest(world, tier);
const undergrowth = createUndergrowth(world, tier);
const stopProps = createStops(stops, world, stopLayout);
const shafts = createLightShafts(world, sky, tier);
const particles = createParticles(world, tier);
const bears = createBears(world, { still: prefersReducedMotion() });
const lake = createLake(world, tier);
const mist = createMist(world, tier);
const waterfall = createWaterfall(world);
const salmon = createSalmonRun(world);
const birds = createBirds(world, { still: reduced });
const sasquatch = createSasquatch(world, stopLayout.spots[endIndex], { still: reduced });
scene.add(
  terrain.mesh,
  createTrailRibbon(trail, terrain, palette),
  forest.group,
  undergrowth,
  createFoliage(world, tier),
  createGrass(world, tier).group,
  createMeadowCover(world, tier),
  lake.group,
  waterfall.group,
  salmon.group,
  birds.group,
  sasquatch.group,
  createBerryBushes(world),
  createCamps(world),
  stopProps.group,
  bears.group,
  shafts.mesh,
  particles.group,
  mist.mesh,
);

const timeOfDay = createTimeOfDay({ scene, sky, ridge, hemiLight, sunLight, shafts, particles });

// --- Camera, renderer, scroll ---
const rig = createCameraRig(route);

// The bear: paws ride on the camera, so the camera has to be in the scene
const paws = createPaws(palette);
const gait = createGait(paws.paws);
rig.camera.add(paws.group);
scene.add(rig.camera);
const renderer = createRenderer(document.getElementById('scene'), rig.camera, tier);
if (shadows) {
  const S = config.shadows;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(S.mapSize, S.mapSize);
  Object.assign(sunLight.shadow.camera, { left: -S.radius, right: S.radius, top: S.radius, bottom: -S.radius, near: 1, far: S.distance * 2 });
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.bias = S.bias;
  sunLight.shadow.normalBias = S.normalBias;
  scene.add(sunLight.target);
  // Props, rocks and the bears cast shadows too (the trees set their own)
  for (const object of [stopProps.group, bears.group, undergrowth]) object.traverse((o) => o.isMesh && (o.castShadow = true));
}
renderer.info.autoReset = false; // reset by hand so a frame's draw calls (all passes) can be read after it
const postfx = quality.post ? createPostFx(renderer, scene, rig.camera, quality.samples) : null;
const easing = createStopEasing(journey, route);
const scroll = createMovement({
  route,
  speedAt: route.speedAt, // slower on the stair
  nextStop: (u, direction) => distanceToNextStop(u, direction),
  onHome: () => travelTo(0),
  onEnd: () => travelTo(route.max),
});
const ui = document.getElementById('ui');
const visited = new Set(); // the stops whose cards have been seen: stamped on the card and the map
const card = createStopCard(ui, journey, {
  visited,
  onClose: () => closeCard(),
  // With reduced motion the card's button is how you move on: it fades to the next stop
  onGo: () => (reduced && openStop >= 0 && openStop < journey.length - 1 ? travelTo(journey[openStop + 1].t) : closeCard()),
  goText: (stop) => (reduced && stop.type !== 'end' ? 'Next stop' : null),
  // Without the run, "scroll" means nothing: point at the buttons instead
  hintText: (stop) => (reduced && stop.hint ? "Use Next stop to walk the trail, or open the ranger's logbook to read the whole journey at once." : null),
  // The quick read: the whole journey on one page
  onLogbook: () => logbook.open(),
});
const stepper = reduced
  ? createStepper(ui, { onStep: (direction) => travelTo(journey[clamp(nearestStop + direction, 0, journey.length - 1)].t) })
  : null;
let nearestStop = 0;
const map = createTrailMap(ui, journey, route, stopLayout.spots[endIndex], { onJump: (index) => travelTo(journey[index].t) });
// The ranger's logbook holds the page still while it's open, and its stop
// buttons run you there behind the map's paper fade
const logbook = createLogbook(ui, journey, {
  onGo: (index) => travelTo(journey[index].t),
  onOpen: () => {
    closeCard(false);
    scroll.lock(scroll.progress);
  },
  onClose: (going) => {
    scroll.unlock();
    // Shutting the logbook back at the trailhead returns to the welcome card
    const home = journey.findIndex((s) => s.type === 'welcome');
    if (!going && Math.abs(progress - journey[home].t) * trail.length < config.stops.welcomeRearm) armed[home] = true;
  },
});
createQuickLinks(ui, journey);
const links = createLookoutLinks(ui, stopProps.posters, rig.camera, { onFocus: () => (pointer.drag = 0) });
const ambience = createAmbience();
const things = createLookoutThings(ui, stopProps.things, rig.camera, {
  radio: () => ambience.radio(),
  map: () => map.expand(),
});

// How near the river and the falls are to the ear, and which side they're on
const heard = { river: { near: 0, pan: 0 }, falls: { near: 0, pan: 0 }, wading: false };
const falls = meadow.lake.falls;
const fallsAt = falls.at(falls.lips[1]);
const riverAt = falls.at(meadow.lake.river.crossS);
const ear = new THREE.Vector3();
const fourth = journey.filter((s) => s.type === 'checkpoint')[3];
function hear(out, at, reach) {
  const dx = at.x - rig.camera.position.x;
  const dz = at.z - rig.camera.position.z;
  const d = Math.hypot(dx, dz);
  out.near = (1 - smoothstep(2, reach, d)) ** 1.5;
  ear.setFromMatrixColumn(rig.camera.matrixWorld, 0); // the camera's right
  out.pan = d > 0.1 ? clamp((dx * ear.x + dz * ear.z) / d, -1, 1) * 0.7 : 0;
}
createSoundToggle(ui, { onChange: (on) => ambience.setOn(on) });
// Tab through the corner controls the way they read: the map (top left), then the logbook and sound (top right)
ui.prepend(...['.trail-map', '.logbook-toggle', '.sound-toggle'].map((s) => ui.querySelector(s)).filter(Boolean));
const fade = document.createElement('div');
fade.className = 'jump-fade';
const fadeTime = reduced ? config.reducedMotion.fade : config.map.fade;
fade.style.setProperty('--fade', `${fadeTime}s`);
ui.append(fade);
const look = { point: stopProps.targets[0], weight: 0 };
const around = { yaw: 0, pitch: 0 }; // looking about inside the cab
const pointer = { x: 0, y: 0, drag: 0, last: null, on: true };
let hold = 0; // 0..1: how far up the stop card and the paws holding it are
const grip = { x: 0.4, y: -0.3 }; // where the paws hold the card, in camera space
let progress = 0; // where the camera is on the route (0..1 the trail, on to route.max up the lookout), after stop easing

// --- Stop cards: arriving at a stop opens its card and locks scrolling until it's closed ---
const armed = journey.map(() => true); // a stop re-arms once the bear has run well clear of it
let openStop = -1;
let cardsOn = true;
let lastStop = -1;
let lastSide = 0;
let jumped = true; // the camera just teleported: that distance isn't running

function openCard(index) {
  openStop = index;
  armed[index] = false;
  visited.add(index);
  card.open(index);
  ambience.chime();
  scroll.lock(journey[index].t); // settle exactly on the stop
}

// wave: the visitor closed it themselves, so the bear waves the stop goodbye
function closeCard(wave = true) {
  if (openStop < 0) return;
  openStop = -1;
  card.close();
  scroll.unlock();
  if (wave === true && !reduced) gait.wave();
}

// How far the bear has to run to the next stop that will open its card, in
// the direction it's running: the run brakes so it comes to rest there
function distanceToNextStop(u, direction) {
  if (!cardsOn || reduced) return Infinity;
  let best = Infinity;
  journey.forEach((s, i) => {
    if (!armed[i]) return;
    const d = (s.t - u) * trail.length * direction;
    if (d > -0.01 && d < best) best = d;
  });
  return best;
}

function updateStopCard(stop, dt) {
  journey.forEach((s, i) => {
    const clear = s.type === 'welcome' ? config.stops.welcomeRearm : config.stops.slowZone;
    if (Math.abs(progress - s.t) * trail.length > clear) armed[i] = true;
  });

  // Arrived = within reach of the stop, or ran clean through it since the last frame
  const side = Math.sign(stop.distance);
  const ranThrough = stop.index === lastStop && side !== 0 && lastSide !== 0 && side !== lastSide;
  const arrived = Math.abs(stop.distance) < config.stops.openRange || ranThrough;
  lastStop = stop.index;
  lastSide = side;
  if (cardsOn && openStop < 0 && armed[stop.index] && arrived) openCard(stop.index);

  hold += ((openStop >= 0 ? 1 : 0) - hold) * (1 - Math.exp(-config.stops.holdDamping * dt));
  card.update(hold);
}

// Jump straight to a point on the route, without the camera sweeping there
function jumpTo(u) {
  closeCard(false);
  lastStop = -1; // a jump over a stop isn't running through it
  jumped = true;
  scroll.jumpTo(u);
  rig.snap();
}

// The map's jump: the same cut, hidden behind a quick paper fade
let travelling = 0;
function travelTo(u) {
  clearTimeout(travelling);
  fade.classList.add('is-on');
  travelling = setTimeout(() => {
    jumpTo(u);
    fade.classList.remove('is-on');
  }, fadeTime * 1000);
}

// Inside the cab the pointer turns the bear's head: a little by where the
// mouse is, and all the way round by dragging sideways (mouse or finger)
const ON_UI = '.stop-card, .trail-map, .lookout-link, .lookout-thing, .lil-gui, .logbook, .quick-links, button, a';
const overUi = (event) => event.target instanceof Element && Boolean(event.target.closest(ON_UI));
document.documentElement.addEventListener('mouseleave', () => (pointer.x = pointer.y = 0));
window.addEventListener('pointermove', (event) => {
  if (!pointer.on) return;
  if (event.pointerType === 'mouse') {
    // Reaching for a button doesn't turn the view
    pointer.x = overUi(event) ? 0 : (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  }
  if (pointer.last !== null) {
    // No stop in the cab: it turns right round, as many times as you like
    const limit = route.inside(progress) > 0.5 ? Infinity : THREE.MathUtils.degToRad(config.look.dragMax);
    const turned = ((event.clientX - pointer.last) / window.innerWidth) * config.lookout.dragTurn;
    pointer.drag = clamp(pointer.drag + turned, -limit, limit);
    pointer.last = event.clientX;
  }
});
window.addEventListener('pointerdown', (event) => {
  // On the trail a mouse already looks by where it is, so only a finger drags
  const drags = event.pointerType !== 'mouse' || route.inside(progress) > 0.5;
  if (pointer.on && !reduced && !overUi(event) && drags) pointer.last = event.clientX;
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (pointer.last = null));

if (reduced) scroll.freeze();
if (debug) setupDebug();
if (debug || import.meta.env.DEV) {
  // Hooks for scripts/screenshots.mjs
  window.__woods = { ready: true, tier, reduced, jumpTo, config, closeCard, end: route.max, trailLength: trail.length, renderer, scene, sunLight, world, map, ambience, wave: () => gait.wave(),
    // Stills are taken looking straight ahead, wherever the real mouse happens to be
    setLookAround: (on) => {
      pointer.on = on;
      pointer.x = pointer.y = pointer.drag = 0;
    },
    setCards: (on) => {
      cardsOn = on;
      if (!on) closeCard(false);
    },
    state: () => ({ progress, speed: scroll.speed, pace: gait.pace, y: rig.camera.position.y }), holdPace: (pace, phase) => {
    gait.forcedPace = pace;
    gait.forcedPhase = phase ?? null;
  }, info: () => ({ ...renderer.info.render }),
    // A free camera for looking at the scene from anywhere: [x, y, z, lookX, lookY, lookZ], or null
    peek: (view) => (peek = view),
    // A scripted run: put the bear at u this frame, as if it ran there
    place: (u) => scroll.place(u),
    // Which way the view faces, in degrees (+ = left of straight down -z)
    camera: () => Math.round(THREE.MathUtils.radToDeg(rig.camera.rotation.clone().reorder('YXZ').y)) };
}

// The shadow map covers a box around the view: centered a little ahead of the
// camera and moved in whole shadow texels, so the shadows don't shimmer as it follows
const sunAim = new THREE.Vector3();
const sunAhead = new THREE.Vector3();
function followSun() {
  const S = config.shadows;
  const texel = (S.radius * 2) / S.mapSize;
  rig.camera.getWorldDirection(sunAhead).setY(0).normalize();
  sunAim.copy(rig.camera.position).addScaledVector(sunAhead, S.ahead);
  sunAim.set(Math.round(sunAim.x / texel) * texel, Math.round(sunAim.y / texel) * texel, Math.round(sunAim.z / texel) * texel);
  sunLight.target.position.copy(sunAim);
  sunLight.position.copy(sky.sunDirection).normalize().multiplyScalar(S.distance).add(sunAim);
}

let peek = null;
const heading = new THREE.Vector3();
const facing = new THREE.Vector3();
let lastYaw = 0;
let turnRate = 0;

// --- The one render loop ---
let last = performance.now();
let previousFrame = last;
let time = 0;
let frames = 0;
// Phones run at 30 frames a second: half the battery and heat, and the run is slow enough for it
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
renderer.setAnimationLoop((now) => {
  if (phone && now - last < 1000 / config.phoneFps - 4) return;
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  time += dt;

  // The run: scrolling pushes the bear, and it glides to a stop (scroll/movement.js)
  const previous = progress;
  scroll.update(dt);
  progress = scroll.progress;
  // Run speed is how fast the camera is really moving, so the paws always match the ground
  const moved = jumped ? 0 : Math.abs(progress - previous) * trail.length;
  const speed = reduced ? 0 : Math.min(1, moved / Math.max(dt, 1e-3) / config.bear.sprintSpeed);
  jumped = false;
  renderer.userData.watch((now - previousFrame) / 1000);
  previousFrame = now;

  // The nearest stop: turn the gaze to its prop, and open its card on arrival
  const stop = easing.at(progress);
  nearestStop = stop.index;
  stepper?.update(nearestStop, journey.length);
  look.point = stopProps.targets[stop.index];
  // A checkpoint gets a glance on the way past; the lookout's poster wall gets the whole view
  look.weight =
    stop.index === endIndex
      ? smoothstep(config.lookout.gazeAt, 0.6, route.remaining(progress))
      : stop.look * config.stops.lookStrength;
  // Coming down to the river, the bear looks over at the waterfall, then faces ahead for the stones
  const W = config.waterfall;
  const short = (meadow.lake.river.u - progress) * trail.length; // metres still to the crossing
  const glance = W.glance * smoothstep(W.glanceTo, W.glanceTo + 8, short) * (1 - smoothstep(W.glanceFrom - 10, W.glanceFrom, short));
  if (glance > look.weight) {
    look.point = waterfall.target;
    look.weight = glance;
  }
  updateStopCard(stop, dt);

  // In the cab: look around with the pointer, and the posters become links
  const inside = route.inside(progress);
  const free = inside * (1 - hold); // the view stays put while a card is up
  const L = config.lookout;
  const settle = 1 - Math.exp(-L.lookDamping * dt);
  // On the trail the middle of the window looks straight ahead; toward a side the view turns that way
  const dead = config.look.deadZone;
  const side = reduced ? 0 : Math.sign(pointer.x) * Math.max(0, Math.abs(pointer.x) - dead) / (1 - dead);
  if (inside < 0.5 && pointer.last === null) pointer.drag = 0; // letting go of a drag faces forward again
  const turnTo = lerp(config.look.yaw * side, L.lookYaw * pointer.x, inside);
  // A whole turn looks the same as none, so take it off both (no unwinding later)
  if (Math.abs(pointer.drag) > Math.PI) {
    const whole = Math.sign(pointer.drag) * Math.PI * 2;
    pointer.drag -= whole;
    around.yaw -= whole;
  }
  const yaw = (1 - hold) * (-THREE.MathUtils.degToRad(turnTo) + pointer.drag);
  around.yaw += (yaw - around.yaw) * (1 - Math.exp(-config.look.damping * dt));
  around.pitch += (free * THREE.MathUtils.degToRad(L.lookPitch) * -pointer.y - around.pitch) * settle;
  const canLook = free > 0.9;
  if (canLook !== ui.classList.contains('can-look')) {
    ui.classList.toggle('can-look', canLook);
    document.documentElement.classList.toggle('can-look', canLook);
  }
  links.update(inside > 0.98 && openStop < 0 && hold < 0.05, dt);
  const zoom = things.update(inside > 0.98 && openStop < 0 && hold < 0.05, dt);
  map.update(progress, openStop, visited);
  if (hold > 0.01) {
    // Follow the card's edges as it slides, so the paws stay on it
    const rect = card.rect();
    const half = window.innerHeight / 2;
    const perPixel = (Math.tan(THREE.MathUtils.degToRad(rig.camera.fov) / 2) * config.bear.holdDepth) / half;
    grip.x = (rect.width / 2 + config.bear.holdOutset) * perPixel;
    grip.y = (half - (rect.top + rect.height * config.bear.holdHeight)) * perPixel;
  }

  gait.update(dt, speed, time, hold, grip, turnRate);
  // A tall screen sees further down: keep the resting paws just below the frame there too
  const tanHalf = (degrees) => Math.tan(THREE.MathUtils.degToRad(degrees) / 2);
  const extraView = Math.max(0, tanHalf(rig.camera.fov) / tanHalf(config.camera.fov + config.camera.fovKick) - 1);
  paws.group.position.y = -config.bear.restDrop * extraView * (1 - gait.activity) * (1 - hold);
  rig.update(progress, speed, dt, gait, look, around);
  // Through the binoculars the view narrows right down
  if (zoom > 0.002) {
    rig.camera.fov = lerp(rig.camera.fov, config.lookout.binocularFov, zoom);
    rig.camera.updateProjectionMatrix();
  }
  // They're trained on a particular tree
  if (things.looking()) {
    rig.camera.position.copy(sasquatch.eye);
    rig.camera.lookAt(sasquatch.aim);
  }
  sasquatch.update(things.looking(), time);
  // How fast the view is turning, which the paws lag behind next frame
  rig.camera.getWorldDirection(facing);
  const viewYaw = Math.atan2(-facing.x, -facing.z);
  const turned = Math.atan2(Math.sin(viewYaw - lastYaw), Math.cos(viewYaw - lastYaw));
  turnRate = dt <= 0 || Math.abs(turned) > 0.5 ? 0 : clamp(turned / dt, -4, 4); // a big jump is a cut, not a turn
  lastYaw = viewYaw;
  if (peek) {
    rig.camera.position.set(peek[0], peek[1], peek[2]);
    rig.camera.lookAt(peek[3], peek[4], peek[5]);
  }
  sky.update(rig.camera, time);
  ridge.update(rig.camera);

  // The fog thins as the trail opens into the meadow
  const { density, meadowDensity, openStart, openEnd } = config.fog;
  scene.fog.density = lerp(density, meadowDensity, smoothstep(openStart, openEnd, progress));
  // Tiles of grass and trees deep in the fog aren't drawn at all
  cullChunks(rig.camera, fogReach(scene.fog.density));

  timeOfDay.update(progress / route.max);
  if (shadows) followSun();
  mist.update(time, scene.fog.color, progress / route.max);
  lake.update(dt, scene.fog.color, sunLight.color);
  waterfall.update(dt, scene.fog.color);
  salmon.update(dt, time, rig.camera);
  bears.update(dt, time, rig.camera.position);
  birds.update(dt, time, rig.camera.position);
  hear(heard.river, riverAt, 30);
  hear(heard.falls, fallsAt, 45);
  // No water at all until the bear is past the fourth checkpoint; from there a
  // faint murmur that swells as the river gets near
  const past = smoothstep(fourth.t + 0.005, fourth.t + 0.035, progress);
  heard.river.near = Math.max(heard.river.near, 0.12) * past;
  heard.falls.near = Math.max(heard.falls.near, 0.08) * past;
  heard.wading = meadow.lake.signedDist(rig.camera.position.x, rig.camera.position.z) < -0.3;
  ambience.update(dt, { time, pace: gait.pace, phase: gait.phase, day: progress / route.max, inside, water: heard });
  updateWind(time);
  shafts.update(time, scene.fog.density);
  trail.curve.getTangentAt(clamp(progress + 0.02, 0, 1), heading).setY(0).normalize();
  particles.update(time, dt, rig.camera, renderer, speed, progress, scene.fog.density, heading);

  renderer.info.reset();
  if (config.post.enabled && postfx) postfx.render(time, dt);
  else renderer.render(scene, rig.camera);

  // The woods are on screen: lift the loading cover (after a second frame, so shaders are compiled)
  if (++frames === 2) {
    document.getElementById('loading')?.classList.add('is-done');
    document.getElementById('ui')?.classList.add('is-arrived');
  }
});

// --- Dev tuning panel (?debug). Add &p=0.5 to start partway down the trail. ---
async function setupDebug() {
  if (params.has('p')) jumpTo(parseFloat(params.get('p')) || 0);

  const { default: GUI } = await import('lil-gui');
  const gui = new GUI({ title: `Rohan's Woods (${tier})` });

  const readout = { progress: 0, velocity: 0, drawCalls: 0, triangles: 0 };
  const stats = gui.addFolder('Readout');
  for (const key of Object.keys(readout)) stats.add(readout, key).listen().disable();
  setInterval(() => {
    readout.progress = +progress.toFixed(3);
    readout.velocity = +scroll.velocity.toFixed(2);
    readout.drawCalls = renderer.info.render.calls;
    readout.triangles = renderer.info.render.triangles;
  }, 100);

  const fog = gui.addFolder('Fog');
  fog.add(config.fog, 'density', 0, 0.05, 0.0005).name('forest density');
  fog.add(config.fog, 'meadowDensity', 0, 0.03, 0.0005).name('meadow density');

  const day = gui.addFolder('Time of day');
  const retime = () => (config.timeOfDay.dirty = true);
  day.add(config.timeOfDay, 'enabled').name('shift along the trail').onChange(retime);
  day.add(config.timeOfDay, 'grassFollow', 0, 1, 0.01).onChange(retime);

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
  skyFolder.close();

  const light = gui.addFolder('Light');
  light.add(config.light, 'hemiIntensity', 0, 5, 0.05).onChange(retime);
  light.add(config.light, 'sunIntensity', 0, 6, 0.05).onChange(retime);
  light.add(config.trees, 'shadowOpacity', 0, 1, 0.01).onChange((v) => (forest.blobMaterial.opacity = v));

  const air = gui.addFolder('Atmosphere');
  if (postfx) air.add(config.post, 'enabled').name('film grain + vignette');
  air.add(config.post, 'grain', 0, 0.2, 0.005);
  air.add(config.post, 'vignette', 0, 1, 0.01);
  air.add(config.post, 'split', 0, 0.4, 0.01).name('color grade');
  air.add(config.post, 'contrast', 0.7, 1.2, 0.01).name('contrast');
  air.addColor(config.post, 'shadowTint').name('shadow tint');
  air.addColor(config.post, 'highlightTint').name('highlight tint');
  air.add(config.shafts, 'opacity', 0, 0.6, 0.01).name('light shafts');
  air.add(config.wind, 'strength', 0, 0.4, 0.005).name('wind strength');
  air.add(config.wind, 'speed', 0, 3, 0.05).name('wind speed');
  air.add(config.particles, 'dustSize', 0, 0.3, 0.005);
  air.add(config.particles, 'leafSize', 0, 0.6, 0.01);

  const cam = gui.addFolder('Camera');
  cam.add(config.camera, 'fov', 40, 100, 1);
  cam.add(config.camera, 'fovKick', 0, 20, 0.5);
  cam.add(config.camera, 'eyeHeight', 0.5, 3, 0.05);
  cam.add(config.camera, 'lookAhead', 2, 30, 0.5);
  cam.add(config.camera, 'lookDamping', 1, 15, 0.1);
  cam.add(config.camera, 'rollMax', 0, 8, 0.1).name('rollMax (deg)');
  cam.add(config.camera, 'rollGain', 0, 20, 0.1);

  const bear = gui.addFolder('Bear');
  const hold = { pace: 0, holdPace: false };
  const applyHold = () => (gait.forcedPace = hold.holdPace ? hold.pace : null);
  bear.add(hold, 'holdPace').name('hold a pace').onChange(applyHold);
  bear.add(hold, 'pace', 0, 1, 0.01).onChange(applyHold);
  bear.add(config.bear, 'runPitch', 0, 60, 0.5);
  bear.add(config.bear, 'swing', 0, 45, 0.5);
  bear.add(config.bear, 'reach', 0, 0.4, 0.005);
  bear.add(config.bear, 'flick', 0, 1.5, 0.01);
  bear.add(config.bear, 'strideMax', 1, 5, 0.05);
  bear.add(config.bear, 'paceSpring', 1, 12, 0.1).name('stride smoothing');
  bear.add(config.bear, 'bob', 0, 0.2, 0.005).name('head bob');
  bear.add(config.bear, 'sway', 0, 0.1, 0.005).name('head sway');

  const stopsFolder = gui.addFolder('Stops');
  stopsFolder.add(config.stops, 'lookStrength', 0, 1, 0.01);
  stopsFolder.add(config.stops, 'holdDamping', 1, 15, 0.1);
  stopsFolder.add(config.bear, 'holdPitch', 0, 85, 0.5);
  stopsFolder.add(config.bear, 'holdRoll', 0, 1.6, 0.01);
  stopsFolder.add(config.bear, 'holdWrist', -1, 1.5, 0.01);
  stopsFolder.add(config.bear, 'holdDepth', 0.4, 2, 0.01);
  stopsFolder.add(config.bear, 'holdOutset', -40, 120, 1);
  stopsFolder.add(config.bear, 'holdHeight', 0, 1.5, 0.01);

  const tower = stopProps.group.getObjectByName(journey[endIndex].id);
  const lookoutFolder = gui.addFolder('Lookout');
  lookoutFolder.add(config.lookout, 'lamp', 0, 40, 0.5).onChange((v) => (tower.userData.lamp.intensity = v));
  lookoutFolder.add(config.lookout, 'glass', 0, 0.5, 0.01).onChange((v) => (tower.userData.glass.opacity = v));
  lookoutFolder.add(config.lookout, 'eyeHeight', 1, 2.3, 0.01);
  lookoutFolder.add(config.lookout, 'lookAhead', 1, 9, 0.1);
  lookoutFolder.add(config.lookout, 'lookYaw', 0, 60, 1);
  lookoutFolder.add(config.lookout, 'lookPitch', 0, 30, 1);
  lookoutFolder.add(config.lookout, 'dragTurn', 0, 6, 0.1);

  const waterFolder = gui.addFolder('Water');
  waterFolder.add(config.water, 'flowSpeed', -2, 4, 0.05).name('flow speed');
  waterFolder.add(config.water, 'flowAngle', 0, 360, 1).name('lake drift angle');
  waterFolder.add(config.water, 'rippleScale', 0.3, 3, 0.05).name('ripple scale');
  waterFolder.add(config.water, 'foamIntensity', 0, 2, 0.05).name('foam');
  waterFolder.addColor(config.water, 'baseColor').name('base color');
  waterFolder.addColor(config.water, 'highlightColor').name('highlight color');
  waterFolder.addColor(config.water, 'skyColor').name('sky reflection');
  waterFolder.add(config.water, 'follow', 0, 1, 0.01).name('follows time of day');
  waterFolder.add(config.water, 'glow', 0, 0.6, 0.01);
  const scrollFolder = gui.addFolder('Scroll');
  scrollFolder.add(config.move, 'push', 0.5, 8, 0.1).name('metres per notch');
  scrollFolder.add(config.move, 'topSpeed', 3, 30, 0.5).name('top speed');
  scrollFolder.add(config.move, 'glide', 0.1, 2, 0.05).name('glide (s)');
  scrollFolder.add(config.move, 'accel', 4, 80, 1).name('acceleration');
  scrollFolder.add(config.move, 'brake', 1, 20, 0.5).name('stop braking');
  scrollFolder.add(config.move, 'touch', 0.2, 4, 0.1).name('touch strength');
  scrollFolder.add(config.move, 'key', 0.2, 4, 0.1).name('key strength');
  scrollFolder.close();

  return gui;
}
