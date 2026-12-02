import { defineConfig } from 'vite';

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
      transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl),
    },
  ],
});
