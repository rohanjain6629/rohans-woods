// Takes stills along the trail and reports fps + draw calls.
// Runs HEADED Chromium so the real GPU is used. Needs the dev server running.
//
//   npm run screenshots -- docs/screenshots/phase3
//   WOODS_URL=http://localhost:4173/?debug npm run screenshots -- --check   (load only, report console errors)

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const outDir = args.find((a) => !a.startsWith('--')) ?? 'docs/screenshots/latest';
const url = process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high';
const stops = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.85, 0.93, 1.0];
const SCROLL_SECONDS = 20;

const browser = await chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') errors.push(`${msg.type()}: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__woods?.ready, null, { timeout: 30000 });
await page.waitForTimeout(1500);
await page.evaluate(() => window.__woods.setLookAround(false)); // stills look straight ahead, wherever the real mouse is

if (!checkOnly) {
  mkdirSync(outDir, { recursive: true });
  console.log(`tier: ${await page.evaluate(() => window.__woods.tier)}`);
  // Stop cards lock scrolling, so the scene stills and the fps run are taken with them off
  await page.evaluate(() => window.__woods.setCards(false));

  for (const t of stops) {
    await page.evaluate((p) => window.__woods.jumpTo(p), t);
    await page.waitForTimeout(1200);
    const file = `${outDir}/t-${t.toFixed(2)}.png`;
    await page.screenshot({ path: file });
    const info = await page.evaluate(() => window.__woods.info());
    console.log(`t=${t.toFixed(2)}  draw calls ${info.calls}  triangles ${info.triangles}  -> ${file}`);
  }

  // The climb and the cab: positions between the trail's end (1.0) and the route's end
  const end = await page.evaluate(() => window.__woods.end);
  for (const [name, f] of [['approach', 0.12], ['stairs-1', 0.42], ['stairs-2', 0.72], ['cab', 1]]) {
    await page.evaluate((p) => window.__woods.jumpTo(p), 1 + (end - 1) * f);
    await page.waitForTimeout(1200);
    const file = `${outDir}/lookout-${name}.png`;
    await page.screenshot({ path: file });
    const info = await page.evaluate(() => window.__woods.info());
    console.log(`lookout ${name}  draw calls ${info.calls}  triangles ${info.triangles}  -> ${file}`);
  }

  // Average fps over one full scripted scroll, trailhead to lookout
  await page.evaluate(() => window.__woods.jumpTo(0));
  await page.waitForTimeout(800);
  const run = await page.evaluate(
    (seconds) =>
      new Promise((resolve) => {
        const max = document.documentElement.scrollHeight - innerHeight;
        const start = performance.now();
        let frames = 0;
        let worst = 0;
        let previous = start;
        (function frame() {
          const now = performance.now();
          worst = Math.max(worst, now - previous);
          previous = now;
          frames++;
          const t = (now - start) / (seconds * 1000);
          window.scrollTo(0, max * Math.min(t, 1));
          if (t < 1) requestAnimationFrame(frame);
          else resolve({ fps: frames / ((now - start) / 1000), worst });
        })();
      }),
    SCROLL_SECONDS,
  );
  console.log(`average fps over a ${SCROLL_SECONDS}s full scroll: ${run.fps.toFixed(1)}  (slowest frame ${run.worst.toFixed(0)}ms)`);
}

console.log(`console errors/warnings: ${errors.length}`);
for (const e of errors) console.log(`  ${e}`);
await browser.close();
process.exit(errors.length ? 1 : 0);
