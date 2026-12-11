/* global document */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { enterResort, seedSave } from '../../../tests/e2e/guest.ts';

const baseURL = process.env.LIVE_URL ?? 'http://127.0.0.1:4195/capycasino/';
const output = process.argv[2] ?? 'art/review/resort';
const views = [
  { tier: 'desktop', width: 1100, height: 650, station: 'table--4.5_9.4' },
  { tier: 'phone', width: 844, height: 390, station: 'table-2.3_6.1' },
  { tier: 'low', width: 568, height: 320, station: 'table--4.5_9.4' },
];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  for (const { tier, width, height, station } of views) {
    const handheld = tier !== 'desktop';
    const page = await browser.newPage({ baseURL, viewport: { width, height }, deviceScaleFactor: 1, hasTouch: handheld, isMobile: handheld, reducedMotion: 'reduce' });
    // Substitute only the spawn point. The station, approach, chair and camera run normally.
    await page.route('**/assets/art/resort/layout.json*', async route => {
      const response = await route.fetch();
      const layout = await response.json();
      const seat = layout.stations.find(item => item.id === station).seats[0];
      await route.fulfill({ response, json: { ...layout, spawn: seat.exit } });
    });
    await seedSave(page, { schemaVersion: 2, name: 'Linden', seed: 'table-preview', ticks: 0, balance: 81234, heat: 0, coolingTicks: 0, consecutiveLosses: 1 });
    await page.goto(`?stats=1&tier=${tier}`);
    await enterResort(page);
    const sit = page.getByRole('button', { name: /sit at/i });
    await sit.waitFor();
    if (handheld) await sit.tap();
    else await page.keyboard.press('e');
    await page.waitForFunction(id => {
      const stats = JSON.parse(document.body.dataset.floorStats || '{}');
      return stats.seatPhase === 'seated' && stats.station === id;
    }, station);
    const chip = page.getByRole('combobox', { name: /chip denomination/i });
    const decision = page.getByRole('button', { name: tier === 'phone' ? 'Black' : 'Stand', exact: true });
    const add = page.getByRole('button', { name: 'Add chip', exact: true });
    await chip.selectOption('25');
    if (handheld) { await decision.tap(); await add.tap(); }
    else { await decision.click(); await add.click(); }
    await page.mouse.move(0, 0);
    if (handheld) await page.waitForTimeout(500); // Let the native tap highlight fade.
    const file = join(output, `table-bars-${tier}.jpg`);
    await page.screenshot({ path: file, quality: 82 });
    await writeFile(file + '.prov.yaml', [
      'source: Original in-game seated table preview with example cards or public wheel state',
      'tool: tools/art/resort/capture-table-bars.mjs using Chromium SwiftShader',
      `date: '${new Date().toISOString().slice(0, 10)}'`,
      'license: original',
      'author_role: artist',
      `settings: ${tier} tier, ${width}x${height}, seat 0 at ${station}, reduced motion`,
      '',
    ].join('\n'));
    console.log(tier, station, `${width}×${height}`);
    await page.close();
  }
} finally { await browser.close(); }
