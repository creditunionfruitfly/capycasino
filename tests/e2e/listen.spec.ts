import { test, expect } from '@playwright/test';

import { diagnosticsURL } from './config.ts';
test.use({ baseURL: diagnosticsURL });

test('auditions authored lounge render behind listen and audio flags', async ({ page }) => {
  await page.goto('?listen=lounge_m0');
  await expect(page.getByRole('region', { name: 'Music audition' })).toHaveCount(0);
  await page.goto('?listen=lounge_m0&flags=listen,audio');
  const audio = page.locator('audio');
  await expect(audio).toHaveAttribute('preload', 'none');
  await audio.evaluate(async (element: HTMLAudioElement) => { await element.play(); });
  await expect(page.getByRole('status')).toContainText('Playing lounge_m0');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0.2);
  const result = await audio.evaluate((element: HTMLAudioElement) => ({ duration: element.duration, source: element.currentSrc, paused: element.paused }));
  expect(result.duration).toBeGreaterThanOrEqual(15);
  expect(result.duration).toBeLessThan(15.1);
  expect(result.source).toContain('/assets/audio/music/lounge-eight-bars.');
  expect(result.paused).toBe(false);
  // The actual browser decoder must produce audible samples, not a silent placeholder.
  const rms = await audio.evaluate(async (element: HTMLAudioElement) => {
    const context = new AudioContext();
    try {
      const response = await fetch(element.currentSrc);
      const decoded = await context.decodeAudioData(await response.arrayBuffer());
      const samples = decoded.getChannelData(0);
      return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
    } finally { await context.close(); }
  });
  expect(rms).toBeGreaterThan(0.01);
  await page.screenshot({ path: test.info().outputPath('listen-playing.png') });
});

test('auditions a single Labor sound and shows its caption after a gesture', async ({ page, isMobile }) => {
  const sheets: string[] = [];
  page.on('request', request => { if (request.url().includes('sfx/labor.wav')) sheets.push(request.url()); });
  await page.goto('?listen=stem-tick&flags=listen,audio');
  const panel = page.getByRole('region', { name: 'Labor sound audition' });
  const button = panel.getByRole('button', { name: 'Play stem tick' });
  await expect(button).toBeEnabled();
  expect(sheets).toHaveLength(0);
  if (isMobile) await button.tap();
  else await button.click();
  await expect(panel.getByRole('status')).toHaveText('[ribbon approaches]');
  await expect(button).toBeEnabled();
  expect(sheets).toHaveLength(1);
  await page.screenshot({ path: test.info().outputPath('listen-stem-tick.png') });
});
