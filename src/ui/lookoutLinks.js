import * as THREE from 'three';
import { config } from '../config.js';
import { isReady } from './stopCard.js';

// The posters inside the lookout are the site's links. Each one gets a real
// HTML link laid exactly over it on screen, so it can be clicked, tabbed to
// and opened in a new tab like any other link, while the poster itself lifts
// off the wall under the pointer.
//   onFocus: called when a link takes keyboard focus (so the view can turn back to the wall)
export function createLookoutLinks(container, posters, camera, { onFocus } = {}) {
  const nav = document.createElement('nav');
  nav.className = 'lookout-links';
  nav.setAttribute('aria-label', 'Links in the lookout');
  nav.hidden = true;
  container.append(nav);

  const items = posters.map(({ mesh, link }) => {
    const ready = isReady(link);
    const el = document.createElement(ready ? 'a' : 'span');
    el.className = 'lookout-link';
    if (ready) {
      el.href = link.href;
      if (!link.href.startsWith('mailto:')) {
        el.target = '_blank';
        el.rel = 'noopener';
      }
    } else {
      // No address yet: still shown and reachable, but it goes nowhere
      el.setAttribute('role', 'link');
      el.setAttribute('aria-disabled', 'true');
      el.tabIndex = 0;
    }
    const tag = document.createElement('span');
    tag.className = 'lookout-link__label';
    tag.textContent = ready ? link.label : `${link.label} (link TODO)`;
    el.append(tag);
    nav.append(el);

    const item = { mesh, el, hover: false, focus: false, lift: 0 };
    el.addEventListener('pointerenter', () => (item.hover = true));
    el.addEventListener('pointerleave', () => (item.hover = false));
    el.addEventListener('focus', () => {
      item.focus = true;
      onFocus?.();
    });
    el.addEventListener('blur', () => (item.focus = false));
    return item;
  });

  const corner = new THREE.Vector3();
  const { width, height } = config.lookout.poster;
  let shown = false;

  // active: the bear is inside the cab and no card is in the way
  function update(active, dt) {
    if (active !== shown) {
      shown = active;
      nav.hidden = !active;
      if (!active) for (const item of items) item.hover = item.focus = false;
    }

    for (const item of items) {
      const { mesh, el } = item;
      const wanted = active && (item.hover || item.focus) ? 1 : 0;
      item.lift += (wanted - item.lift) * (1 - Math.exp(-12 * dt));
      mesh.scale.setScalar(1 + 0.08 * item.lift);
      mesh.position.z = mesh.userData.restZ + 0.05 * item.lift;
      if (!active) continue;

      // The poster's box on screen
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let behind = false;
      for (const sx of [-0.5, 0.5]) {
        for (const sy of [-0.5, 0.5]) {
          mesh.localToWorld(corner.set(sx * width, sy * height, 0)).project(camera);
          if (corner.z > 1) behind = true;
          minX = Math.min(minX, corner.x);
          maxX = Math.max(maxX, corner.x);
          minY = Math.min(minY, corner.y);
          maxY = Math.max(maxY, corner.y);
        }
      }
      // Turned away from the wall: no box to click, but still reachable by keyboard
      el.classList.toggle('is-away', behind);
      if (behind) continue;
      const w = window.innerWidth / 2;
      const h = window.innerHeight / 2;
      el.style.transform = `translate(${((minX + 1) * w).toFixed(1)}px, ${((1 - maxY) * h).toFixed(1)}px)`;
      el.style.width = `${((maxX - minX) * w).toFixed(1)}px`;
      el.style.height = `${((maxY - minY) * h).toFixed(1)}px`;
    }
  }

  return { update };
}
