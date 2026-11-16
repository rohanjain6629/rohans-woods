// Stop data. The only place content lives; scene code reads this and never
// hardcodes text. `t` is the stop's position along the trail (0..1).
// TODO placeholders stay until Rohan supplies the real text.

export const stops = [
  { id: 'trailhead', t: 0.0, type: 'welcome', title: "Welcome to Rohan's Woods", blurb: 'TODO' },
  { id: 'stop-1', t: 0.18, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-2', t: 0.36, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-3', t: 0.54, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-4', t: 0.72, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'lookout', t: 1.0, type: 'end', title: 'TODO', links: [] },
];
