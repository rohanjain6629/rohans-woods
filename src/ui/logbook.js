import { isReady, label } from './stopCard.js';
import { icons } from './trailMap.js';

// The ranger's logbook: the whole journey on one page of paper, for anyone
// who wants the quick read instead of the run. Who Rohan is, one line per
// stop with a button that runs you there, and the lookout's links. All of its
// words come from stops.js.
//   onGo(index):  a stop's "go there" button
//   onOpen / onClose: so the page can hold the scroll while it's open
export function createLogbook(container, stops, { onGo, onOpen, onClose }) {
  const welcome = stops.find((s) => s.type === 'welcome');
  const end = stops.find((s) => s.type === 'end');

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'logbook-toggle';
  toggle.setAttribute('aria-haspopup', 'dialog');
  toggle.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 4.500A1.500 1.500 0 0 1 6.500 3H19v15H6.500A1.500 1.500 0 0 0 5 19.500z" />
      <path d="M5 19.500A1.500 1.500 0 0 0 6.500 21H19v-3" />
      <path d="M9 7.500h6M9 11h4" />
    </svg>
    <span class="logbook-toggle__text">Ranger's logbook</span>
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'logbook-backdrop';

  const book = document.createElement('article');
  book.className = 'logbook';
  book.setAttribute('role', 'dialog');
  book.setAttribute('aria-modal', 'true');
  book.setAttribute('aria-labelledby', 'logbook-title');
  book.hidden = true;
  backdrop.hidden = true;

  const facts = [...(welcome?.facts ?? []), ...(welcome?.logFacts ?? [])].map((f) => `<li>${escape(f)}</li>`).join('');
  let number = 0;
  const entries = stops
    .map((stop, i) => {
      if (stop.type === 'welcome') return '';
      if (stop.type === 'checkpoint') number++;
      const title = stop.title && stop.title !== 'TODO' ? stop.title : label(stop, stops);
      return `
        <li class="logbook__entry">
          <span class="logbook__mark" aria-hidden="true">${stop.type === 'end' ? icons.end : number}</span>
          <div class="logbook__text">
            <p class="logbook__label">${escape(label(stop, stops))}</p>
            <h3 class="logbook__title">${escape(title)}</h3>
            ${stop.log ? `<p class="logbook__log">${escape(stop.log)}</p>` : ''}
          </div>
          <button class="logbook__go" type="button" data-index="${i}" aria-label="Go to ${escape(title)}">Go there</button>
        </li>`;
    })
    .join('');
  const links = (end?.links ?? [])
    .map((link) => {
      if (!isReady(link)) return `<li><span class="is-todo">${escape(link.label)} (TODO)</span></li>`;
      const external = link.href.startsWith('mailto:') ? '' : ' target="_blank" rel="noopener"';
      return `<li><a href="${escape(link.href)}"${external}>${escape(link.label)}</a></li>`;
    })
    .join('');

  book.innerHTML = `
    <button class="logbook__close" type="button" aria-label="Close the logbook">&times;</button>
    <p class="logbook__kicker">Ranger's logbook</p>
    <header class="logbook__about">
      ${welcome?.photo ? `<img class="logbook__photo" src="${escape(welcome.photo)}" alt="${escape(welcome.name ?? '')}" width="112" height="112" />` : ''}
      <div>
        <h2 class="logbook__name" id="logbook-title">${escape(welcome?.name ?? welcome?.title ?? 'The journey')}</h2>
        <ul class="logbook__facts">${facts}</ul>
      </div>
    </header>
    <h3 class="logbook__heading">The trail</h3>
    <ol class="logbook__entries">${entries}</ol>
    <h3 class="logbook__heading">Find me</h3>
    <ul class="logbook__links">${links}</ul>
    <div class="logbook__more" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.500l6 6 6-6" /></svg></div>
  `;

  container.append(toggle, backdrop, book);

  let isOpen = false;
  let returnFocus = null;

  // The arrow shows only while there's something left to scroll to
  const more = book.querySelector('.logbook__more');
  const updateMore = () => more.classList.toggle('is-hidden', book.scrollTop + book.clientHeight > book.scrollHeight - 12);
  book.addEventListener('scroll', updateMore);
  window.addEventListener('resize', updateMore);

  function open() {
    if (isOpen) return;
    isOpen = true;
    returnFocus = document.activeElement;
    book.hidden = backdrop.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    book.scrollTop = 0;
    updateMore();
    onOpen?.();
    book.querySelector('.logbook__close').focus({ preventScroll: true });
  }

  // going: closing only to travel to a stop
  function close(going) {
    if (!isOpen) return;
    isOpen = false;
    book.hidden = backdrop.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    onClose?.(going === true);
    returnFocus?.focus?.({ preventScroll: true });
  }

  toggle.addEventListener('click', () => (isOpen ? close() : open()));
  backdrop.addEventListener('click', close);
  book.querySelector('.logbook__close').addEventListener('click', close);
  book.addEventListener('click', (event) => {
    const go = event.target.closest('.logbook__go');
    if (!go) return;
    close(true);
    onGo(Number(go.dataset.index));
  });
  document.addEventListener('keydown', (event) => {
    if (isOpen && event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  });

  return { open, close, isOpen: () => isOpen };
}

function escape(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
