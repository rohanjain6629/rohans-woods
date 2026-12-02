import { chromium } from 'playwright';

// The dev scripts' browser. It runs hidden (new headless mode) but still on the
// real GPU through Metal, so the stills and frame rates match a real visit
// without a window jumping in front of whatever you're doing.
// WOODS_HEADED=1 shows the window instead.
export function launchBrowser() {
  if (process.env.WOODS_HEADED) return chromium.launch({ headless: false, args: ['--window-size=1480,1000'] });
  return chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
}
