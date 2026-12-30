import * as THREE from 'three';

// Things on the lookout's desk that answer when touched: the radio, the
// binoculars and the map. Like the posters, each gets a real button laid over
// it on screen, so it can be clicked, tapped or tabbed to.
//   things: [{ name, label, position: THREE.Vector3 (world), size (world units) }]
//   actions: { [name]: () => void }  — the binoculars are handled here
export function createLookoutThings(container, things, camera, actions) {
  const nav = document.createElement('div');
  nav.className = 'lookout-things';
  nav.hidden = true;

  const scope = document.createElement('button');
  scope.type = 'button';
  scope.className = 'binoculars';
  scope.setAttribute('aria-label', 'Put down the binoculars');
  scope.hidden = true;
  container.append(nav, scope);

  let looking = false;
  let zoom = 0; // 0..1: how far into the binoculars the view is
  const setLooking = (value) => {
    looking = value;
    scope.hidden = !value;
    if (value) scope.focus({ preventScroll: true });
  };
  scope.addEventListener('click', () => setLooking(false));
  document.addEventListener('keydown', (event) => {
    if (looking && event.key === 'Escape') setLooking(false);
  });

  const items = things.map((thing) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lookout-thing';
    el.setAttribute('aria-label', thing.label);
    el.innerHTML = `<span class="lookout-thing__dot" aria-hidden="true"></span><span class="lookout-thing__label">${thing.label}</span>`;
    el.addEventListener('click', () => (thing.name === 'binoculars' ? setLooking(true) : actions[thing.name]?.()));
    nav.append(el);
    return { ...thing, el };
  });

  const point = new THREE.Vector3();
  const view = new THREE.Vector3();

  // active: inside the cab with no card in the way. Returns the binocular zoom.
  function update(active, dt) {
    if (!active && looking) setLooking(false);
    zoom += ((looking ? 1 : 0) - zoom) * (1 - Math.exp(-7 * dt));
    nav.hidden = !active || looking;
    if (nav.hidden) return zoom;
    for (const item of items) {
      view.copy(item.position).applyMatrix4(camera.matrixWorldInverse);
      const behind = view.z > -0.3;
      item.el.hidden = behind;
      if (behind) continue;
      point.copy(item.position).project(camera);
      const perUnit = window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * -view.z);
      const size = Math.max(44, item.size * perUnit);
      const x = ((point.x + 1) / 2) * window.innerWidth;
      const y = ((1 - point.y) / 2) * window.innerHeight;
      item.el.style.transform = `translate(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px)`;
      item.el.style.width = item.el.style.height = `${size.toFixed(1)}px`;
    }
    return zoom;
  }

  return { update, looking: () => looking };
}
