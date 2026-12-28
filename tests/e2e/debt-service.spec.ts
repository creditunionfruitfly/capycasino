import {expect,test,type Locator,type Page} from '@playwright/test';
import {PlayClock} from '../../src/core/clock.ts';
import {freshRun,ticksPerMinute,type SaveData} from '../../src/core/player-run.ts';
import {ticksToCitrus} from '../../src/debt/vip.ts';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';
import {shiftTime} from './shift-time.ts';

test.describe.configure({timeout:150_000});
const url='?flags=debt,battle,vip&stats=1&tier=';
const saved=(page:Page,key:string):Promise<SaveData>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const use=(button:Locator,touch:boolean)=>touch?button.tap():button.press('Enter');
const ticks=(page:Page)=>page.locator('body').getAttribute('data-play-ticks');

async function near(page:Page,touch:boolean,at:[number,number]){
  await page.setViewportSize(touch?{width:720,height:400}:{width:1024,height:720});
  let cage=false;
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch(),layout=await response.json();
    const spawn=cage?layout.cashiers.find((c:{id:string})=>c.id==='main').position:at;
    await route.fulfill({response,json:{...layout,spawn}});
  });
  return async()=>{
    cage=true;
    await page.reload();
    await enterResort(page);
  };
}

test('a Citrus conversation opens a real spot, preserves the clock and posts a partial payment',async({page,isMobile},info)=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  // The desktop journey loads WebGL twice and captures both payment surfaces.
  if(!isMobile)test.setTimeout(240_000);
  const resumeAtCage=await near(page,isMobile,[-2.36,-14.57]);
  const advance=await shiftTime(page);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const key=await seedSave(page,{...freshRun('citrus-spot'),name:'Tangerine'});
  await page.goto(url+(isMobile?'phone':'desktop'));
  await enterResort(page);
  const talk=page.getByRole('button',{name:'Talk to The Big Cheese'});
  await expect(talk).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-play-ticks',/^\d+$/);
  if(isMobile)await talk.tap();else await page.keyboard.press('t');
  const ledger=page.locator('#pie-menu').getByRole('button',{name:'Ledger'});
  await expect(ledger).toBeVisible();
  if(isMobile)await ledger.tap();
  else{
    await page.keyboard.press('ArrowLeft');
    await expect(ledger).toBeFocused();
    await page.keyboard.press('Enter');
  }
  const book=page.locator('#black-book'),line=book.locator('#book-line');
  const button=(name:string)=>book.getByRole('button',{name,exact:true});
  await expect(book.locator('#book-title')).toHaveText('The Big Cheese');
  await expect(book).toContainText('Up front vig CB$ 1,000.00');
  const paused=await ticks(page);
  await advance(0);
  await use(button('Borrow CB$ 10,000.00'),isMobile);
  await expect(line).toContainText('+CB$ 10,000.00');
  // Freeze a rendered frame mid-slide. The UI also ships independently of
  // the optional actor staging, which contributes its own floor diagnostics.
  await advance(26);
  await expect(book).toHaveClass(/sliding/);
  const {debtScene,tier,calls,triangles}=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
  if(debtScene){
    expect(debtScene).toMatchObject({phase:'envelope',actor:'the-big-cheese',action:'envelope-slide'});
    console.log('Booth frame',tier,{calls,triangles});
    expect.soft(calls).toBeLessThanOrEqual(isMobile?120:250);
    expect.soft(triangles).toBeLessThanOrEqual(isMobile?250_000:600_000);
  }
  await page.screenshot({path:info.outputPath('debt-envelope.png')});
  await advance(26);
  await expect(book.locator('.book-cover h3')).toHaveText('CB$ 11,000.00');
  await expect(book.locator('.book-cover')).toContainText('CB$ 110,000.00');
  await expect(button('Next spot in 60∶00')).toBeDisabled();
  await expect(book.locator('.book-history')).toContainText('CB$ 10,000.00 + CB$ 1,000.00 vig');
  await page.screenshot({path:info.outputPath('debt-citrus.png')});
  const spot=await saved(page,key);
  expect(spot.balanceCents).toBe(11_000_000);
  expect(spot.ledger?.owed).toBe(1_100_000);
  expect(await ticks(page)).toBe(paused);

  // Use both repayment surfaces. The desktop guest returns on the same save
  // at the public cage and checks the actual score quoted on either side.
  if(!isMobile){
    // Keep the larger booth capture. Use the cashier suite's normal
    // desktop canvas for the second load and both cashier captures.
    await page.setViewportSize(desktopCaptureViewport);
    await resumeAtCage();
    await use(page.locator('#debt-tab'),false);
    await expect(book.locator('#book-title')).toHaveText('The black ledger');
    await expect(book.locator('.book-history')).toContainText('Spot + vig');
    await expect(button('Borrow CB$ 10,000.00')).toHaveCount(0);
    await page.screenshot({path:info.outputPath('debt-book.png')});
    await use(button('Public cage'),false);
    await expect(page.locator('#cashier-desk')).toHaveText('Cashier Cage',{timeout:30000});
    await expect(page.locator('#cashier-score')).toHaveText('CB$ 99,000.00');
    await use(page.locator('#cashier-pay'),false);
    await expect(book.locator('#book-title')).toHaveText('Repay at the cage');
  }
  const amount=book.getByLabel('Repayment in CB$');
  await amount.fill('11000.01');
  await use(button('Pay'),isMobile);
  await expect(line).toContainText('Enter a payment up to CB$ 11,000.00');
  expect((await saved(page,key)).ledger).toEqual(spot.ledger);
  await amount.fill('1250.25');
  await use(button('Pay'),isMobile);
  await expect(line).toContainText('−CB$ 1,250.25');
  await expect(book.locator('.book-cover h3')).toHaveText('CB$ 9,749.75');
  await expect(book.locator('.book-history')).toContainText('Payment');
  const paid=await saved(page,key);
  expect(paid.ledger?.entries.map(e=>[e.kind,e.cents])).toEqual([['spot',1_100_000],['repay',-125_025]]);
  expect(paid.balanceCents).toBe(10_874_975);
  expect(paid.ledger?.owed).toBe(974_975);
  if(isMobile)await page.screenshot({path:info.outputPath('debt-book.png')});
  else{
    await use(button('Close'),false);
    await expect(page.locator('#cashier-debt')).toHaveText('CB$ 9,749.75');
    await expect(page.locator('#cashier-balance')).toHaveText('CB$ 108,749.75');
    await expect(page.locator('#cashier-score')).toHaveText('CB$ 99,000.00');
    await page.screenshot({path:info.outputPath('debt-cage.png')});
  }
  expect(errors).toEqual([]);
});

test('the VIP rotation quotes the Citrus return and admits only an eligible guest',async({page,isMobile},info)=>{
  await near(page,isMobile,[-11.9,-9.25]);
  await page.emulateMedia({reducedMotion:'reduce'});
  const balanceCents=isMobile?25_000_000:24_999_999;
  await seedSave(page,{...freshRun('salon-visit'),name:'Citron',ticks:25*ticksPerMinute,balanceCents});
  await page.goto(url+'low');
  await enterResort(page);
  await expect(page.locator('body')).toHaveAttribute('data-play-ticks',/^\d+$/);
  if(!isMobile)await expect(page.locator('#vip-notice')).toBeVisible();
  await use(page.locator('#debt-tab'),isMobile);
  const book=page.locator('#black-book'),go=book.getByRole('button',{name:'Big Cheese · VIP'});
  await expect(book).toBeVisible();
  const seconds=Math.ceil(ticksToCitrus(Number(await ticks(page)))/PlayClock.hz);
  expect(seconds).toBeGreaterThan(15*60);
  expect(seconds).toBeLessThan(17*60);
  await expect(book).toContainText('Citrus return in '+Math.floor(seconds/60)+'∶'+String(seconds%60).padStart(2,'0')+' of play.');
  await expect(book.getByRole('button',{name:/Borrow/})).toHaveCount(0);
  if(!isMobile){
    await expect(go).toBeDisabled();
    await expect(book).toContainText('The Big Cheese is in the VIP lounge.');
    await expect(book).toContainText('CB$ 250,000');
    await expect(book.getByRole('button',{name:'Public cage'})).toBeEnabled();
    await page.screenshot({path:info.outputPath('debt-rope.png')});
  }else{
    await go.tap();
    await expect(book.locator('#book-title')).toHaveText('The Big Cheese',{timeout:45000});
    await expect(book.getByRole('button',{name:'Borrow CB$ 10,000.00'})).toBeEnabled();
    const {x,z}=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
    expect(x).toBeCloseTo(-13.35,1);
    expect(z).toBeCloseTo(-11.25,1);
    await page.screenshot({path:info.outputPath('debt-vip.png')});
  }
});
