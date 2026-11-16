// The paper card shown at stops: an HTML overlay that slides up from the
// bottom of the screen in step with the bear's paws, which hold it up.
// All of its words come from stops.js.

function label(stop, stops) {
  if (stop.type === 'welcome') return 'Trailhead';
  if (stop.type === 'end') return 'The lookout';
  const checkpoints = stops.filter((s) => s.type === 'checkpoint');
  return `Checkpoint ${checkpoints.indexOf(stop) + 1} of ${checkpoints.length}`;
}

export function createStopCard(container, stops) {
  const card = document.createElement('article');
  card.className = 'stop-card';
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `
    <p class="stop-card__label"></p>
    <h2 class="stop-card__title"></h2>
    <p class="stop-card__blurb"></p>
    <ul class="stop-card__links"></ul>
    <p class="stop-card__hint">Scroll to run</p>
  `;
  container.append(card);

  const parts = {
    label: card.querySelector('.stop-card__label'),
    title: card.querySelector('.stop-card__title'),
    blurb: card.querySelector('.stop-card__blurb'),
    links: card.querySelector('.stop-card__links'),
    hint: card.querySelector('.stop-card__hint'),
  };
  let shown = -1;

  function fill(index) {
    const stop = stops[index];
    parts.label.textContent = label(stop, stops);
    parts.title.textContent = stop.title;
    parts.blurb.textContent = stop.blurb ?? '';
    parts.blurb.hidden = !stop.blurb;
    parts.hint.hidden = stop.type !== 'welcome';

    parts.links.replaceChildren(
      ...(stop.links ?? []).map((link) => {
        const item = document.createElement('li');
        const a = document.createElement('a');
        a.textContent = link.label;
        a.href = link.href;
        a.target = '_blank';
        a.rel = 'noopener';
        item.append(a);
        return item;
      }),
    );
    parts.links.hidden = !stop.links?.length;
    shown = index;
  }

  // index: which stop (-1 = none); hold: 0 = tucked below the screen, 1 = fully up
  function update(index, hold) {
    if (index >= 0 && index !== shown) fill(index);
    card.style.setProperty('--hold', hold.toFixed(3));
    const up = hold > 0.01;
    card.style.visibility = up ? 'visible' : 'hidden';
    card.inert = hold < 0.6;
  }

  // The card's box on screen right now (it moves as it slides up)
  return { update, rect: () => card.getBoundingClientRect() };
}
