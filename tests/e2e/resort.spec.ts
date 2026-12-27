import { expect, test, type Page } from '@playwright/test';

import { desktopCaptureViewport, enterResort, seedSave } from './guest.ts';

test.describe.configure({ timeout: 120_000 });

// SwiftShader can take several seconds to draw a handful of frames. The game
// deliberately caps catch-up at five fixed ticks per frame, even on a slow tab.
async function advanceTicks(page: Page, count: number) {
  await page.waitForFunction(() => document.body.dataset.playTicks !== undefined, undefined, { timeout: 45_000 });
  const start = await page.evaluate(() => Number(document.body.dataset.playTicks));
  await page.waitForFunction(end => Number(document.body.dataset.playTicks) >= end, start + count, { timeout: 45_000 });
}

test('shows the splash before JavaScript, registers a new guest, walks and returns to title', async ({ page,isMobile }, info) => {
  if (!isMobile) {
    // Keep both full captures. Floor and title readback alone took 66 s in #91.
    test.setTimeout(180_000);
    await page.setViewportSize(desktopCaptureViewport);
  }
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
  await enterResort(page);
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
  await expect(page.locator('#arrival')).toBeHidden();
  await expect(page.locator('#view')).toBeFocused();
  const read = () => page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
  const at = await read();
  const movedForward = (distance: number) =>
    page.waitForFunction(z => JSON.parse(document.body.dataset.floorStats!).z < z, at.z - distance, {timeout:45_000});
  const turnedLeft = () => page.waitForFunction(() => JSON.parse(document.body.dataset.floorStats!).yaw > .18, undefined, {timeout:45_000});
  const stick = page.getByRole('button',{name:'Movement joystick'});
  if (isMobile) {
    const rect = (await stick.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const x=rect.x+rect.width/2, y=rect.y+rect.height/2;
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-30}]});
    await movedForward(.45);
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const view = page.viewportSize()!;
    const origin = {x:view.width * .67,y:view.height *.55};
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[origin]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:origin.x-70,y:origin.y+12}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await turnedLeft();
  } else {
    await page.keyboard.down('w'); await page.keyboard.down('Shift');
    await movedForward(1);
    await page.keyboard.up('Shift'); await page.keyboard.up('w');
    await page.keyboard.down('ArrowLeft');
    await turnedLeft();
    await page.keyboard.up('ArrowLeft');
  }
  const end = await read();
  expect(end.tier).toBe(isMobile ? 'phone' : 'desktop');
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
  await enterResort(page);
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
    await enterResort(page);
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
  await seedSave(page,{schemaVersion:2,seed:'portrait',name:'Maple',ticks:0,balance:100000,heat:0,coolingTicks:0,consecutiveLosses:0});
  await page.goto('./');
  const message = page.getByRole('heading',{name:'Turn to landscape'});
  await expect(message).toBeVisible({timeout:45_000});
  await expect(page.locator('body')).not.toHaveAttribute('data-fullscreen-requests',/.+/);
  await message.tap();
  await message.tap();
  await expect(page.locator('body')).toHaveAttribute('data-fullscreen-requests','1');
  await expect(page.locator('body')).toHaveAttribute('data-lock-mode','landscape');
});

test('migrates the guest register, resumes a named run and stages a replacement', async ({page,isMobile},info) => {
  const key = await seedSave(page,{schemaVersion:1,seed:'old-guest-book',ticks:137});
  const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!),key);
  await page.goto('?stats=1');
  const name = page.getByLabel('Name your capybara'), welcome = page.locator('#welcome');
  await expect(name).toBeFocused({timeout:45_000});
  await expect(page.locator('#run-seed')).toHaveText('old-guest-book');
  await name.fill('   ');
  await name.press('Enter');
  await expect(welcome).toBeVisible();
  expect(await name.evaluate(el => (el as HTMLInputElement).checkValidity())).toBe(false);
  const random = page.getByRole('button',{name:'Random name'});
  if (isMobile) await random.tap(); else { await name.press('Tab'); await expect(random).toBeFocused(); await random.press('Enter'); }
  await expect(name).toBeFocused(); await expect(name).not.toHaveValue('');
  await page.screenshot({path:info.outputPath('welcome.png')});
  const longName = '👩🏾‍🚀'.repeat(16);
  await name.fill(longName + 'W');
  await expect(name).toHaveValue(longName);
  await name.press('ArrowLeft');
  expect((await stored()).ticks).toBe(137);
  expect(await page.locator('body').getAttribute('data-play-ticks')).toBeNull();
  // Capture registration as soon as play starts. A later guest turn at
  // tick 150 can save before the last HUD assertion on a slow runner.
  const registration=await page.evaluateHandle(key=>{
    const snapshot={save:null};
    const watch=new MutationObserver(()=>{
      snapshot.save=JSON.parse(localStorage.getItem(key)!);
      watch.disconnect();
    });
    watch.observe(document.body,{attributes:true,attributeFilter:['data-play-ticks']});
    return snapshot;
  },key);
  await name.press('Enter');
  await expect(page.locator('#player-name')).toHaveText(longName);
  await expect(page.locator('#player-balance')).toHaveText('CB$ 100,000');
  await expect(page.getByRole('meter',{name:'Heat'})).toHaveJSProperty('value',0);
  await expect(page.locator('#loss-count')).toHaveText('3 of 3 poker losses left');
  const expected={schemaVersion:5,runNumber:1,name:longName,seed:'old-guest-book'};
  expect((await registration.jsonValue()).save).toMatchObject({...expected,ticks:137});
  await registration.dispose();
  expect(await stored()).toMatchObject(expected);
  const place = (await page.locator('.place').boundingBox())!, menu = (await page.locator('#floor-menu').boundingBox())!;
  expect(place.x + place.width).toBeLessThan(menu.x);
  if (isMobile) expect(place.y + place.height).toBeLessThan((await page.locator('#stick').boundingBox())!.y);
  await page.reload(); await expect(page.locator('#floor-menu')).toBeVisible({timeout:45_000});
  await expect(welcome).toBeHidden(); await expect(page.locator('#player-name')).toHaveText(longName);
  await page.locator('#floor-menu').click(); await page.locator('#title-return').click();
  const newGame = page.getByRole('button',{name:'New game'});
  await newGame.click(); await name.fill('Replacement'); await name.press('Escape');
  await expect(newGame).toBeFocused(); expect((await stored()).name).toBe(longName);
  await page.locator('#enter').click(); await expect(page.locator('#player-name')).toHaveText(longName);
  await page.locator('#floor-menu').click(); await page.locator('#title-return').click(); await newGame.click();
  await enterResort(page,'  Fig  ');
  expect(await stored()).toMatchObject({name:'Fig',ticks:0,balanceCents:10000000,consecutiveLosses:0});
  expect((await stored()).seed).not.toBe('old-guest-book');
});

test('reflects the saved balance, enforcer streak and cooling Heat on the floor', async ({page},info) => {
  await seedSave(page,{schemaVersion:2,name:'Juniper',seed:'warm',ticks:40,balance:81234,heat:51,coolingTicks:1798,consecutiveLosses:2});
  await page.goto('./');
  await expect(page.locator('#floor-menu')).toBeVisible({timeout:45_000});
  await expect(page.locator('#welcome')).toBeHidden();
  await expect(page.locator('#player-balance')).toHaveText('CB$ 81,234');
  await expect(page.locator('#heat-value')).toHaveText('Heat 50');
  await expect(page.locator('#heat-meter')).toHaveJSProperty('value',50);
  await expect(page.locator('#ashtray .spent')).toHaveCount(2);
  await expect(page.getByRole('group',{name:'Poker strikes'})).toHaveAccessibleDescription(/win clears the streak/i);
  await expect(page.locator('#loss-count')).toHaveText('1 of 3 poker losses left');
  await page.screenshot({path:info.outputPath('player-hud.png')});
});

test('a completed run is preserved until a new name is submitted', async ({page,isMobile}) => {
  test.skip(isMobile,'The terminal save uses the same entry flow.');
  const key = await seedSave(page,{schemaVersion:2,name:'Basil',seed:'complete',ticks:400,balance:400,heat:0,coolingTicks:0,consecutiveLosses:3});
  await page.goto('./');
  const start = page.getByRole('button',{name:'Start a new game'});
  await expect(page.locator('#replace-note')).toHaveText('Your previous run ended after three straight enforcer losses.',{timeout:45_000});
  await expect(page.locator('#floor-menu')).toBeHidden();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).consecutiveLosses,key)).toBe(3);
  await start.click(); await enterResort(page,'Pepper');
  await expect(page.locator('#loss-count')).toHaveText('3 of 3 poker losses left');
});
