// Dev helper: stills from a free camera.  node scripts/peek.mjs <out.png> <u> x y z lookX lookY lookZ
import { chromium } from 'playwright';
const [out, u, ...v] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.WOODS_URL ?? 'http://localhost:5173/?quality=high');
await page.waitForFunction(() => window.__woods?.ready);
await page.evaluate(() => { window.__woods.setLookAround(false); window.__woods.setCards(false); });
await page.evaluate((p) => window.__woods.jumpTo(p), +u);
await page.evaluate((view) => window.__woods.peek(view), v.map(Number));
await page.waitForTimeout(1200);
await page.screenshot({ path: out });
await browser.close();
