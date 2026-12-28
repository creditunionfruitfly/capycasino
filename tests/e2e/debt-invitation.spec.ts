import {expect,test} from '@playwright/test';
import {freshRun,ticksPerMinute,type SaveData} from '../../src/core/player-run.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {drawKeno} from '../../src/games/ticket-board.ts';
import {luckyReceipt} from '../../src/heat/watch.ts';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';

test('one settled net win earns Primrose’s invitation and opens the occupied VIP booth on the normal floor',async({page,isMobile},info)=>{
  test.skip(isMobile,'The phone journey uses the exact balance threshold.');
  test.setTimeout(180000);
  await page.setViewportSize(desktopCaptureViewport);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch();
    await route.fulfill({response,json:{...await response.json(),spawn:[-11.9,-9.25]}});
  });
  // Find a genuine winning Keno ticket without also opening a Heat scene.
  // The simulation settles the scheduled draw, invitation and receipt.
  const station='keno-booth',p=resolveProfile('keno')!;
  const seed=Array.from({length:32},(_,i)=>'velvet list '+i).find(s=>
    !luckyReceipt(s,station,p.gameId,{id:1,stakeCents:50000,grossCents:5600000}))!;
  const g=freshRun(seed);
  const wager=wagerTransition(seed,g.balanceCents,{},{
    station,profileId:p.id,bet:p.bets[0]!,sequence:0,step:0,stakeCents:50000,
    selection:drawKeno(seed,8).slice(0,4).map(String),
  },p,adapterFor(p)!,23*ticksPerMinute);
  expect(wager.round.privateState.dueTick).toBe(24*ticksPerMinute);
  const key=await seedSave(page,{...g,name:'Peony',balanceCents:wager.balanceCents,wagers:wager.wagers,ticks:24*ticksPerMinute});
  const saved=():Promise<SaveData>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  await page.goto('?stats=1&tier=low');
  await enterResort(page);
  const tab=page.locator('#debt-tab'),book=page.locator('#black-book');
  await expect(tab).toContainText('VIP invitation',{timeout:30000});
  const settled=await saved();
  expect(settled.balanceCents).toBe(15550000);
  expect(settled.ledger).toMatchObject({invited:true,unread:true,hands:1,biggest:5550000});
  await tab.click();
  await expect(book.locator('#book-line')).toContainText('velvet list');
  await expect.poll(async()=>(await saved()).ledger?.unread).toBe(false);
  const go=book.getByRole('button',{name:'Big Cheese · VIP'});
  await expect(go).toBeEnabled();
  await page.screenshot({path:info.outputPath('debt-invitation.png')});
  await go.click();
  await expect(book.locator('#book-title')).toHaveText('The Big Cheese',{timeout:45000});
  await book.getByRole('button',{name:'Borrow CB$ 10,000.00'}).click();
  await expect(book.locator('.book-cover h3')).toHaveText('CB$ 11,000.00');
  await book.getByRole('button',{name:'Max'}).click();
  await book.getByRole('button',{name:'Pay',exact:true}).click();
  await expect(book.locator('#book-line')).toContainText('Square.');
  const clear=await saved();
  expect(clear.balanceCents).toBe(15450000);
  expect(clear.ledger).toMatchObject({invited:true,owed:0,hands:1});
  await page.reload();
  await enterResort(page);
  await expect(page.locator('#vip-notice')).toBeHidden();
  await tab.click();
  await expect(go).toBeEnabled();
  await expect(book.locator('.book-cover')).toContainText('Invited');
  expect((await saved()).ledger).toEqual(clear.ledger);
});
