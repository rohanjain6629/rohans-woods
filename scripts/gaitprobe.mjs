// Dev helper: scrolls with mouse-wheel ticks and records the gait every frame,
// to measure how smoothly the run winds up, holds and winds down.
//   node scripts/gaitprobe.mjs [out.json]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const browser = await chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high');
await page.waitForFunction(() => window.__woods?.ready);
await page.evaluate(() => {
  window.__woods.setCards(false);
  window.__woods.jumpTo(0.03);
});
await page.waitForTimeout(1200);
await page.evaluate(() => {
  window.__log = [];
  const tick = () => {
    window.__log.push({ t: performance.now(), ...window.__woods.state() });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
await page.mouse.move(720, 450);
// A steady wheel: one notch every 90 ms for 3 s, then let go
for (let i = 0; i < 33; i++) {
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(90);
}
await page.waitForTimeout(2500);
const log = await page.evaluate(() => window.__log);
await browser.close();

// Pace jitter while running steadily, and the largest frame-to-frame jumps
const steady = log.filter((r) => r.t - log[0].t > 1200 && r.t - log[0].t < 3000);
const paces = steady.map((r) => r.pace);
const mean = paces.reduce((a, b) => a + b, 0) / paces.length;
const wobble = Math.max(...paces) - Math.min(...paces);
let jerk = 0;
for (let i = 2; i < log.length; i++) jerk = Math.max(jerk, Math.abs(log[i].pace - 2 * log[i - 1].pace + log[i - 2].pace));
console.log(JSON.stringify({ frames: log.length, steadyMeanPace: +mean.toFixed(3), steadyWobble: +wobble.toFixed(3), maxPaceJerk: +jerk.toFixed(4), peak: +Math.max(...log.map((r) => r.pace)).toFixed(3) }));
if (out) writeFileSync(out, JSON.stringify(log));
