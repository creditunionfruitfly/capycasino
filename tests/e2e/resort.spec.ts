import { expect, test, type Page } from '@playwright/test';
import features from '../../data/flags.json' with { type: 'json' };

test.describe.configure({ timeout: 120_000 });

// SwiftShader can take several seconds to draw a handful of frames. The game
// deliberately caps catch-up at five fixed ticks per frame, even on a slow tab.
async function advanceTicks(page: Page, count: number) {
  await page.waitForFunction(() => document.body.dataset.playTicks !== undefined, undefined, { timeout: 45_000 });
  const start = await page.evaluate(() => Number(document.body.dataset.playTicks));
  await page.waitForFunction(end => Number(document.body.dataset.playTicks) >= end, start + count, { timeout: 45_000 });
}

test('enter from the title, walk the promenade, orbit, and return to the title', async ({ page,isMobile }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
  const released = features.flags.some(flag => flag.id === 'floor' && flag.enabled);
  await page.goto(released ? '?stats=1' : '?flags=floor&stats=1');
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  await expect(page.getByRole('button',{name:'Enter the casino'})).toBeEnabled({timeout:30_000});
  await expect(page.getByRole('heading',{name:'Capy Casino'})).toBeVisible();
  await page.screenshot({path:info.outputPath('resort-title.png')});
  await page.getByRole('button',{name:'Controls & access'}).click();
  await page.getByLabel('Reduce motion').check();
  await page.getByRole('button',{name:'Return',exact:true}).click();
  await page.getByRole('button',{name:'Enter the casino'}).click();
  const read = () => page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
  const at = await read();
  const stick = page.getByRole('button',{name:'Movement joystick'});
  if (isMobile) {
    const rect = (await stick.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const x=rect.x+rect.width/2, y=rect.y+rect.height/2;
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-30}]});
    await advanceTicks(page, 12);
    expect((await read()).z).toBeLessThan(at.z-0.45);
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const view = page.viewportSize()!;
    const origin = {x:view.width * .67,y:view.height *.55};
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[origin]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:origin.x-70,y:origin.y+12}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
    await page.keyboard.down('w'); await page.keyboard.down('Shift');
    await advanceTicks(page, 12);
    expect((await read()).z).toBeLessThan(at.z-1);
    await page.keyboard.up('Shift'); await page.keyboard.up('w');
    await page.keyboard.down('ArrowLeft');
    await advanceTicks(page, 5);
    await page.keyboard.up('ArrowLeft');
  }
  await advanceTicks(page, 2);
  expect((await read()).yaw).toBeGreaterThan(.18);
  const end = await read();
  expect(end.calls).toBeGreaterThan(1); expect(end.calls).toBeLessThanOrEqual(isMobile?120:250);
  expect(end.triangles).toBeLessThanOrEqual(isMobile?250000:600000);
  await page.screenshot({path:info.outputPath('resort-floor.png')});
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  await page.getByRole('button',{name:'Return to title'}).click();
  await expect(page.getByRole('button',{name:'Enter the casino'})).toBeFocused();
  expect(errors).toEqual([]);
});

test('low-tier shoulder camera pulls inside the entrance wall as the player backs up', async ({page}) => {
  await page.goto('?flags=floor&tier=low&stats=1');
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  await page.getByRole('button',{name:'Enter the casino'}).click();
  const state = () => page.evaluate(() => JSON.parse(document.body.dataset.floorStats!));
  const entranceWallZ = 25.68;
  const playerRadius = 0.32;
  const trotStride = 3.6 / 30;
  const start = await state();

  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  await advanceTicks(page, 40); // 4.8 m of unobstructed travel would cross this wall.
  const blocked = await state();
  expect(blocked.z).toBeGreaterThan(start.z + 3);
  expect(blocked.z).toBeGreaterThan(entranceWallZ - playerRadius - trotStride - 0.001);
  expect(blocked.z).toBeLessThanOrEqual(entranceWallZ - playerRadius + 0.001);
  expect(blocked.camera[2]).toBeLessThan(entranceWallZ);
  expect(blocked.camera[2] - blocked.z).toBeLessThan(0.9);

  await advanceTicks(page, 8);
  expect((await state()).z).toBe(blocked.z);
  await page.keyboard.up('s');
  await page.keyboard.down('w');
  await advanceTicks(page, 35);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  const released = await state();
  expect(released.z).toBeLessThan(blocked.z - 3);
  expect(released.camera[2] - released.z).toBeGreaterThan(2.6);
});
