import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const browser = await chromium.launch({ headless: true });
const cases = [
  { name: 'desktop', width: 1280, height: 800, tier: 'desktop' },
  { name: 'low-phone', width: 844, height: 390, tier: 'low' },
];
mkdirSync('art/review', { recursive: true });
for (const item of cases) {
  const page = await browser.newPage({ viewport: { width: item.width, height: item.height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:4195/capycasino/tools/art/lookdev.html?tier=${item.tier}`);
  await page.locator('body[data-ready="true"]').waitFor();
  const path = `art/review/${item.name}.png`;
  await page.screenshot({ path });
  writeFileSync(`${path}.prov.yaml`, [
    'source: public/assets/art/capy_player_lod2.glb',
    'tool: tools/art/capture-lookdev.mjs and Chromium',
    "date: '2026-12-10'",
    'license: original',
    'author_role: artist',
    `notes: ${item.width}x${item.height} ${item.tier} lookdev render.`,
    '',
  ].join('\n'));
  if (errors.length) throw new Error(`${item.name}: ${errors.join('; ')}`);
  console.log(`${item.name}: ${path}, no page errors`);
  await page.close();
}
await browser.close();
