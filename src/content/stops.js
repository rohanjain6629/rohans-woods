// Stop data. The only place content lives; scene code reads this and never
// hardcodes text. `t` is the stop's position along the trail (0..1).
// TODO placeholders stay until Rohan supplies the real text.

export const stops = [
  {
    id: 'trailhead',
    t: 0.0,
    type: 'welcome',
    title: "Welcome to Rohan's Woods",
    blurb: 'TODO',
    // How to get around, and a way straight to the end for visitors in a hurry
    hint: 'Scroll to run the trail, or open the trail map to jump to any stop.',
    skip: 'Skip to the lookout',
  },
  { id: 'stop-1', t: 0.18, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-2', t: 0.36, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-3', t: 0.54, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  // prop: 'tree' makes this checkpoint the pine a bear has chased a squirrel up
  { id: 'stop-4', t: 0.72, type: 'checkpoint', prop: 'tree', title: 'TODO', blurb: 'TODO', links: [] },
  // The lookout's links become the posters pinned up inside the cab. A link
  // whose href is still 'TODO' shows as a poster but doesn't go anywhere yet.
  {
    id: 'lookout',
    t: 1.0,
    type: 'end',
    title: 'TODO',
    links: [
      { label: 'Résumé', href: '/resume.pdf' }, // Fall 2026 résumé (fa2026), phone number removed
      { label: 'Email', href: 'TODO' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/rohanajain/' },
      { label: 'GitHub', href: 'TODO' },
    ],
  },
];
