// Stop data. The only place content lives; scene code reads this and never
// hardcodes text. `t` is the stop's position along the trail (0..1).
//
// Checkpoint wording is DRAFTED from Rohan's Fall 2026 résumé (and Distill's
// own site) for him to confirm or rewrite. Every fact comes from those; none
// is invented. `log` is the one-line version shown in the ranger's logbook.

export const stops = [
  {
    id: 'trailhead',
    t: 0.0,
    type: 'welcome',
    title: "Welcome to Rohan's Woods",
    // The trailhead board and the welcome card: who Rohan is, at a glance
    name: 'Rohan Jain',
    photo: '/rohan.jpg',
    facts: [
      'UC Berkeley · Haas Business + Data Science, Class of 2029',
      "Regents' and Chancellor's Scholar",
      'Product consultant at iHerb',
      'Founder of Milaana Gluten-Free Bakery',
    ],
    // How to get around, and the quick read for visitors in a hurry
    hint: "Scroll to run the trail, or open the ranger's logbook to read the whole journey at once.",
    logbook: "Read the ranger's logbook",
    // The quick way out for anyone who only came for these
    links: [
      { label: 'Résumé', href: '/resume.pdf' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/rohanajain/' },
    ],
  },
  {
    id: 'stop-1',
    t: 0.11,
    type: 'checkpoint',
    title: 'Milaana Gluten-Free Bakery',
    blurb:
      "I founded and run a gluten-free bakery. After six months of experimenting I created a flour blend that swaps 1-for-1 with wheat flour, and I've sold 200+ brownies, cookies and cakes at a 60% gross margin.",
    log: 'Founded a gluten-free bakery · 200+ sold at a 60% gross margin',
    links: [],
  },
  {
    id: 'stop-2',
    t: 0.36,
    type: 'checkpoint',
    title: 'Distill',
    // TODO (Rohan): your role, and a user number
    blurb:
      'A wellness app, live with real users: it shows you which supplements, classes, subscriptions and habits to drop, then builds a personal ritual from what you keep. Less noise, more you.',
    log: 'A wellness app that cuts the noise · live with real users',
    links: [{ label: 'distillthenoise.com', href: 'https://distillthenoise.com/' }],
  },
  {
    id: 'stop-3',
    t: 0.54,
    type: 'checkpoint',
    title: 'iHerb',
    blurb:
      "As a product consultant, I built an LLM evaluation pipeline that checks the shopping chatbot's answers for validity, unsupported claims and speech patterns, plus security tests against jailbreaks, prompt injection and data extraction.",
    log: 'Product consultant · LLM evaluation pipeline and AI security tests',
    links: [],
  },
  // prop: 'tree' makes this checkpoint the pine a bear has chased a squirrel up
  {
    id: 'stop-4',
    t: 0.72,
    type: 'checkpoint',
    prop: 'tree',
    title: 'Competitive Economics & Finance Club',
    blurb:
      'I founded the club and taught 40+ members economics and personal finance, then captained us to two Illinois state championships in the National Personal Finance Challenge and a top-10 national finish at the Northwestern Economics Tournament.',
    log: 'Founded it, 40+ members · 2× Illinois state champions',
    links: [],
  },
  // The lookout's links become the posters pinned up inside the cab (and the
  // logbook's links). A link whose href is still 'TODO' is left out until it has one.
  {
    id: 'lookout',
    t: 1.0,
    type: 'end',
    title: 'Thanks for the hike',
    hint: 'The posters on the wall are links too.',
    log: 'Résumé, LinkedIn and how to reach me',
    links: [
      { label: 'Résumé', href: '/resume.pdf' }, // Fall 2026 résumé (fa2026), phone number removed
      { label: 'Email', href: 'mailto:rohanjain@berkeley.edu' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/rohanajain/' },
      { label: 'GitHub', href: 'TODO' },
    ],
  },
];
