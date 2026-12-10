import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 120_000 });

// SwiftShader can take several seconds to draw a handful of frames. The game
// deliberately caps catch-up at five fixed ticks per frame, even on a slow tab.
async function advanceTicks(page: Page, count: number) {
  await page.waitForFunction(() => document.body.dataset.playTicks !== undefined, undefined, { timeout: 45_000 });
  const start = await page.evaluate(() => Number(document.body.dataset.playTicks));
  await page.waitForFunction(end => Number(document.body.dataset.playTicks) >= end, start + count, { timeout: 45_000 });
}

test('shows the splash before JavaScript, enters automatically, walks and returns to title', async ({ page,isMobile }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
  let resume!: () => void;
  const boot = new Promise<void>(resolve => { resume = resolve; });
  await page.route(/\/bundle\/[^/?]+\.js(?:\?|$)/, async route => { await boot; await route.continue(); });
  try {
    await page.goto('?stats=1', {waitUntil:'commit'});
    await expect(page.getByRole('heading',{name:'Capy Casino'})).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Opening the doors…');
    await expect(page.locator('#enter')).toBeHidden();
    await expect(page.locator('#floor-hud')).toBeHidden();
    await expect(page.getByText('Felt table and brass rail', {exact:false})).toHaveCount(0);
    await page.screenshot({path:info.outputPath('first-paint-splash.png')});
  } finally { resume(); }
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
  await expect(page.locator('#arrival')).toBeHidden();
  await expect(page.locator('#view')).toBeFocused();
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
  const enter = page.getByRole('button',{name:'Enter the casino'});
  await expect(enter).toBeFocused();
  await page.getByRole('button',{name:'Controls & access'}).click();
  await page.getByLabel('Reduce motion').check();
  await page.getByRole('button',{name:'Return',exact:true}).click();
  await expect(enter).toBeVisible();
  await page.screenshot({path:info.outputPath('resort-title.png')});
  await enter.click();
  await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('low-tier shoulder camera pulls inside the entrance wall as the player backs up', async ({page}) => {
  await page.goto('?flags=floor&tier=low&stats=1');
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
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


test('legacy room URLs enter the playable public resort', async ({page,isMobile}) => {
  const routes = isMobile
    ? ['?listen=lounge_m0', '?listen=lounge_m0&flags=listen,audio']
    : ['?flags=light-test', '?flags=lookdev&lookdev=capy_player_lod2'];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45_000});
    await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
    await expect(page.locator('#arrival')).toBeHidden();
    await expect(page.locator('#light-controls, audio, #hud')).toHaveCount(0);
    await expect(page.locator('a[href*="light-test"]')).toHaveCount(0);
    await advanceTicks(page, 2);
  }
});

test('first phone tap requests landscape fullscreen even on the rotation overlay', async ({page,isMobile}) => {
  test.skip(!isMobile, 'Landscape locking is a touch control.');
  await page.setViewportSize({width:393,height:852});
  await page.addInitScript(() => {
    Object.defineProperty(document,'fullscreenEnabled',{get:()=>true});
    Element.prototype.requestFullscreen = async () => {
      document.body.dataset.fullscreenRequests = String(Number(document.body.dataset.fullscreenRequests ?? 0) + 1);
    };
    Object.defineProperty(screen.orientation,'lock',{value:async (mode:string) => { document.body.dataset.lockMode=mode; }});
  });
  await page.goto('./');
  const message = page.getByRole('heading',{name:'Turn to landscape'});
  await expect(message).toBeVisible({timeout:45_000});
  await expect(page.locator('body')).not.toHaveAttribute('data-fullscreen-requests',/.+/);
  await message.tap();
  await message.tap();
  await expect(page.locator('body')).toHaveAttribute('data-fullscreen-requests','1');
  await expect(page.locator('body')).toHaveAttribute('data-lock-mode','landscape');
});
