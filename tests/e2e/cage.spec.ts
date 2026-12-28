import { expect, test, type Page } from '@playwright/test';
import { freshRun, type SaveData } from '../../src/core/player-run.ts';
import { adapterFor, resolveProfile } from '../../src/games/floor-catalog.ts';
import { wagerTransition } from '../../src/games/station-ledger.ts';
import { desktopCaptureViewport, enterResort, seedSave } from './guest.ts';

const flags = '?stats=1&flags=cash-out';
const saved = (page: Page, key: string): Promise<SaveData> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
async function nearWindow(page: Page, id = 'main', distance = 0) {
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/, async route => {
    const response = await route.fetch(), layout = await response.json();
    const spawn = layout.cashiers?.find((c: {id: string}) => c.id === id).position ??
      (id === 'main' ? [-11.8,22.85] : [-7.9,-22.9]);
    await route.fulfill({ response, json: { ...layout, spawn: [spawn[0]+distance, spawn[1]] } });
  });
}
async function directoryVisit(page: Page, touch: boolean) {
  const open = page.locator('#floor-directory-button'), walk = page.getByRole('button', { name: 'Walk to nearest cashier' });
  if (touch) await open.tap(); else await open.press('Enter');
  await expect(page.locator('#directory-game option')).toHaveCount(60);
  if (touch) await walk.tap(); else await walk.press('Enter');
  await expect(page.locator('#cashier')).toBeVisible({timeout: 90000});
}

test('walks to a teller, cancels, closes a daily run and registers again without sharing its settlement', async ({page,isMobile},info) => {
  test.setTimeout(180000);
  await page.setViewportSize(isMobile ? {width:480,height:270} : desktopCaptureViewport);
  await nearWindow(page,'main',2);
  await page.clock.setFixedTime(new Date('2026-01-19T12:00:00Z'));
  await page.goto(flags+'&seed=daily&tier=low');
  await enterResort(page,'Clover');
  await directoryVisit(page,isMobile);
  await expect(page.locator('#cashier-desk')).toHaveText('Cashier Cage');
  await expect(page.locator('#cashier-back')).toBeFocused();
  await expect(page.locator('#cashier-score')).toHaveText('CB$ 100,000.00');
  await expect(page.locator('#cashier-debt')).toHaveText('CB$ 0.00');
  await expect(page.locator('#cashier-confirm')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('cashier.png')});
  if (isMobile) await page.locator('#cashier-back').tap(); else await page.keyboard.press('Escape');
  await expect(page.locator('#view')).toBeFocused();
  await expect(page.locator('#sit-prompt')).toContainText('Cash out');
  if (isMobile) await page.locator('#sit-prompt').tap(); else await page.keyboard.press('e');
  await expect(page.locator('#cashier-back')).toBeFocused();
  if (isMobile) await page.locator('#cashier-confirm').tap();
  else { await page.keyboard.press('Tab'); await expect(page.locator('#cashier-confirm')).toBeFocused(); await page.keyboard.press('Enter'); }
  const start = page.locator('#gazette-new');
  await expect(start).toBeFocused();
  await expect(page.locator('#cashier-title')).toHaveText('Capy Gazette');
  await expect(page.locator('#cashier-note')).toContainText('Clover cashed out');
  const caption = page.locator('#cashier-note [role="status"]');
  await expect(caption).toHaveText('[the band signs off with a short brass chord]');
  await expect(page.locator('#cashier-seed')).toContainText('daily:2026-01-19');
  await expect(page.locator('#cashier-best')).toHaveText('CB$ 100,000.00');
  await expect(start).toBeInViewport({ ratio:1 });
  await page.screenshot({path:info.outputPath('gazette.png')});
  await page.reload();
  await expect(start).toBeVisible({timeout:45000});
  await expect(page.locator('#cashier-edition')).toHaveText('Run № 1');
  await expect(caption).toHaveCount(0);
  await expect(page.locator('#floor-hud')).toBeHidden();
  await page.locator('#cashier-back').click();
  await page.locator('#intro-guide').click();
  await page.locator('#four-color-deck').uncheck();
  await page.locator('#close-guide').click();
  await page.locator('#enter').click();
  await start.click();
  await page.locator('#cancel-name').click();
  await expect(start).toBeFocused();
  await start.click();
  await expect(page.locator('#run-seed')).toHaveText('daily:2026-01-19');
  await enterResort(page,'Clover');
  await expect(page.locator('#four-color-deck')).not.toBeChecked();
  await directoryVisit(page,isMobile);
  await expect(page.locator('#cashier-edition')).toHaveText('Run № 2');
  await expect(page.locator('#cashier-best')).toHaveText('CB$ 100,000.00');
  await expect(page.locator('#cashier-confirm')).toBeEnabled();
});

for (const [station, profileId, desk] of [
  ['table--7.15_-18.4','vip-shoe-blackjack','vip'], ['keno-booth','keno','main'],
  ['bank--43.55_19.1-9','jacks-or-better','main'],
] as const) {
  test('returns the guest to the original '+profileId+' wager before closing', async ({page,isMobile}, info) => {
    test.skip(isMobile, 'The daily run covers landscape touch.');
    test.setTimeout(180000);
    await page.setViewportSize(desktopCaptureViewport);
    await nearWindow(page,desk);
    const p = resolveProfile(profileId)!, run = { ...freshRun('cashier'), name:'Pepper' };
    const command={station,profileId,sequence:0,step:0,stakeCents:p.minCents,bet:p.bets[0]!,selection:['10']};
    const open=wagerTransition(run.seed,desk==='vip'?25100000:run.balanceCents,{},command,p,adapterFor(p)!);
    const poker=profileId==='jacks-or-better';
    const {wagers,balanceCents}=poker?wagerTransition(run.seed,open.balanceCents,open.wagers,
      {...command,sequence:1,action:'Hold 1'},p,adapterFor(p)!):open;
    const key = await seedSave(page,{...run,schemaVersion:4,balanceCents,wagers});
    await page.goto(flags+(desk==='vip'?',vip':'')+'&tier=low&seed=cashier');
    await enterResort(page);
    await page.locator('#sit-prompt').click();
    await expect(page.locator('#cashier-confirm')).toBeHidden();
    await expect(page.locator('#cashier-pending')).toContainText(poker?'held cards, then choose Draw':desk==='vip'?'Stand':'of play');
    const ticks = await page.locator('body').getAttribute('data-play-ticks');
    await page.screenshot({path:info.outputPath('open-'+profileId+'.png')});
    expect(await page.locator('body').getAttribute('data-play-ticks')).toBe(ticks);
    await page.getByRole('button',{name:'Return to '+p.title}).click();
    await expect(page.locator('#station-receipt')).toContainText('In play',{timeout:90000});
    expect((await saved(page,key)).wagers[station]).toEqual(wagers[station]);
    if (poker) {
      await expect(page.locator('[data-card-index="1"]')).toHaveAttribute('aria-pressed','true');
      await page.getByRole('button',{name:'Draw',exact:true}).click();
      await expect(page.locator('#station-receipt')).toContainText('Gross');
    }
    if (desk==='main') return;
    await page.getByRole('button',{name:'Stand',exact:true}).click();
    await expect(page.locator('#station-receipt')).toContainText('Gross');
    const settled = await saved(page,key);
    await directoryVisit(page,false);
    await expect(page.locator('#cashier-desk')).toHaveText('VIP Cashier');
    await page.locator('#cashier-confirm').click();
    await expect(page.locator('#gazette-new')).toBeVisible();
    const closed = await saved(page,key);
    expect(closed.cashOut?.scoreCents).toBe(settled.balanceCents);
    expect(closed.wagers[station]).toEqual(settled.wagers[station]);
    await page.reload();
    await expect(page.locator('#gazette-new')).toBeVisible({timeout:45000});
    expect(await saved(page,key)).toEqual(closed);
  });
}

test('a full fallback store or a newer tab prevents closure and leaves the committed run readable', async ({page,isMobile}) => {
  test.skip(isMobile,'Storage arbitration is shared.');
  await page.setViewportSize(desktopCaptureViewport);
  await nearWindow(page);
  const key = await seedSave(page,{...freshRun('first'),name:'Cedar'});
  await page.goto(flags);
  await enterResort(page);
  await page.locator('#sit-prompt').click();
  const prior = await saved(page,key);
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v) {
      if (k === key) { Storage.prototype.setItem = write; throw Error('Quota'); }
      write.call(this,k,v);
    };
  },key);
  await page.locator('#cashier-confirm').click();
  await expect(page.locator('#cashier-error')).toContainText('could not be saved');
  await expect(page.locator('#cashier-note [role="status"]')).toHaveCount(0);
  expect(await saved(page,key)).toEqual(prior);
  const other = { ...prior, runNumber:2 };
  await page.evaluate(({key,raw}) => localStorage.setItem(key,raw),{key,raw:JSON.stringify(other)});
  await page.locator('#cashier-confirm').click();
  await expect(page.locator('#cashier-error')).toContainText('Another tab');
  await expect(page.locator('#gazette-new')).toBeHidden();
  expect(await saved(page,key)).toEqual(other);
});
