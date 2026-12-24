import { launchBrowser } from './browser.mjs';
// Dev helper: drives the run with real wheel input and reports how it feels.
//   node scripts/gaitprobe.mjs [out.json]
// Reports: metres per single wheel notch, seconds to coast to a stop, top speed
// under a steady wheel and a hard trackpad-style flick, the paws' smoothness,
// and how long a steady wheel takes to run the whole trail.
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high');
await page.waitForFunction(() => window.__woods?.ready);
await page.evaluate(() => window.__woods.setCards(false));
await page.mouse.move(720, 450);

const length = await page.evaluate(() => window.__woods.trailLength);
const state = () => page.evaluate(() => window.__woods.state());
const startLog = () =>
  page.evaluate(() => {
    window.__log = [];
    const tick = () => {
      if (!window.__log) return;
      window.__log.push({ t: performance.now(), ...window.__woods.state() });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
const takeLog = () => page.evaluate(() => { const l = window.__log; window.__log = null; return l; });
const reset = async (u) => {
  await page.evaluate((p) => window.__woods.jumpTo(p), u);
  await page.waitForTimeout(600);
};
// Seconds from the last input until the bear is standing still
const coast = (log, lastInput) => {
  const still = log.find((r) => r.t > lastInput && Math.abs(r.speed) < 0.05);
  return still ? +((still.t - lastInput) / 1000).toFixed(2) : null;
};

// 1. One wheel notch
await reset(0.03);
let before = (await state()).progress;
await page.mouse.wheel(0, 100);
await startLog();
const t1 = await page.evaluate(() => performance.now());
await page.waitForTimeout(2500);
let log = await takeLog();
const oneNotch = +(((await state()).progress - before) * length).toFixed(2);
const oneNotchStop = coast(log, t1);

// 2. A steady wheel: a notch every 90 ms for 3 s
await reset(0.03);
before = (await state()).progress;
await startLog();
for (let i = 0; i < 33; i++) {
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(90);
}
const t2 = await page.evaluate(() => performance.now());
await page.waitForTimeout(2500);
log = await takeLog();
const steadyTop = +Math.max(...log.map((r) => Math.abs(r.speed))).toFixed(2);
const steadyStop = coast(log, t2);
const steadyMetres = +(((await state()).progress - before) * length).toFixed(1);
const t0 = log[0].t;
const steady = log.filter((r) => r.t - t0 > 1200 && r.t - t0 < 3000).map((r) => r.pace);
const wobble = +(Math.max(...steady) - Math.min(...steady)).toFixed(3);
let jerk = 0;
for (let i = 2; i < log.length; i++) jerk = Math.max(jerk, Math.abs(log[i].pace - 2 * log[i - 1].pace + log[i - 2].pace));

// 3. A hard trackpad flick: big deltas fast, then a momentum tail
await reset(0.03);
before = (await state()).progress;
await startLog();
for (const d of [400, 900, 1400, 1200, 800, 500, 300, 200, 120, 80, 50, 30, 20, 10]) {
  await page.mouse.wheel(0, d);
  await page.waitForTimeout(16);
}
const t3 = await page.evaluate(() => performance.now());
await page.waitForTimeout(3000);
log = await takeLog();
const flickTop = +Math.max(...log.map((r) => Math.abs(r.speed))).toFixed(2);
const flickStop = coast(log, t3);
const flickMetres = +(((await state()).progress - before) * length).toFixed(1);

await browser.close();
const topSpeed = steadyTop;
const result = {
  oneNotchMetres: oneNotch,
  oneNotchStopSeconds: oneNotchStop,
  steadyWheel: { metresIn3s: steadyMetres, topSpeed: steadyTop, stopSeconds: steadyStop, paceWobble: wobble, maxPaceJerk: +jerk.toFixed(4) },
  flick: { metres: flickMetres, topSpeed: flickTop, stopSeconds: flickStop },
  wholeTrailSecondsAtTopSpeed: +(length / topSpeed).toFixed(0),
};
console.log(JSON.stringify(result, null, 2));
if (out) writeFileSync(out, JSON.stringify(result));
