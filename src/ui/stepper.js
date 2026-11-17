// Previous / next stop buttons. Only used when the visitor prefers reduced
// motion: there the run is replaced by cross-fades from stop to stop, and
// these (with the trail map) are how you move.
export function createStepper(container, { onStep }) {
  const root = document.createElement('nav');
  root.className = 'stepper';
  root.setAttribute('aria-label', 'Stops');
  const make = (text, direction) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'stepper__button';
    button.textContent = text;
    button.addEventListener('click', () => onStep(direction));
    root.append(button);
    return button;
  };
  const back = make('← Previous stop', -1);
  const next = make('Next stop →', 1);
  // Under the stop card, like the map
  container.prepend(root);

  let last = -1;
  // index: the stop the bear is at; count: how many stops there are
  function update(index, count) {
    if (index === last) return;
    last = index;
    back.disabled = index <= 0;
    next.disabled = index >= count - 1;
  }

  return { update };
}
