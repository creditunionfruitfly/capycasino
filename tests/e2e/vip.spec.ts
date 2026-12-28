import {expect,test,type Page} from '@playwright/test';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';

async function byRope(page:Page,run:SaveData,phone:boolean) {
  await page.setViewportSize(phone?{width:480,height:270}:desktopCaptureViewport);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch();
    await route.fulfill({response,json:{...await response.json(),spawn:[-10.4,-9.25]}});
  });
  const key=await seedSave(page,{...run,name:'Fern'});
  await page.goto('?flags=vip,cash-out&tier=low&stats=1');
  await enterResort(page);
  await expect(page.locator('#vip-notice')).toBeVisible({timeout:30000});
  return key;
}

test('the rope blocks a guest one cent short and the Directory keeps public routes',async({page,isMobile},info)=>{
  test.setTimeout(150000);
  await byRope(page,{...freshRun('velvet'),balanceCents:24999999},isMobile);
  const notice=page.locator('#vip-notice');
  await expect(notice).toContainText('250,000');
  await expect(notice).toContainText('50,000');
  const client=isMobile?await page.context().newCDPSession(page):undefined;
  if(client){
    const r=(await page.locator('#stick').boundingBox())!,x=r.x+r.width/2,y=r.y+r.height/2;
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-30}]});
  }else await page.keyboard.down('w');
  const start=await page.evaluate(()=>Number(document.body.dataset.playTicks));
  await page.waitForFunction(t=>Number(document.body.dataset.playTicks)>=t+20,start,{timeout:45000});
  if(client)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await page.keyboard.up('w');
  const z=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!).z);
  expect(z).toBeLessThan(-9.5);
  expect(z).toBeGreaterThanOrEqual(-9.68);
  await expect(page.locator('#sit-prompt')).toBeHidden();
  await expect(notice).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('velvet-rope.png')});
  const press=(id:string)=>isMobile?page.locator(id).tap():page.locator(id).press('Enter');
  await press('#floor-directory-button');
  await expect(page.locator('#directory-game option')).toHaveCount(60);
  const select=page.locator('#directory-game'),go=page.locator('#directory-go');
  await page.locator('#directory-search').fill('VIP');
  await select.selectOption('vip-gold');
  await expect(go).toBeDisabled();
  await expect(go).toHaveText('VIP locked');
  await expect(page.locator('#directory-post')).toContainText('Primrose');
  await expect(page.locator('#directory-route')).toHaveAttribute('points','');
  await expect(page.locator('#directory-close')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('velvet-directory.png')});
  await press('#directory-clear');
  await select.selectOption('shoe-blackjack');
  await expect(go).toBeEnabled();
  await expect(page.locator('#directory-route')).not.toHaveAttribute('points','');
  await press('#directory-cashier');
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats!).station==='cashier-main',undefined,{timeout:30000});
});

test('an older guest can finish only their saved hand and leave the salon',async({page,isMobile})=>{
  test.skip(isMobile,'The rope, map and counter have a separate Phone case.');
  test.setTimeout(180000);
  const station='table--7.15_-18.4',profileId='vip-shoe-blackjack',p=resolveProfile(profileId)!;
  const run=freshRun('cashier');
  const {balanceCents,wagers}=wagerTransition(run.seed,run.balanceCents,{},{
    station,profileId,sequence:0,step:0,stakeCents:p.minCents,bet:p.bets[0]!,
  },p,adapterFor(p)!);
  const key=await byRope(page,{...run,balanceCents,wagers},false);
  await page.locator('#floor-directory-button').click();
  const select=page.locator('#directory-game'),go=page.locator('#directory-go');
  await select.selectOption('vip-double-blackjack');
  await expect(go).toHaveText('VIP locked');
  await select.selectOption(profileId);
  await expect(go).toHaveText('Return to wager');
  await go.click();
  await expect(page.locator('#station-receipt')).toContainText('In play',{timeout:90000});
  await page.getByRole('button',{name:'Stand',exact:true}).click();
  await expect(page.locator('#station-receipt')).toContainText('Gross',{timeout:30000});
  await expect(page.locator('#station-notice')).toContainText('Primrose');
  await expect(page.locator('#chip-tray')).toBeHidden();
  await expect(page.locator('#station-actions button')).toHaveCount(0);
  const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as SaveData,key);
  expect(saved.wagers[station]!.sequence).toBe(1);
  expect(saved.wagers[station]!.round!.grossCents).toBeDefined();
  await page.locator('#leave-seat').click();
  await page.getByRole('button',{name:'Return to main pit'}).click();
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats!).z> -9.68,undefined,{timeout:90000});
});
