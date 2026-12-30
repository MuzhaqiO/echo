// Scripted play on the built game (dist/): Enter on the welcome panel plays as a guest, Enter on the Menu starts Play; holds ArrowRight, then drags with the mouse.
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'silent' });
const url = server.resolvedUrls?.local?.[0] ?? 'http://localhost:4174/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
let detail = '';
let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 10_000 });
  await page.waitForFunction(() => window.__GAME_STATE__?.scene === 'Menu', null, { timeout: 10_000 });
  // A first visit: the welcome panel takes Enter as "Play as guest", with a guest name.
  await page.waitForFunction(() => window.__GAME_STATE__?.panel === 'welcome', null, { timeout: 10_000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__GAME_STATE__?.panel === 'none' && window.__GAME_STATE__.profile.welcomed, null, { timeout: 10_000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__GAME_STATE__?.scene === 'Play', null, { timeout: 10_000 });
  const read = () => page.evaluate(() => window.__GAME_STATE__);
  const waitTicks = (from, count) =>
    page.waitForFunction((t) => window.__GAME_STATE__.tick >= t, from.tick + count, { timeout: 10_000 });

  const start = await read();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1000);
  await waitTicks(start, 30);
  await page.keyboard.up('ArrowRight');
  const keyed = await read();

  await page.mouse.move(480, 300);
  await page.mouse.down();
  await page.mouse.move(480, 340, { steps: 10 });
  await page.mouse.up();
  await waitTicks(keyed, 10);
  const dragged = await read();

  ok = keyed.tick > start.tick && keyed.dot.x > start.dot.x && dragged.dot.y > keyed.dot.y;
  detail = `tick ${start.tick}->${keyed.tick}, key x ${start.dot.x}->${keyed.dot.x}, drag y ${keyed.dot.y}->${dragged.dot.y}`;
} catch (e) {
  errors.push(String(e?.message ?? e));
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

ok = ok && errors.length === 0;
console.log(`${ok ? 'PASS' : 'FAIL'} playthrough: ${detail || 'did not finish'}, ${errors.length} console errors`);
for (const e of errors.slice(0, 3)) console.log(`ERROR ${e.slice(0, 160)}`);
process.exit(ok ? 0 : 1);
