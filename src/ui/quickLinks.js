import { isReady } from './stopCard.js';

// The résumé and LinkedIn, always one tap away: two small paper buttons beside
// the logbook button (under the corner buttons on a narrow screen). The links
// are the welcome stop's, from stops.js.
export function createQuickLinks(container, stops) {
  const links = (stops.find((s) => s.type === 'welcome')?.links ?? []).filter(isReady);
  const nav = document.createElement('nav');
  nav.className = 'quick-links';
  nav.setAttribute('aria-label', 'Quick links');
  for (const link of links) {
    const a = document.createElement('a');
    a.textContent = link.label;
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener';
    nav.append(a);
  }
  container.append(nav);

  // Sit just left of the logbook button, whatever width its label comes out at
  const toggle = container.querySelector('.logbook-toggle');
  if (toggle && 'ResizeObserver' in window) {
    new ResizeObserver(() => nav.style.setProperty('--logbook-width', `${toggle.offsetWidth}px`)).observe(toggle);
  }
  return nav;
}
