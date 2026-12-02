// Dev helper: one contact sheet of the paws through a whole stride (sprint pace, cards off).
//   node scripts/stride.mjs <out.png> [t=0.08] [phases=8]
// WOODS_BEAR='{"runPitch":30}' overrides config.bear values for a quick try.
import { chromium } from 'playwright';
const [out, t = '0.08', n = '8'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high');
await page.waitForFunction(() => window.__woods?.ready);
await page.evaluate((overrides) => Object.assign(window.__woods.config.bear, overrides), JSON.parse(process.env.WOODS_BEAR ?? '{}'));
await page.evaluate((p) => {
  window.__woods.setLookAround(false);
  window.__woods.setCards(false);
  window.__woods.jumpTo(p);
}, +t);
const shots = [];
for (let i = 0; i < +n; i++) {
  const phase = (i / +n) * Math.PI * 2;
  await page.evaluate((ph) => window.__woods.holdPace(1, ph), phase);
  await page.waitForTimeout(i ? 350 : 1500);
  shots.push({ phase, png: (await page.screenshot({ clip: { x: 0, y: 380, width: 1440, height: 520 } })).toString('base64') });
}
const html = `<body style="margin:0;background:#222;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:1fr 1fr;gap:4px">${shots
  .map((s) => `<div><img style="width:100%;display:block" src="data:image/png;base64,${s.png}"><p style="margin:2px">phase ${s.phase.toFixed(2)}</p></div>`)
  .join('')}</body>`;
const sheet = await browser.newPage({ viewport: { width: 1200, height: 400 } });
await sheet.setContent(html);
await sheet.screenshot({ path: out, fullPage: true });
await browser.close();
