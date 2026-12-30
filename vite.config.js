import { defineConfig } from 'vite';
import { stops } from './src/content/stops.js';

// For search engines and screen readers: who this is and what's on the trail, as
// plain text in the page. The forest is a canvas, so without this the HTML says
// very little. It comes from stops.js, so it always matches what visitors read.
const SITE = 'https://www.rohanjain.work/';
const welcome = stops.find((s) => s.type === 'welcome');
const checkpoints = stops.filter((s) => s.type === 'checkpoint');
const links = stops.find((s) => s.type === 'end').links;
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const summary = [
  '<main class="sr-only">',
  `<h1>${escape(welcome.name)}</h1>`,
  `<ul>${[...welcome.facts, ...(welcome.logFacts ?? [])].map((f) => `<li>${escape(f)}</li>`).join('')}</ul>`,
  ...checkpoints.map((s) => `<h2>${escape(s.title)}</h2><p>${escape(s.text ?? s.log)}</p>`),
  '</main>',
].join('\n');
const person = {
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  url: SITE,
  mainEntity: {
    '@type': 'Person',
    name: welcome.name,
    url: SITE,
    image: `${SITE}rohan.jpg`,
    affiliation: { '@type': 'CollegeOrUniversity', name: 'University of California, Berkeley' },
    sameAs: [links.find((l) => l.label === 'LinkedIn').href, 'https://github.com/rohanjain6629'],
  },
};

// Link previews (iMessage, LinkedIn, Slack) need the page's full address, so
// %SITE_URL% in index.html becomes the production domain on Vercel
// (VERCEL_PROJECT_PRODUCTION_URL, set during its builds), or SITE_URL if given.
const siteUrl = (
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
).replace(/\/$/, '');

export default defineConfig({
  server: { port: 5173 },
  plugins: [
    {
      name: 'site-url',
      transformIndexHtml: (html) =>
        html
          .replaceAll('%SITE_URL%', siteUrl)
          .replace('%PERSON%', JSON.stringify(person).replace(/</g, '\\u003c'))
          .replace('%SUMMARY%', summary),
    },
  ],
});
