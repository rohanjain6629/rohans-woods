import { config } from '../config.js';
import { clamp } from '../utils/random.js';

// The run, driven like a gas pedal. The page itself never scrolls: the wheel,
// a finger dragging up the screen, or the arrow keys each give the bear a push,
// and it speeds up toward a top speed, glides, and slows to a stop on its own
// once the pushing ends. A hard flick only pushes harder; it can't teleport.
//
// Progress is the route's u (0..1 down the trail, on to route.max up the
// lookout), so stops' t values mean the same thing they always have.
//
//   route:    for its length and its end (route.trailLength, route.max)
//   speedAt:  u -> fraction of top speed allowed there (slow near stops, on the stair)
//   nextStop: (u, direction) -> world distance to the next stop that will open
//             its card in that direction (Infinity if none): the bear brakes for it
//   onHome / onEnd: the Home and End keys
//
// Call update(dt) once per frame, then read .progress (and .velocity, -1..1).
export function createMovement({ route, speedAt, nextStop, onHome, onEnd }) {
  const length = route.trailLength;

  const state = {
    progress: 0,
    velocity: 0, // signed share of top speed
    speed: 0, // signed, world units per second
    update,
    jumpTo,
    place,
    lock,
    unlock,
    freeze,
  };

  let pending = 0; // push not yet delivered (units per second of speed), drained at the acceleration limit
  let held = null; // a progress the bear is held at (stop card or logbook open), or null
  let frozen = false; // reduced motion: input never moves the bear

  // --- Input ---
  // Wheels, trackpads and the logbook's own text scroll inside these instead of running
  const SCROLLS_ITSELF = '.stop-card, .logbook, .lil-gui';
  const inside = (event) => event.target instanceof Element && event.target.closest(SCROLLS_ITSELF);

  // One mouse-wheel notch is about 100 px; lines and pages are converted to that
  function wheelPixels(event) {
    if (event.deltaMode === 1) return event.deltaY * 33;
    if (event.deltaMode === 2) return event.deltaY * window.innerHeight;
    return event.deltaY;
  }

  // A push of `notches` wheel notches' worth: about config.move.push metres
  // of travel each once the glide has run out (distance = push speed * glide)
  function push(notches) {
    if (frozen || held !== null) return;
    const { push: metres, glide, topSpeed } = config.move;
    const most = topSpeed * config.move.queue;
    pending = clamp(pending + (notches * metres) / glide, -most, most);
  }

  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || inside(event)) return; // pinch-zoom, or a card scrolling its own text
      event.preventDefault();
      push(clamp(wheelPixels(event) / 100, -config.move.maxNotches, config.move.maxNotches));
    },
    { passive: false },
  );

  // A finger dragging up the screen runs forward, like scrolling a page
  let touchY = null;
  window.addEventListener('touchstart', (event) => {
    touchY = inside(event) ? null : event.touches[0].clientY;
  });
  window.addEventListener(
    'touchmove',
    (event) => {
      if (touchY === null) return;
      event.preventDefault();
      const y = event.touches[0].clientY;
      push(((touchY - y) / 100) * config.move.touch);
      touchY = y;
    },
    { passive: false },
  );
  for (const type of ['touchend', 'touchcancel']) window.addEventListener(type, () => (touchY = null));

  const KEYS = { ArrowDown: 1, ArrowRight: 1, PageDown: 3, ' ': 2, ArrowUp: -1, ArrowLeft: -1, PageUp: -3 };
  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || inside(event)) return;
    // Space on a button or link presses it; it doesn't run
    const onControl = event.target instanceof Element && event.target.closest('button, a, input, select, textarea, [role="link"]');
    if (event.key === ' ' && onControl) return;
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!frozen && held === null) (event.key === 'Home' ? onHome : onEnd)?.();
      return;
    }
    const notches = KEYS[event.key] ?? (event.key === ' ' && event.shiftKey ? -2 : undefined);
    if (notches === undefined) return;
    event.preventDefault();
    push(notches * config.move.key);
  });

  // --- The run ---
  function update(dt) {
    const m = config.move;
    const max = route.max;

    if (held !== null) {
      // Ease onto the held spot (a stop's exact t), then stay
      const before = state.progress;
      state.progress += (held - state.progress) * (1 - Math.exp(-m.settle * dt));
      state.speed = ((state.progress - before) * length) / Math.max(dt, 1e-3);
      state.velocity = state.speed / m.topSpeed;
      pending = 0;
      return;
    }

    // Deliver the push no faster than the acceleration limit, so a flick
    // winds the run up instead of jolting it
    const step = clamp(pending, -m.accel * dt, m.accel * dt);
    pending -= step;
    let speed = state.speed + step;
    // ...and glide to a stop once nobody's pushing: an easing glide, plus a
    // little steady friction so the very end of it doesn't crawl on
    speed *= Math.exp(-dt / m.glide);
    if (pending === 0) speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - m.friction * dt);

    // Top speed, lower near stops and on the stair
    const cap = m.topSpeed * speedAt(state.progress);
    // Brake for the next stop ahead, so the bear comes to rest on it rather than overshooting
    const direction = Math.sign(speed);
    if (direction !== 0 && nextStop) {
      const d = nextStop(state.progress, direction);
      if (Number.isFinite(d)) {
        const brake = Math.sqrt(2 * m.brake * Math.max(d, 0)) + m.creep;
        speed = direction * Math.min(Math.abs(speed), brake);
      }
    }
    speed = clamp(speed, -cap, cap);
    if (Math.abs(speed) < 0.1 && pending === 0) speed = 0;

    let u = state.progress + (speed * dt) / length;
    if (u <= 0 || u >= max) {
      u = clamp(u, 0, max);
      speed = 0;
      pending = 0;
    }
    state.progress = u;
    state.speed = speed;
    state.velocity = speed / m.topSpeed;
  }

  // Straight to a point on the route, standing still
  function jumpTo(u) {
    state.progress = clamp(u, 0, route.max);
    state.speed = 0;
    state.velocity = 0;
    pending = 0;
    if (held !== null) held = state.progress;
  }

  // Scripts: set the position directly every frame (a scripted run), without stopping
  function place(u) {
    state.progress = clamp(u, 0, route.max);
    pending = 0;
  }

  // Hold the bear at u (a stop's card, or the logbook, is open); input is ignored meanwhile
  function lock(u) {
    held = clamp(u, 0, route.max);
    pending = 0;
  }

  function unlock() {
    held = null;
    state.speed = 0;
    state.velocity = 0;
    pending = 0;
  }

  // Reduced motion: the run is stepped through with buttons, so input never moves it
  function freeze() {
    frozen = true;
  }

  return state;
}
