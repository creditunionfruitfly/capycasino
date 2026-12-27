import { test,expect } from '@playwright/test';
import { freshRun,type SaveData } from '../../src/core/player-run.ts';
import { adapterFor,resolveProfile } from '../../src/games/floor-catalog.ts';
import { wagerTransition } from '../../src/games/station-ledger.ts';
import { nextDueTicket } from '../../src/games/due-tickets.ts';
import { desktopCaptureViewport,enterResort,seedSave } from './guest.ts';
import { shiftTime } from './shift-time.ts';

test('a draw during work and the shift wage both reach the same Gazette once',async({page,isMobile},info)=>{
  test.skip(isMobile,'Touch settlement and the break are covered by the ten-shift test.');
  test.setTimeout(100_000);
  await page.setViewportSize(desktopCaptureViewport);
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch(),layout=await response.json();
    await route.fulfill({response,json:{...layout,spawn:layout.cashiers[0].position}});
  });
  const advance=await shiftTime(page);
  const run={...freshRun('dawn'),name:'Peach'};
  const profile=resolveProfile('keno')!,adapter=adapterFor(profile)!;
  const ticket=wagerTransition(run.seed,50007,{},{
    station:'keno-booth',sequence:0,step:0,profileId:'keno',
    selection:['3'],bet:profile.bets[0]!,stakeCents:profile.minCents,
  },profile,adapter,0);
  const draw=nextDueTicket(ticket.wagers,5400)!;
  const prize=wagerTransition(run.seed,ticket.balanceCents,ticket.wagers,draw.command,profile,adapter,5400);
  expect(prize.balanceCents).toBeGreaterThan(ticket.balanceCents);
  const key=await seedSave(page,{...run,wagers:ticket.wagers,balanceCents:ticket.balanceCents,ticks:2100});
  const saved=():Promise<SaveData>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  await page.goto('?stats=1&flags=labor,cash-out&tier=low');await enterResort(page);
  await page.locator('#floor-labor').click();
  await advance(0);
  await page.locator('#labor-gigs button').nth(4).click();
  await page.locator('#labor-play').click();await page.locator('#work-primary').click();
  await expect(page.locator('#work')).toHaveAttribute('data-view','playing');
  await advance(3600);
  await expect(page.locator('#work')).toHaveAttribute('data-view','paid');
  const expected=prize.balanceCents+15000;
  expect(await saved()).toMatchObject({balanceCents:expected,consecutiveLaborGigs:1,wagers:prize.wagers});
  await page.locator('#work-secondary').click();await page.locator('#close-labor').click();
  await expect(page.locator('#floor-labor')).toBeFocused();
  // Native focus can return one browser turn before the dialog close event.
  await expect.poll(async()=>{
    await advance(4);
    return page.locator('#sit-prompt').isVisible();
  }).toBe(true);
  await page.locator('#sit-prompt').click();await advance(10);
  await expect(page.locator('#cashier-confirm')).toBeVisible();
  await page.locator('#cashier-confirm').click();
  await expect(page.locator('#gazette-new')).toBeVisible();
  const closed=await saved();
  expect(closed.cashOut).toMatchObject({scoreCents:expected,balanceCents:expected});
  expect(closed.bestScoreCents).toBe(expected);
  await page.screenshot({path:info.outputPath('ticket-work-and-cage.png')});
  await page.reload();
  await expect(page.locator('#gazette-new')).toBeVisible({timeout:45000});
  expect(await saved()).toEqual(closed);
});
