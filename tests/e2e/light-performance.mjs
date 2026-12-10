/* global document, requestAnimationFrame, innerWidth, innerHeight, devicePixelRatio, scrollY, visualViewport */
// Run npm run dev, then DEV_URL=http://127.0.0.1:5173/capycasino/ node tests/e2e/light-performance.mjs
// Set HARDWARE_GL=1 for Chromium's default GPU path; omit it for reproducible SwiftShader.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const output = process.env.EVIDENCE_DIR ?? '/tmp/capy-light-evidence';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ headless: true, args: process.env.HARDWARE_GL ? [] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const results = [];
for (const tier of ['desktop', 'phone', 'low']) {
  const page = await browser.newPage({ viewport: tier === 'desktop' ? { width: 1280, height: 800 } : { width: 844, height: 390 },
    isMobile: tier !== 'desktop', hasTouch: tier !== 'desktop', deviceScaleFactor: tier === 'desktop' ? 1 : 2 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const url = new URL(process.env.DEV_URL ?? 'http://127.0.0.1:5173/capycasino/');
  url.search = new URLSearchParams({ flags: 'light-test,lookdev', tier, lookdev: 'capy_player_lod2' }).toString();
  await page.goto(url.href);
  await page.waitForFunction(() => document.body.dataset.lookdev === 'loaded');
  await page.waitForTimeout(2000);
  const measurement = await page.evaluate(async () => {
    const intervals = [];
    let previous;
    await new Promise(resolve => {
      function sample(time) {
        if (previous !== undefined) intervals.push(time - previous);
        previous = time;
        if (intervals.length < 180) requestAnimationFrame(sample); else resolve();
      }
      requestAnimationFrame(sample);
    });
    const sorted = [...intervals].sort((a, b) => a - b);
    const meanMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    return { ...JSON.parse(document.body.dataset.lightTest), meanMs, fps: 1000 / meanMs, medianMs: sorted[90], p95Ms: sorted[171],
      heapMB: performance.memory?.usedJSHeapSize / 1e6, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, scrollY, viewportOffsetTop: visualViewport?.offsetTop,
      controls: document.querySelector('#light-controls').getBoundingClientRect().toJSON() };
  });
  await page.screenshot({ path: `${output}/${tier}.png` });
  results.push({ ...measurement, errors });
  await page.close();
}
await browser.close();
writeFileSync(`${output}/metrics.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
if (results.some(result => result.errors.length)) process.exitCode = 1;
