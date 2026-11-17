import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { config } from '../config.js';
import { clamp } from '../utils/random.js';

gsap.registerPlugin(ScrollTrigger);

// ScrollTrigger → progress (0..1) + smoothed velocity (-1..1, 1 = full sprint).
// Call update(dt) once per frame, then read .progress and .velocity.
export function createScrollController(spacer) {
  spacer.style.height = `${config.scroll.spacerVh}vh`;

  const trigger = ScrollTrigger.create({
    trigger: spacer,
    start: 'top top',
    end: 'bottom bottom',
  });

  const state = {
    progress: trigger.progress,
    velocity: 0,
    update,
    jumpTo,
    lock,
    unlock,
    freeze,
  };

  // --- Locking: while a stop card is open the page can't be scrolled ---
  const SCROLL_KEYS = new Set([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);
  const inCard = (event) => event.target instanceof Element && event.target.closest('.stop-card');
  let lockedAt = null; // the scroll position being held, in px

  const blockScroll = (event) => {
    if (!inCard(event)) event.preventDefault(); // the card itself may scroll if it's tall
  };
  const blockKeys = (event) => {
    if (SCROLL_KEYS.has(event.key) && !inCard(event)) event.preventDefault();
  };
  // Anything that gets through anyway (dragging the scrollbar) is put back
  const holdPosition = () => {
    if (lockedAt !== null && Math.abs(window.scrollY - lockedAt) > 1) window.scrollTo(0, lockedAt);
  };

  // Hold the page at a scroll progress (0..1)
  function lock(progress) {
    lockedAt = trigger.start + (trigger.end - trigger.start) * clamp(progress, 0, 1);
    window.scrollTo(0, lockedAt);
    window.addEventListener('wheel', blockScroll, { passive: false });
    window.addEventListener('touchmove', blockScroll, { passive: false });
    window.addEventListener('keydown', blockKeys);
    window.addEventListener('scroll', holdPosition);
  }

  function unlock() {
    lockedAt = null;
    window.removeEventListener('wheel', blockScroll);
    window.removeEventListener('touchmove', blockScroll);
    window.removeEventListener('keydown', blockKeys);
    window.removeEventListener('scroll', holdPosition);
  }

  // Reduced motion: the visitor never scrolls the run; only jumpTo moves it
  function freeze() {
    const block = (event) => {
      if (!inCard(event)) event.preventDefault();
    };
    window.addEventListener('wheel', block, { passive: false });
    window.addEventListener('touchmove', block, { passive: false });
    window.addEventListener('keydown', (event) => {
      const typing = event.target instanceof Element && event.target.closest('button, a, [role="link"]');
      if (SCROLL_KEYS.has(event.key) && !inCard(event) && !(typing && event.key === ' ')) event.preventDefault();
    });
  }

  let first = true;
  let rate = 0; // how fast progress is changing, per second

  function update(dt) {
    const { followRate, velocityDamping, velocityMax } = config.scroll;

    if (first) {
      // The browser may restore a scroll position on reload: start there
      state.progress = trigger.progress;
      rate = 0;
      first = false;
    }

    // Follow the scrollbar with a critically damped spring (exact step, so it
    // is stable at any frame rate). Unlike plain easing this keeps the speed
    // continuous too: a wheel notch nudges the run instead of jolting it.
    const offset = state.progress - trigger.progress;
    const pull = (rate + followRate * offset) * dt;
    const decay = Math.exp(-followRate * dt);
    state.progress = trigger.progress + (offset + pull) * decay;
    rate = (rate - followRate * pull) * decay;

    const raw = clamp(trigger.getVelocity() / velocityMax, -1, 1);
    state.velocity += (raw - state.velocity) * (1 - Math.exp(-velocityDamping * dt));
  }

  // Jump straight to a point on the trail (used by ?p= and later the trail map)
  function jumpTo(progress) {
    const p = clamp(progress, 0, 1);
    window.scrollTo(0, trigger.start + (trigger.end - trigger.start) * p);
    state.progress = p;
    rate = 0;
  }

  return state;
}
