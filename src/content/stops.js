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
      'UC Berkeley · Haas Business + Statistics',
      "Regents' and Chancellor's Scholar",
    ],
    // A fact listed here makes its box on the card a link
    factLinks: { "Regents' and Chancellor's Scholar": 'https://rcsa.studentorg.berkeley.edu/' },
    // Extra lines only the ranger's logbook lists
    logFacts: ['Product consultant at iHerb', 'Founder of Milaana Gluten-Free Bakery'],
    // How to get around, and the quick read for visitors in a hurry
    hint: "Scroll to run, or open the ranger's logbook to skip ahead.",
    logbook: "Read the ranger's logbook",
    // The quick way out for anyone who only came for these
    links: [
      { label: 'Resume', href: '/resume.pdf' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/rohanajain/' },
    ],
  },
  // Each card shows `picture` (a file in public/) beside `bullets`; until a
  // picture is set, the card holds its place with an empty frame.
  {
    id: 'stop-1',
    t: 0.11,
    type: 'checkpoint',
    title: 'Distill',
    // TODO (Rohan): your role, and a user number
    picture: '/distill.jpg',
    bullets: [
      'A wellness app, live with real users',
      'Shows which supplements, classes, subscriptions and habits to drop',
      'Builds a personal ritual from what you keep',
    ],
    log: 'A wellness app that cuts the noise · live with real users',
    caption: 'distillthenoise.com',
    captionHref: 'https://distillthenoise.com/',
    links: [],
  },
  {
    id: 'stop-2',
    t: 0.36,
    type: 'checkpoint',
    title: 'Milaana Gluten-Free Bakery',
    picture: '/milaana.jpg',
    caption: "Brohan's Brownies",
    bullets: [
      'Founded and run a gluten-free bakery',
      'Created a flour blend that swaps 1-for-1 with wheat flour',
      'Sold 200+ brownies, cookies and cakes at a 60% gross margin',
    ],
    log: 'Founded a gluten-free bakery · 200+ sold at a 60% gross margin',
    links: [],
  },
  {
    id: 'stop-3',
    t: 0.54,
    type: 'checkpoint',
    title: 'iHerb',
    picture: '/iherb.jpg',
    caption: 'iHerb Project Social',
    wide: true, // a landscape picture gets a wider column
    bullets: [
      'Product consultant',
      "Built an LLM evaluation pipeline for the shopping chatbot's answers",
      'Wrote security tests against jailbreaks, prompt injection and data extraction',
    ],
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
    picture: '/econ-club.jpg',
    wide: true,
    caption: 'Honored by Illinois State Treasurer Mike Frerichs',
    bullets: [
      'Founded the club and taught 40+ members economics and personal finance',
      'Captained two Illinois state championships in the National Personal Finance Challenge',
      'Top 10 nationally at the Northwestern Economics Tournament',
    ],
    log: 'Founded it, 40+ members · 2× Illinois state champions',
    links: [],
  },
  // The lookout's links become the posters pinned up inside the cab (and the
  // logbook's links). A link whose href is still 'TODO' is left out until it has one.
  {
    id: 'lookout',
    t: 1.0,
    type: 'end',
    title: 'Thanks for the hike!',
    hint: 'Check out the posters!',
    log: 'Resume, LinkedIn and how to reach me',
    links: [
      { label: 'Resume', href: '/resume.pdf' }, // Fall 2026 résumé (fa2026), phone number removed
      { label: 'Email', href: 'mailto:rohanjain@berkeley.edu' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/rohanajain/' },
      { label: 'GitHub', href: 'TODO' },
    ],
  },
];
