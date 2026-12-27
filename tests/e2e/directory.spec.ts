import {expect,test} from '@playwright/test';
import {desktopCaptureViewport,enterResort} from './guest.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};

test('previews a walk, clears a failed search and yields to manual movement',async({page,isMobile},info)=>{
  test.setTimeout(120_000);
  await page.setViewportSize(isMobile?{width:568,height:320}:desktopCaptureViewport);
  await page.emulateMedia({reducedMotion:isMobile?'reduce':'no-preference'});
  await page.goto('?stats=1&tier='+(isMobile?'low':'desktop'));
  await enterResort(page);
  await page.locator('#floor-directory-button').click();
  const ticks=await page.locator('body').getAttribute('data-play-ticks');
  const search=page.getByRole('searchbox'),game=page.locator('#directory-game'),go=page.locator('#directory-go');
  const route=page.locator('#directory-route');
  await search.fill('missing game');
  await expect(game).toBeDisabled();
  await expect(go).toBeDisabled();
  await expect(route).toHaveAttribute('points','');
  await page.getByRole('button',{name:'Clear search'}).click();
  await expect(game.locator('option')).toHaveCount(Object.keys(programs.profiles).length);
  await search.fill('jacks');
  await expect(game).toHaveValue('jacks-or-better');
  await expect(route).toHaveAttribute('points',/^0,22 \S+ \S+/);
  await expect(page.locator('#directory-distance')).toHaveText(/\d+ m walk/);
  await expect(go).toBeInViewport({ratio:1});
  await expect(page.locator('#directory-close')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('directory-route.png')});
  expect(await page.locator('body').getAttribute('data-play-ticks')).toBe(ticks);
  if (isMobile) await go.tap();
  else {
    await search.press('Enter');await expect(go).toBeFocused();
    await go.press('Enter');
  }
  const speed=await page.evaluate(async start=>{
    while(Number(document.body.dataset.playTicks)-start<24) await new Promise(requestAnimationFrame);
    const {x,z}=JSON.parse(document.body.dataset.floorStats!);
    return Math.hypot(x,z-22)*30/(Number(document.body.dataset.playTicks)-start);
  },Number(ticks));
  if (isMobile) expect(speed).toBeCloseTo(1.6,1);
  else expect(speed).toBeGreaterThan(2.5);
  await page.keyboard.down('d');
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats!).seatPhase==='roaming');
  await page.keyboard.up('d');
  await expect(page.locator('#station-game')).toBeHidden();
});
