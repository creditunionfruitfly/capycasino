import {expect,test} from '@playwright/test';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';

test('settles a real wheel wager from the directory and keeps the receipt through Leave and reload',async({page,isMobile},info)=>{
  test.setTimeout(180_000);
  if(!isMobile)await page.setViewportSize(desktopCaptureViewport);
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch();await route.fulfill({response,json:{...await response.json(),spawn:[-4.75,18.3]}});
  });
  const key=await seedSave(page,{schemaVersion:3,name:'Hazel',seed:'public-wheel',balance:100.01,ticks:30,
    heat:0,coolingTicks:0,consecutiveLosses:0,consecutiveLaborGigs:0,lastLaborCompletionTick:0});
  await page.goto('?flags=big-six&stats=1&tier='+(isMobile?'phone':'desktop'));await enterResort(page);
  const play=async()=>{
    await page.locator('#floor-directory-button').click();
    await page.locator('#directory-game').selectOption('money-wheel');
    await page.locator('#directory-go').click();
    await expect(page.locator('#station-game')).toBeVisible({timeout:45_000});
  };
  await play();await page.locator('#station-stake').fill('5');await page.getByRole('button',{name:'Spin',exact:true}).click();
  await expect(page.locator('#station-receipt')).toContainText('Gross');
  const data=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  const round=data.wagers['big-six'].round;
  expect(round.stakeCents).toBe(500);expect(data.balanceCents).toBe(9501+round.grossCents);
  await expect(page.locator('#station-result')).toContainText(round.pieces[0].value);
  await expect(page.getByRole('button',{name:'Leave',exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('money-wheel.png')});
  await page.getByRole('button',{name:'Leave',exact:true}).click();
  await page.reload();await enterResort(page);await play();
  await expect(page.locator('#station-result')).toContainText(round.pieces[0].value);
  expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).wagers['big-six'].round,key)).toEqual(round);
});

test('credits a linked draw after Leave while occupied floor stations are also saving',async({page,isMobile})=>{
  test.skip(isMobile,'The wheel test covers the mobile touch rail.');
  test.setTimeout(150_000);await page.setViewportSize(desktopCaptureViewport);
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch();await route.fulfill({response,json:{...await response.json(),spawn:[2.3,8.78]}});
  });
  const key=await seedSave(page,{schemaVersion:3,name:'Fern',seed:'shared-clock',balance:100,ticks:218,
    heat:0,coolingTicks:0,consecutiveLosses:0,consecutiveLaborGigs:0,lastLaborCompletionTick:0});
  await page.goto('?flags=roulette-single-zero&stats=1&tier=low');await enterResort(page);
  await page.locator('#floor-directory-button').click();await page.locator('#directory-game').selectOption('euro-roulette');
  await page.locator('#directory-go').click();
  await expect(page.locator('#station-game')).toBeVisible({timeout:45000});
  await page.getByRole('button',{name:'Spin',exact:true}).click();
  await expect(page.locator('#station-receipt')).toContainText('Stake');
  await page.getByRole('button',{name:'Leave',exact:true}).click();
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  await expect.poll(async()=>Number.isInteger((await read()).wagers['table-2.3_6.1'].round.grossCents),{timeout:90000}).toBe(true);
  const saved=await read(),round=saved.wagers['table-2.3_6.1'].round;
  expect(saved.balanceCents).toBe(10000-round.stakeCents+round.grossCents);
  expect(round.pieces.some((p:{kind:string})=>p.kind==='pocket')).toBe(true);
});
