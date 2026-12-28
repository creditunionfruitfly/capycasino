import { expect, test } from '@playwright/test';
import catalog from '../../data/jobs.json' with { type: 'json' };
import { desktopCaptureViewport, enterResort, seedSave } from './guest.ts';

const active=catalog.jobs.every(job=>job.status==='playable');

test('browses all eight Labor gigs and resumes the same run', async ({ page, isMobile }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize(isMobile ? { width: 568, height: 320 } : desktopCaptureViewport);
  const requests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/art/labor/')) requests.push(request.url());
  });
  const key = await seedSave(page, { schemaVersion: 3, seed: 'labor-board', name: 'Cedar', ticks: 35_000,
    balance: 64321, heat: 17, coolingTicks: 0, consecutiveLosses: 1,
    consecutiveLaborGigs: 9, lastLaborCompletionTick: 32_400 });
  await page.goto('?stats=1');
  await enterResort(page);
  const launcher = page.getByRole('button', { name: 'Labor', exact: true });
  const board = page.getByRole('dialog', { name: 'Labor board' });
  const gigs = board.getByRole('group', { name: 'Gigs' }).getByRole('button');
  const detail = board.getByRole('status');
  const place = (await page.locator('.place').boundingBox())!, button = (await launcher.boundingBox())!;
  expect(button.x).toBe(place.x);
  expect(button.y - place.y - place.height).toBeGreaterThanOrEqual(0);
  expect(button.y - place.y - place.height).toBeLessThanOrEqual(8);
  expect(button.height).toBeGreaterThanOrEqual(44);
  if (isMobile) expect(button.y + button.height).toBeLessThan((await page.locator('#stick').boundingBox())!.y);
  expect(requests).toEqual([]);
  if (!isMobile) {
    // Follow the displayed order from the guest card to the Labor launcher.
    const eye = page.getByRole('button', { name: 'Heat details and dealer options', exact: true });
    await page.keyboard.press('Tab');
    await expect(eye).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#heat-close')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(eye).toBeFocused();
  }
  await page.keyboard.down('w');
  if (isMobile) await launcher.tap();
  else {
    await page.keyboard.press('Tab');
    await expect(launcher).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(board).toHaveAccessibleDescription('After 10 shifts, take a 60-minute break in play time.');
  await expect(gigs).toHaveCount(8);
  await expect(gigs.first()).toBeFocused();
  const pose = () => page.evaluate(() => {
    const { x, z, yaw, seatPhase } = JSON.parse(document.body.dataset.floorStats!);
    return { x, z, yaw, seatPhase };
  });
  const ticks = () => page.locator('body').getAttribute('data-play-ticks');
  const time = await ticks(), frozen = await pose();
  for (const [index, job] of catalog.jobs.entries()) {
    const card = gigs.nth(index);
    await expect(card).toHaveAccessibleName(job.displayName);
    if (isMobile) await card.tap();
    else { if (index) await page.keyboard.press('Tab'); await expect(card).toBeFocused(); await page.keyboard.press('Space'); }
    await expect(detail).toContainText(job.prompt);
    if(job.status==='playable'){
      await expect(board.getByRole('button',{name:'Play',exact:true})).toBeVisible();
      await expect(detail).not.toContainText('Coming soon');
    }else await expect(detail.getByText('Coming soon', { exact: true })).toBeVisible();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    const image = card.locator('img');
    await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const url = new URL(await image.evaluate(img => (img as HTMLImageElement).currentSrc));
    expect(url.pathname).toBe(new URL(job.thumbnail, page.url()).pathname);
    expect(url.searchParams.get('v')).toBeTruthy();
  }
  expect(requests).toHaveLength(8);
  const box = (await board.boundingBox())!, viewport = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThan(2);
  expect(await board.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('labor-board.png') });
  await page.keyboard.press('e'); await page.keyboard.press('ArrowRight');
  expect(await ticks()).toBe(time);
  expect(await pose()).toEqual(frozen);
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused(); await expect(page.locator('#guide')).toBeHidden();
  await page.keyboard.down('w'); // Auto-repeat of the key held when the board opened.
  await page.waitForFunction(start => Number(document.body.dataset.playTicks) > Number(start) + 2, time);
  expect(await pose()).toEqual(frozen);
  await page.keyboard.up('w');
  await launcher.click();
  await expect(detail).toHaveText(active?'Choose a gig to see how to play. A full shift takes two minutes.':
    'All eight gigs are coming soon. Choose one to preview.',{useInnerText:true});
  await board.getByRole('button', { name: 'Close' }).click();
  await expect(launcher).toBeFocused();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.mouse.click(button.x + 8, button.y + 8);
  await expect(board).toBeHidden();
  await expect(page.locator('#guide')).toBeVisible();
  await page.getByRole('button', { name: 'Return to title' }).click();
  await expect(launcher).toBeHidden();
  await page.getByRole('button', { name: 'Enter the casino' }).click();
  await launcher.click(); await expect(gigs).toHaveCount(8);
  await page.keyboard.press('Escape');
  await expect(page.locator('#player-balance')).toHaveText('CB$ 64,321');
  await page.reload(); await enterResort(page);
  await launcher.click();
  await expect(board).toHaveAccessibleDescription('After 10 shifts, take a 60-minute break in play time.');
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key))
    .toMatchObject({ name: 'Cedar', seed: 'labor-board', balanceCents: 6432100, consecutiveLosses: 1,
      consecutiveLaborGigs: 9, lastLaborCompletionTick: 32_400 });
});

test('shows the saved Labor break while all eight gigs stay browsable', async ({ page, isMobile }, info) => {
  await page.setViewportSize(isMobile ? { width: 568, height: 320 } : desktopCaptureViewport);
  // A SwiftShader capture took 24 s between the two real page loads in #91.
  if (!isMobile) test.setTimeout(120_000);
  const key = await seedSave(page, { schemaVersion: 3, seed: 'labor-break', name: 'Cedar', ticks: 90_000,
    balance: 64321, heat: 0, coolingTicks: 0, consecutiveLosses: 1,
    consecutiveLaborGigs: 10, lastLaborCompletionTick: 36_000 });
  await page.goto('?stats=1');
  await enterResort(page);
  const board = page.getByRole('dialog', { name: 'Labor board' });
  await page.getByRole('button', { name: 'Labor', exact: true }).click();
  await expect(board).toHaveAccessibleDescription('After 10 shifts, take a 60-minute break in play time. 30 min remaining.');
  for (const job of catalog.jobs) {
    await board.getByRole('button', { name: job.displayName }).click();
    await expect(board.getByRole('status')).toContainText(active?'On break':'Coming soon');
    await expect(page.locator('#labor-play')).toBeHidden();
  }
  expect(await board.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('labor-break.png') });
  await page.keyboard.press('Escape');
  await page.reload();
  await enterResort(page);
  await page.getByRole('button', { name: 'Labor', exact: true }).click();
  await expect(board).toHaveAccessibleDescription(/30 min remaining/);
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).toMatchObject({
    consecutiveLaborGigs: 10, lastLaborCompletionTick: 36_000, balanceCents: 6432100 });
});
