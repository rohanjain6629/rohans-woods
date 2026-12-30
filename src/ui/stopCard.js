// The paper card shown at stops: a large dialog that slides up over the
// scene when the bear arrives, held at its edges by the paws. It stays until
// the visitor closes it (the X, the button, or Esc), so a stop can't be
// scrolled past unread. All of its words about the stop come from stops.js.

export function label(stop, stops) {
  if (stop.type === 'welcome') return 'Trailhead';
  if (stop.type === 'end') return 'The lookout';
  const checkpoints = stops.filter((s) => s.type === 'checkpoint');
  return `Checkpoint ${checkpoints.indexOf(stop) + 1} of ${checkpoints.length}`;
}

// A link is ready once Rohan has given it a real address
export const isReady = (link) => Boolean(link.href) && link.href !== 'TODO';

// What the button that sends you on your way says
function goLabel(stop) {
  if (stop.type === 'welcome') return 'Start the run';
  if (stop.type === 'end') return 'Look around';
  return 'Keep running';
}

//   onClose: the X or Esc. onGo: the card's button (defaults to closing).
//   goText(stop): overrides what the button says. hintText(stop): overrides the stop's hint.
//   onLogbook: the "read the ranger's logbook" link, shown on stops that have a `logbook` label.
export function createStopCard(container, stops, { onClose, onGo = onClose, goText = goLabel, hintText = () => null, onLogbook, visited = new Set() }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'stop-backdrop';

  const card = document.createElement('article');
  card.className = 'stop-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'stop-card-title');
  card.inert = true;
  card.innerHTML = `
    <button class="stop-card__close" type="button" aria-label="Close">&times;</button>
    <img class="stop-card__photo" alt="" width="96" height="96" hidden />
    <p class="stop-card__label"></p>
    <ol class="stop-card__stamps" aria-hidden="true"></ol>
    <h2 class="stop-card__title" id="stop-card-title"></h2>
    <ul class="stop-card__facts"></ul>
    <p class="stop-card__blurb"></p>
    <div class="stop-card__story">
      <figure class="stop-card__figure">
        <img class="stop-card__picture" alt="" hidden />
        <div class="stop-card__picture stop-card__picture--empty" aria-hidden="true">Photo coming soon</div>
        <figcaption class="stop-card__caption"></figcaption>
      </figure>
      <p class="stop-card__text"></p>
      <ul class="stop-card__bullets"></ul>
    </div>
    <ul class="stop-card__links"></ul>
    <p class="stop-card__hint"></p>
    <button class="stop-card__go" type="button"></button>
    <button class="stop-card__logbook" type="button"></button>
  `;
  container.append(backdrop, card);

  const parts = {
    close: card.querySelector('.stop-card__close'),
    label: card.querySelector('.stop-card__label'),
    title: card.querySelector('.stop-card__title'),
    blurb: card.querySelector('.stop-card__blurb'),
    links: card.querySelector('.stop-card__links'),
    go: card.querySelector('.stop-card__go'),
    hint: card.querySelector('.stop-card__hint'),
    logbook: card.querySelector('.stop-card__logbook'),
    photo: card.querySelector('.stop-card__photo'),
    facts: card.querySelector('.stop-card__facts'),
    stamps: card.querySelector('.stop-card__stamps'),
    story: card.querySelector('.stop-card__story'),
    picture: card.querySelector('img.stop-card__picture'),
    noPicture: card.querySelector('.stop-card__picture--empty'),
    text: card.querySelector('.stop-card__text'),
    bullets: card.querySelector('.stop-card__bullets'),
    caption: card.querySelector('.stop-card__caption'),
  };
  let isOpen = false;
  let returnFocus = null;

  parts.close.addEventListener('click', onClose);
  parts.go.addEventListener('click', onGo);
  parts.logbook.addEventListener('click', () => onLogbook?.());
  document.addEventListener('keydown', (event) => {
    if (isOpen && event.key === 'Escape') onClose();
  });

  function fill(stop) {
    // The welcome and the lookout show their links as buttons (styles.css)
    card.dataset.type = stop.type;
    parts.label.textContent = label(stop, stops);
    parts.title.textContent = stop.title;
    // A stamp for every checkpoint seen so far; this one lands as the card rises
    const checkpoints = stops.filter((s) => s.type === 'checkpoint');
    parts.stamps.hidden = stop.type !== 'checkpoint';
    parts.stamps.replaceChildren(
      ...checkpoints.map((s, i) => {
        const item = document.createElement('li');
        item.textContent = String(i + 1);
        item.classList.toggle('is-done', visited.has(stops.indexOf(s)));
        item.classList.toggle('is-new', s === stop);
        return item;
      }),
    );
    parts.blurb.textContent = stop.blurb ?? '';
    parts.blurb.hidden = !stop.blurb;
    // A checkpoint's story: its picture, with what Rohan did beside it
    parts.story.hidden = !stop.bullets?.length && !stop.text;
    parts.text.textContent = stop.text ?? '';
    parts.text.hidden = !stop.text;
    parts.bullets.hidden = !stop.bullets?.length;
    parts.story.classList.toggle('is-wide', Boolean(stop.wide));
    parts.picture.hidden = !stop.picture;
    parts.noPicture.hidden = Boolean(stop.picture);
    if (stop.picture) {
      parts.picture.src = stop.picture;
      parts.picture.alt = stop.title;
    } else {
      parts.picture.removeAttribute('src');
    }
    parts.caption.textContent = stop.captionHref ? '' : (stop.caption ?? '');
    if (stop.captionHref) {
      const a = document.createElement('a');
      a.textContent = stop.caption;
      a.href = stop.captionHref;
      a.target = '_blank';
      a.rel = 'noopener';
      parts.caption.append(a);
    }
    parts.caption.hidden = !stop.caption;
    parts.bullets.replaceChildren(
      ...(stop.bullets ?? []).map((bullet) => {
        const item = document.createElement('li');
        item.textContent = bullet;
        return item;
      }),
    );
    parts.go.textContent = goText(stop) ?? goLabel(stop);
    const hint = hintText(stop) ?? stop.hint;
    parts.hint.textContent = hint ?? '';
    parts.hint.hidden = !hint;
    parts.logbook.textContent = stop.logbook ?? '';
    parts.logbook.hidden = !stop.logbook || !onLogbook;
    // The welcome card: a photo and who Rohan is at a glance
    parts.photo.hidden = !stop.photo;
    if (stop.photo) {
      parts.photo.src = stop.photo;
      parts.photo.alt = stop.name ?? '';
    }
    parts.facts.replaceChildren(
      ...(stop.facts ?? []).map((fact) => {
        const item = document.createElement('li');
        const text = fact.replace(' · ', '\n'); // on the card, the dot becomes a line break
        const href = stop.factLinks?.[fact];
        if (href) {
          const a = document.createElement('a');
          a.textContent = `${text} \u2197`;
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener';
          item.append(a);
        } else {
          item.textContent = text;
        }
        return item;
      }),
    );
    parts.facts.hidden = !stop.facts?.length;

    parts.links.replaceChildren(
      ...(stop.links ?? []).map((link) => {
        const item = document.createElement('li');
        if (!isReady(link)) {
          // No address yet: the placeholder stays visible, but it isn't a link
          item.textContent = `${link.label} (TODO)`;
          return item;
        }
        const a = document.createElement('a');
        a.textContent = link.label;
        a.href = link.href;
        if (!link.href.startsWith('mailto:')) {
          a.target = '_blank';
          a.rel = 'noopener';
        }
        item.append(a);
        return item;
      }),
    );
    parts.links.hidden = !stop.links?.length;
  }

  function open(index) {
    fill(stops[index]);
    container.dataset.card = stops[index].type;
    isOpen = true;
    card.inert = false;
    card.scrollTop = 0;
    container.classList.add('has-card');
    returnFocus = document.activeElement;
    parts.close.focus({ preventScroll: true });
  }

  // Only changes the card's own state; whoever calls this also unlocks scrolling
  function close() {
    isOpen = false;
    card.inert = true;
    container.classList.remove('has-card');
    returnFocus?.focus?.({ preventScroll: true });
  }

  // hold: 0 = below the screen, 1 = fully up. Drives the slide and the backdrop.
  function update(hold) {
    container.style.setProperty('--hold', hold.toFixed(3));
    const visible = hold > 0.005 ? 'visible' : 'hidden';
    card.style.visibility = visible;
    backdrop.style.visibility = visible;
  }

  return {
    open,
    close,
    update,
    // The card's box on screen right now (it moves as it slides up)
    rect: () => card.getBoundingClientRect(),
  };
}
