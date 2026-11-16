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
  };

  let first = true;

  function update(dt) {
    const { progressDamping, velocityDamping, velocityMax } = config.scroll;

    if (first) {
      // The browser may restore a scroll position on reload: start there
      state.progress = trigger.progress;
      first = false;
    }

    state.progress += (trigger.progress - state.progress) * (1 - Math.exp(-progressDamping * dt));

    const raw = clamp(trigger.getVelocity() / velocityMax, -1, 1);
    state.velocity += (raw - state.velocity) * (1 - Math.exp(-velocityDamping * dt));
  }

  // Jump straight to a point on the trail (used by ?p= and later the trail map)
  function jumpTo(progress) {
    const p = clamp(progress, 0, 1);
    window.scrollTo(0, trigger.start + (trigger.end - trigger.start) * p);
    state.progress = p;
  }

  return state;
}
