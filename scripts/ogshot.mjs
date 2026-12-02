import { launchBrowser } from './browser.mjs';
// The link-preview image (1200x630): the trailhead board, with the UI hidden.
//   node scripts/ogshot.mjs [out.jpg]   (dev server running; defaults to public/og.jpg)
const [out = 'public/og.jpg'] = process.argv.slice(2);
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('http://localhost:5173/');
await page.waitForFunction(() => window.__woods?.ready && document.querySelector('#loading')?.classList.contains('is-done'), null, { timeout: 30000 });
await page.evaluate(() => window.__woods.closeCard?.());
await page.waitForTimeout(2500);
await page.addStyleTag({ content: '#ui { display: none !important; }' });
await page.waitForTimeout(300);
await page.screenshot({ path: out, type: out.endsWith('.png') ? 'png' : 'jpeg', quality: out.endsWith('.png') ? undefined : 86 });
await browser.close();
