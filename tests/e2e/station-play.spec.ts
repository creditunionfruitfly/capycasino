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
  await play();
  const spot=page.locator('[data-spot="1"]'),spin=page.getByRole('button',{name:'Spin',exact:true});
  await expect(spin).toBeDisabled();
  await spot.click();await page.locator('[data-remove="1"]').click();await expect(spin).toBeDisabled();
  await page.locator('#chip-tray [data-cents="500"]').click();await spot.click();
  await page.getByRole('button',{name:'Spin',exact:true}).click();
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
  await page.locator('[data-spot="Red"]').click();await page.locator('[data-spot="Odd"]').click();
  await page.getByRole('button',{name:'Spin',exact:true}).click();
  await expect(page.locator('#station-receipt')).toContainText('Stake CB$ 10');
  await page.getByRole('button',{name:'Leave',exact:true}).click();
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  await expect.poll(async()=>Number.isInteger((await read()).wagers['table-2.3_6.1'].round.grossCents),{timeout:90000}).toBe(true);
  const saved=await read(),round=saved.wagers['table-2.3_6.1'].round;
  expect(saved.balanceCents).toBe(10000-round.stakeCents+round.grossCents);
  expect(round.pieces.some((p:{kind:string})=>p.kind==='pocket')).toBe(true);
});

test('video poker uses quarter chips and keeps the focused card through a hold and draw',async({page,isMobile},info)=>{
  test.setTimeout(120000);
  if(!isMobile)await page.setViewportSize(desktopCaptureViewport);
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch();
    await route.fulfill({response,json:{...await response.json(),spawn:[-46.53,-17.33]}});
  });
  await page.goto('?stats=1&tier='+(isMobile?'phone':'desktop'));await enterResort(page);
  await page.locator('#floor-directory-button').click();
  await page.locator('#directory-game').selectOption('jacks-or-better');
  await page.locator('#directory-go').click();
  await expect(page.locator('#chip-tray')).toBeVisible({timeout:45000});
  await expect(page.locator('#station-stake')).toBeHidden();
  await page.locator('[data-spot="Hand"]').click();
  await expect(page.locator('#chip-total')).toHaveText('CB$ 0.25');
  await page.locator('#station-actions').getByText('Deal',{exact:true}).click();
  const first=page.locator('[data-card-index="1"]');
  await expect(first).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#station-actions button')).toBeEnabled();
  const card=await first.locator('canvas').getAttribute('aria-label');
  if(isMobile)await first.tap();else{await first.focus();await page.keyboard.press('Enter');}
  await expect(first).toHaveAttribute('aria-pressed','true');
  if(!isMobile)await expect(first).toBeFocused();
  await page.screenshot({path:info.outputPath('video-poker-hold.png')});
  await page.locator('#station-actions').getByText('Draw',{exact:true}).click();
  await expect(page.locator('#station-receipt')).toContainText('Gross');
  await expect(page.locator('.station-card').first()).toHaveAttribute('aria-label',card!);
});
