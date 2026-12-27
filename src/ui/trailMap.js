import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp } from '../utils/random.js';
import { label } from './stopCard.js';

const SVG = 'http://www.w3.org/2000/svg';
const W = 132;
const H = 286;
const PAD = 20;

function svg(tag, attrs = {}, parent) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  parent?.append(el);
  return el;
}

export const icons = {
  welcome: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h10v6H3zM5 9v5M11 9v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  end: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6.5 8 2l5.5 4.5M4.5 6.5h7v3.5h-7zM5.5 10 4 15M10.5 10l1.500 5M5 12.500h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
};

// The paper trail map: the real trail drawn top-down (trailhead at the bottom,
// lookout at the top, bends exaggerated so they read), a bear marker that
// follows the run, and a button at every stop that jumps there.
//   stops:  the stops, with t in route units (see route.js)
//   onJump: called with a stop's index
export function createTrailMap(container, stops, route, towerSpot, { onJump }) {
  const trail = route.trail;
  const point = new THREE.Vector3();
  const farthest = Math.max(-trail.endZ, -towerSpot.z);
  // World (x, z) → map (x, y)
  const place = (x, z) => [W / 2 + x * config.map.lateral, H - PAD - (-z / farthest) * (H - PAD * 2)];
  const at = (u) => {
    trail.curve.getPointAt(Math.min(u, 1), point);
    return place(point.x, point.z);
  };

  const root = document.createElement('nav');
  root.className = 'trail-map';
  root.setAttribute('aria-label', 'Trail map');
  root.innerHTML = `
    <button class="trail-map__toggle" type="button" aria-expanded="true">
      <span>Trail map</span>
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4.500 6 8.500l4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div class="trail-map__body"><div class="trail-map__sheet"></div></div>
  `;
  // First in the overlay, so an open stop card (and its backdrop) sits over the map
  container.prepend(root);
  const toggle = root.querySelector('.trail-map__toggle');
  const sheet = root.querySelector('.trail-map__sheet');

  const setOpen = (open) => {
    root.classList.toggle('is-closed', !open);
    toggle.setAttribute('aria-expanded', String(open));
    root.querySelector('.trail-map__body').inert = !open;
  };
  toggle.addEventListener('click', () => setOpen(root.classList.contains('is-closed')));
  // Folded away to start with on small screens, where it would crowd the view
  setOpen(window.innerWidth >= 720 && window.innerHeight >= 620);

  const art = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, sheet);

  // Little trees either side of the trail, by zone
  const rng = createRng(config.seed, 'map');
  const z = config.zones;
  const doodles = svg('g', { class: 'trail-map__doodles' }, art);
  for (let i = 0; i < config.map.doodles; i++) {
    const u = rng();
    const [tx, ty] = at(u);
    const x = tx + (rng() < 0.5 ? -1 : 1) * lerp(11, 30, rng());
    if (x < 8 || x > W - 8) continue;
    const s = lerp(0.8, 1.25, rng());
    if (u > z.meadowStart) {
      svg('path', { d: `M${x - 3 * s} ${ty}l${1.5 * s} ${-4 * s}M${x} ${ty}v${-5 * s}M${x + 3 * s} ${ty}l${-1.5 * s} ${-4 * s}`, class: 'is-grass' }, doodles);
    } else if (u > z.aspenStart && u < z.aspenEnd) {
      svg('path', { d: `M${x} ${ty}v${-5 * s}`, class: 'is-trunk' }, doodles);
      svg('circle', { cx: x, cy: ty - 7 * s, r: 3.4 * s, class: 'is-aspen' }, doodles);
    } else {
      svg('path', { d: `M${x} ${ty - 10 * s}l${4 * s} ${10 * s}h${-8 * s}z`, class: 'is-pine' }, doodles);
    }
  }

  // The trail, and on top of it the part already run
  const samples = 160;
  let d = '';
  const run = [0]; // how long the drawn line is at each sample
  let last;
  for (let i = 0; i <= samples; i++) {
    const [x, y] = at(i / samples);
    if (last) run.push(run[i - 1] + Math.hypot(x - last[0], y - last[1]));
    last = [x, y];
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  const [towerX, towerY] = place(towerSpot.x, towerSpot.z);
  d += `L${towerX.toFixed(1)} ${towerY.toFixed(1)}`;
  svg('path', { d, class: 'trail-map__trail' }, art);
  const done = svg('path', { d, class: 'trail-map__done', pathLength: 1 }, art);
  const total = run[samples] + Math.hypot(towerX - last[0], towerY - last[1]);

  const bear = svg('g', { class: 'trail-map__bear' }, art);
  svg('circle', { cx: -3.2, cy: -3.4, r: 2 }, bear);
  svg('circle', { cx: 3.2, cy: -3.4, r: 2 }, bear);
  svg('circle', { r: 4.6 }, bear);

  // A button at every stop
  let checkpoint = 0;
  const buttons = stops.map((stop, i) => {
    const [x, y] = stop.type === 'end' ? [towerX, towerY] : at(stop.t);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `trail-map__stop is-${stop.type}`;
    button.style.left = `${(x / W) * 100}%`;
    button.style.top = `${(y / H) * 100}%`;
    const name = label(stop, stops);
    const title = stop.title && stop.title !== 'TODO' && stop.type !== 'welcome' ? `${name}: ${stop.title}` : name;
    button.setAttribute('aria-label', `Jump to ${title}`);
    button.dataset.label = title;
    if (x > W / 2) button.classList.add('is-right');
    if (stop.type === 'checkpoint') button.innerHTML = `${++checkpoint}<span class="trail-map__tick" aria-hidden="true">✓</span>`;
    else button.innerHTML = icons[stop.type];
    button.addEventListener('click', () => {
      shrink();
      onJump(i);
    });
    sheet.append(button);
    return button;
  });

  // The big view: the whole map held up in the middle of the screen, every stop
  // named. Opened from the map on the lookout's desk
  const veil = document.createElement('div');
  veil.className = 'trail-map__veil';
  veil.hidden = true;
  container.append(veil);
  let wasClosed = false;
  function expand() {
    wasClosed = root.classList.contains('is-closed');
    setOpen(true);
    root.classList.add('is-big');
    veil.hidden = false;
    buttons[0].focus({ preventScroll: true });
  }
  function shrink() {
    if (!root.classList.contains('is-big')) return;
    root.classList.remove('is-big');
    veil.hidden = true;
    setOpen(!wasClosed);
  }
  veil.addEventListener('click', shrink);
  toggle.addEventListener('click', shrink);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') shrink();
  });

  let lastProgress = -1;
  let lastCurrent = -2;

  // progress: where the bear is, in route units. current: the stop whose card is open, or -1.
  // visited: the stops whose cards have been seen, which get a tick.
  function update(progress, current, visited) {
    if (Math.abs(progress - lastProgress) > 1e-4) {
      lastProgress = progress;
      // The marker is placed the same way as the stops' buttons. The drawn line's
      // bends are exaggerated, so its length isn't in step with the trail's:
      // `run` says how much of the line is behind the bear
      let x, y, length;
      if (progress <= 1) {
        const k = Math.max(0, progress) * samples;
        const i = Math.min(Math.floor(k), samples - 1);
        length = lerp(run[i], run[i + 1], k - i);
        [x, y] = at(Math.max(0, progress));
      } else {
        // On the climb it walks the last leg, from the trail's end to the tower
        const f = Math.min((progress - 1) / (route.max - 1), 1);
        const end = at(1);
        length = lerp(run[samples], total, f);
        [x, y] = [lerp(end[0], towerX, f), lerp(end[1], towerY, f)];
      }
      done.style.strokeDasharray = `${(length / total).toFixed(4)} 1`;
      bear.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      // Standing on a stop, its button (which covers the marker) fills in
      buttons.forEach((button, i) => button.classList.toggle('is-here', Math.abs(progress - stops[i].t) * route.trailLength < 2));
    }
    if (current !== lastCurrent) {
      lastCurrent = current;
      buttons.forEach((button, i) => {
        button.classList.toggle('is-done', Boolean(visited?.has(i)));
        button.classList.toggle('is-current', i === current);
        if (i === current) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }
  }

  return { update, setOpen, expand };
}
