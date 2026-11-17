// Dev helper: stills at arbitrary trail positions.  node scripts/probe.mjs <outDir> <t> [t...]
// WOODS_PACE=0.8 holds the bear at that pace; WOODS_PHASE=1.57 freezes the stride there.
// WOODS_CARDS=off hides the stop cards.
import { chromium } from 'playwright';
const [outDir, ...ts] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high');
await page.waitForFunction(() => window.__woods?.ready);
await page.evaluate(() => window.__woods.setLookAround(false)); // stills look straight ahead, wherever the real mouse is
if (process.env.WOODS_CARDS === 'off') await page.evaluate(() => window.__woods.setCards(false));
if (process.env.WOODS_PACE) {
  await page.evaluate(([pace, phase]) => window.__woods.holdPace(pace, phase), [
    +process.env.WOODS_PACE,
    process.env.WOODS_PHASE ? +process.env.WOODS_PHASE : undefined,
  ]);
}
for (const t of ts) {
  await page.evaluate((p) => window.__woods.jumpTo(p), +t);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/probe-${t}${process.env.WOODS_TAG ?? ''}.png` });
}
await browser.close();
