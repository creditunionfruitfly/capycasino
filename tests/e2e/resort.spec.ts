import { expect, test } from '@playwright/test';
import features from '../../data/flags.json' with { type: 'json' };

test('enter from the title, walk the promenade, orbit, and return to the title', async ({ page,isMobile }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
  const released = features.flags.some(flag => flag.id === 'floor' && flag.enabled);
  await page.goto(released ? '?stats=1' : '?flags=floor&stats=1');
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
    await expect.poll(async()=> (await read()).z).toBeLessThan(at.z-0.45);
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const view = page.viewportSize()!;
    const origin = {x:view.width * .67,y:view.height *.55};
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[origin]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:origin.x-70,y:origin.y+12}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
    await page.keyboard.down('w'); await page.keyboard.down('Shift');
    await expect.poll(async()=> (await read()).z).toBeLessThan(at.z-1);
    await page.keyboard.up('Shift'); await page.keyboard.up('w');
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async()=> (await read()).yaw).toBeGreaterThan(.18);
    await page.keyboard.up('ArrowLeft');
  }
  await expect.poll(async()=> (await read()).yaw).toBeGreaterThan(.18);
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
  await page.getByRole('button',{name:'Enter the casino'}).click();
  const state=()=>page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
  await page.keyboard.down('Shift'); await page.keyboard.down('s');
  await expect.poll(async()=>{const s=await state(); return s.camera[2]-s.z;}).toBeLessThan(.9);
  await expect.poll(async()=> {
    const before=await state();
    const ticks=Number(await page.locator('body').getAttribute('data-play-ticks'));
    await page.waitForFunction(t => Number(document.body.dataset.playTicks) >= t+5,ticks);
    return (await state()).z-before.z;
  }).toBe(0);
  await page.keyboard.up('s'); await page.keyboard.up('Shift');
  const stopped=await state();
  expect(stopped.z).toBeLessThanOrEqual(25.68);
  expect(stopped.camera[2]).toBeLessThan(26);
  await page.keyboard.down('w');
  await expect.poll(async()=>{const s=await state(); return s.camera[2]-s.z;}).toBeGreaterThan(2.6);
  await page.keyboard.up('w');
});
