import { launchBrowser } from './browser.mjs';
// Dev helper: a still of the asset contact sheet.  node scripts/sheet.mjs <group> <out.png>
const [group = 'trees', out = `docs/references/sheet-${group}.png`] = process.argv.slice(2);
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
await page.goto(`http://localhost:5173/scripts/contact-sheet.html?group=${group}`);
await page.waitForFunction(() => window.__sheetReady, null, { timeout: 120000 });
await page.screenshot({ path: out });
await browser.close();
console.log(out);
