// The sound button: off to begin with. Its pressed state is the sound being on.
export function createSoundToggle(container, { onChange }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sound-toggle';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', 'Forest sound');
  button.title = 'Forest sound';
  button.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4z" fill="currentColor" stroke="none" />
      <path class="sound-toggle__on" d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" />
      <path class="sound-toggle__off" d="M16 9.500l5 5M21 9.500l-5 5" />
    </svg>
  `;
  let on = false;
  button.addEventListener('click', () => {
    on = !on;
    button.setAttribute('aria-pressed', String(on));
    onChange(on);
  });
  // Under the stop card, like the map
  container.prepend(button);
  return button;
}
