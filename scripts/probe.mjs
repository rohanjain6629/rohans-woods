// Dev helper: stills at arbitrary trail positions.  node scripts/probe.mjs <outDir> <t> [t...]
import { chromium } from 'playwright';
const [outDir, ...ts] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high');
await page.waitForFunction(() => window.__woods?.ready);
for (const t of ts) {
  await page.evaluate((p) => window.__woods.jumpTo(p), +t);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/probe-${t}.png` });
}
await browser.close();
