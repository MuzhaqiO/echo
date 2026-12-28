// Serves the built game (dist/), boots it in headless Chromium, prints at most 5 lines.
// Exit 0 = booted with no console errors. Screenshot: .reports/smoke.png
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

mkdirSync('.reports', { recursive: true });
const server = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = server.resolvedUrls?.local?.[0] ?? 'http://localhost:4173/';
// WebGL without a GPU needs SwiftShader, which Chrome now makes opt-in.
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
let booted = false;
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  booted = await page
    .waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 10_000 })
    .then(() => true, () => false);
  await page.waitForTimeout(500); // let a few frames render and any late errors surface
  await page.screenshot({ path: '.reports/smoke.png' });
} catch (e) {
  errors.push(String(e?.message ?? e));
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

const ok = booted && errors.length === 0;
console.log(`${ok ? 'PASS' : 'FAIL'} smoke: ${booted ? 'booted' : 'no boot in 10 s'}, ${errors.length} console errors`);
for (const e of errors.slice(0, 3)) console.log(`ERROR ${e.slice(0, 160)}`);
process.exit(ok ? 0 : 1);
