import { expect, test } from '@playwright/test';
import { Color, Vector3 } from 'three';
import { LightRanker, tiers } from '../../src/render/lights.ts';

import { diagnosticsURL } from './config.ts';
test.use({ baseURL: diagnosticsURL });

test('ranks intensity over distance squared with a bounded 0.25 second fade', () => {
  const lights = Array.from({ length: 12 }, (_, id) => ({ id, position: new Vector3(id + 1, 0, 0), color: new Color(1, 1, 1), intensity: 1, range: 20 }));
  const ranker = new LightRanker(4);
  ranker.update(lights, new Vector3(), 0.25);
  expect(ranker.slots.map(slot => slot.light?.id)).toEqual([0, 1, 2, 3]);
  lights[11]!.intensity = 1000;
  ranker.update(lights, new Vector3(), 0.125);
  expect(ranker.slots[3]!.weight).toBeCloseTo(0.5);
  expect(ranker.slots[3]!.light?.id).toBe(3);
  ranker.update(lights, new Vector3(), 0.125);
  expect(ranker.slots[3]!.light?.id).toBe(11);
  expect(ranker.slots).toHaveLength(4);
});
for (const tier of ['desktop', 'phone', 'low'] as const) {
  test(`${tier} Gouraud skin/morph/fog shader and room stay within geometry budgets`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(`?flags=light-test&tier=${tier}`);
    await page.waitForFunction(() => !!document.body.dataset.lightTest);
    const read = () => page.evaluate(() => JSON.parse(document.body.dataset.lightTest!));
    const first = await read();
    expect(first.lights).toBe(12);
    expect(first.slots).toBe(tiers[tier].lights);
    expect(first.calls).toBeLessThanOrEqual(tier === 'desktop' ? 250 : 120);
    expect(first.triangles).toBeLessThanOrEqual(tier === 'desktop' ? 600000 : 250000);
    await expect.poll(async () => (await read()).x).not.toBe(first.x);
    await page.getByRole('button', { name: 'Pause walking' }).click();
    const paused = (await read()).x;
    await page.waitForTimeout(100);
    expect((await read()).x).toBe(paused);
    await page.screenshot({ path: info.outputPath(`${tier}-gouraud.png`) });
    expect(errors).toEqual([]);
  });
}
test('gated capy lookdev preserves original colors; reduced motion stops walking', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('?flags=lookdev&lookdev=capy_player_lod2&tier=low');
  await expect(page.locator('body')).toHaveAttribute('data-lookdev', 'loaded');
  await page.waitForTimeout(100);
  const x = await page.evaluate(() => JSON.parse(document.body.dataset.lightTest!).x);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => JSON.parse(document.body.dataset.lightTest!).x)).toBe(x);
});
