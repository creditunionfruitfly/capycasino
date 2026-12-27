import { expect,test } from '@playwright/test';
import { freshRun } from '../../src/core/player-run.ts';
import { enterResort,seedSave,desktopCaptureViewport } from './guest.ts';
import { shiftTime } from './shift-time.ts';

test('a paused or abandoned shift never pays and a failed wage can be retried once',async({page,isMobile})=>{
  test.setTimeout(120_000);
  await page.setViewportSize(isMobile?{width:568,height:320}:desktopCaptureViewport);
  const advance=await shiftTime(page);
  const key=await seedSave(page,{...freshRun('breakroom'),name:'Berry',ticks:100});
  await page.addInitScript(key=>{
    const original=Storage.prototype.setItem;
    let fail=true;
    Storage.prototype.setItem=function(k,value){
      if(k===key&&fail&&JSON.parse(value).consecutiveLaborGigs>0){
        fail=false;throw new DOMException('Storage full','QuotaExceededError');
      }
      original.call(this,k,value);
    };
  },key);
  await page.goto('?flags=labor&tier=low&stats=1');
  await enterResort(page);
  const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  const body=page.locator('body'),board=page.locator('#labor-board'),modal=page.locator('#work');
  const ticks=()=>body.getAttribute('data-play-ticks');
  const play=async()=>{
    await page.locator('#labor-play').click();
    await expect(modal).toHaveAttribute('data-view','intro');
    await page.locator('#work-primary').click();
    await expect(modal).toHaveAttribute('data-view','playing');
  };
  await page.locator('#floor-labor').click();
  await page.locator('#labor-gigs button:last-child').click();
  await advance(0);
  await play();
  const can=page.locator('#work-pad button');
  await can.focus();
  await page.keyboard.down('Enter');await advance(8);await page.keyboard.down('Enter');
  await expect(can).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await expect(modal).toHaveAttribute('data-view','paused');
  const paused=await ticks();
  await advance(450);expect(await ticks()).toBe(paused);
  await page.keyboard.up('Enter');await page.locator('#work-primary').click();
  await expect(can).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#work-goals')).not.toContainText('×');
  if(isMobile){
    await page.setViewportSize({width:320,height:568});
    await expect(page.locator('#work-primary')).toBeDisabled();
    await page.locator('#work-secondary').click();
    await expect(board).toBeHidden();
    await page.setViewportSize({width:568,height:320});
    await expect(page.locator('#rotate')).toBeHidden();
    await page.locator('#floor-labor').click();
  }else{
    await page.keyboard.press('Escape');
    await page.locator('#work-secondary').click();
  }
  expect(await saved()).toMatchObject({consecutiveLaborGigs:0,balanceCents:10000000});
  await page.locator('#labor-gigs button').nth(6).click();
  await play();
  const start=Number(await ticks());
  await page.locator('#work-pad button').first().focus();
  await page.keyboard.down('Enter');await advance(110);
  await page.keyboard.down('Enter');await advance(6);
  await expect(page.locator('#work-goals span').last()).toHaveAttribute('data-mark','undefined');
  await page.keyboard.up('Enter');
  await advance(3483);
  await expect(modal).toHaveAttribute('data-view','playing');
  expect(Number(await ticks())).toBe(start+3599);
  await expect(page.locator('#work-request')).toContainText('Pay in 1s');
  await expect(page.locator('#work-readout')).not.toContainText('Pay in');
  await advance(5);
  await expect(modal).toHaveAttribute('data-view','failed');
  expect(Number(await ticks())).toBe(start+3600);
  expect(await saved()).toMatchObject({consecutiveLaborGigs:0,balanceCents:10000000});
  await page.getByRole('button',{name:'Retry wage'}).click();
  await expect(modal).toHaveAttribute('data-view','paid');
  expect(await saved()).toMatchObject({consecutiveLaborGigs:1,balanceCents:10015000,lastLaborCompletionTick:start+3600});
  await page.keyboard.press('Escape');
  await expect(board).toBeVisible();
  await page.reload();await enterResort(page);
  await expect(page.locator('#player-balance')).toHaveText('CB$ 100,150');
});
