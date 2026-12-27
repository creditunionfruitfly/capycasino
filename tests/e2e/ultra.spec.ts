import { expect, test, type Page } from '@playwright/test';
import { desktopCaptureViewport, enterResort } from './guest.ts';

const read = (page:Page) => page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
const toggle = (page:Page) => page.getByRole('checkbox',{name:/Ultra.*Path tracing/i});
const waitForPaths = (page:Page) => page.waitForFunction(()=>
  JSON.parse(document.body.dataset.floorStats!).ultra?.samples>=3,undefined,{timeout:45_000});
// Keep the full desktop geometry and shader on SwiftShader. Use a smaller
// framebuffer for the resize, preference and context restoration checks.
const compactDesktop={width:512,height:320};
function watchErrors(page:Page){
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  return errors;
}

test('one Ultra switch renders while paused and releases its targets on return to standard',async({page,isMobile},info)=>{
  test.skip(isMobile,'Desktop graphics.');
  // Allow for three SwiftShader captures in addition to the path and resize checks.
  test.setTimeout(240_000);
  await page.setViewportSize(desktopCaptureViewport);
  const errors=watchErrors(page),requests:string[]=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto('?stats=1&tier=desktop');
  await enterResort(page);
  await page.waitForFunction(()=>Number(document.body.dataset.playTicks)>0);
  await page.screenshot({path:info.outputPath('lobby-standard.png')});
  await page.locator('#floor-menu').click();
  const before=await read(page);
  const ticks=await page.locator('body').getAttribute('data-play-ticks');
  expect(before.ultra).toBeUndefined();
  expect(before.floorTriangles).toBeGreaterThan(300_000);
  expect(requests.some(url=>/ultra-renderer|light-worker/.test(url))).toBe(false);
  await expect(toggle(page)).toHaveCount(1);
  await expect(toggle(page)).not.toBeChecked();
  await toggle(page).focus();
  await page.keyboard.press('Space');
  await waitForPaths(page);
  const enabled=await read(page);
  expect(enabled.ultra.fixtures).toBeGreaterThan(50);
  expect(enabled.ultra.paths).toBeGreaterThan(10_000);
  expect(enabled.textures).toBeGreaterThan(before.textures);
  await page.screenshot({path:info.outputPath('ultra-settings.png')});
  await expect(page.locator('body')).toHaveAttribute('data-play-ticks',ticks!);
  await page.setViewportSize(compactDesktop);
  // The screenshot can leave SwiftShader busy past a DOM assertion window.
  // Wait for the resized backing buffer and its new path history together.
  await page.waitForFunction(({width,height,previous})=>{
    const canvas=document.querySelector<HTMLCanvasElement>('#view')!;
    const {ultra}=JSON.parse(document.body.dataset.floorStats!);
    return canvas.width===width && canvas.height===height && ultra?.samples>=3 && ultra.paths!==previous;
  },{...compactDesktop,previous:enabled.ultra.paths},{timeout:45_000});
  await expect(page.locator('body')).toHaveAttribute('data-play-ticks',ticks!);
  await page.locator('#close-guide').click();
  await page.waitForFunction(t=>Number(document.body.dataset.playTicks)>Number(t),ticks);
  await page.screenshot({path:info.outputPath('lobby-ultra.png')});
  await page.locator('#floor-menu').click();
  // The base scene streams extra textures as guests enter view. Compare
  // the same paused camera to isolate the three tables and six render textures.
  const active=await read(page);
  await toggle(page).uncheck();
  await expect.poll(async()=>(await read(page)).ultra,{timeout:30_000}).toBeUndefined();
  expect(active.textures-(await read(page)).textures).toBe(9);
  expect(errors).toEqual([]);
});

test('the title switch survives rapid changes and reloads into the same saved run',async({page,isMobile})=>{
  test.skip(isMobile,'Desktop graphics.');
  test.setTimeout(180_000);
  await page.setViewportSize(compactDesktop);
  const errors=watchErrors(page);
  await page.goto('?stats=1&tier=desktop');
  await enterResort(page,'Clementine');
  await page.locator('#floor-menu').click();
  await page.locator('#title-return').click();
  await page.locator('#intro-guide').click();
  await expect(toggle(page)).not.toBeChecked();
  await toggle(page).evaluate(box=>{if(box instanceof HTMLInputElement){box.click();box.click();box.click();}});
  await waitForPaths(page);
  await page.reload();
  await enterResort(page);
  await expect(page.locator('#player-name')).toHaveText('Clementine');
  await waitForPaths(page);
  await page.locator('#floor-menu').click();
  await expect(toggle(page)).toBeChecked();
  await toggle(page).uncheck();
  const {channel}=await (await page.request.get('version.json')).json();
  expect(await page.evaluate(key=>localStorage.getItem(key),'capycasino:'+channel+':ultra')).toBe('false');
  expect(errors).toEqual([]);
});

test('Phone and Low never request the detail pack or tracing pipeline',async({page,isMobile})=>{
  test.setTimeout(100_000);
  if(!isMobile)await page.setViewportSize(desktopCaptureViewport);
  const files:string[]=[];
  page.on('request',r=>{if(/filigree\.glb|ultra-renderer|light-worker/.test(r.url()))files.push(r.url());});
  await page.goto('?stats=1&tier='+(isMobile?'phone':'low'));
  await enterResort(page);
  await page.locator('#floor-menu').click();
  await expect(toggle(page)).toBeDisabled();
  await expect(page.locator('#ultra-note')).toContainText('desktop');
  const state=await read(page);
  expect(state.ultra).toBeUndefined();
  expect(state.triangles).toBeLessThanOrEqual(250_000);
  expect(state.calls).toBeLessThanOrEqual(120);
  expect(files).toEqual([]);
});

test('a blocked lighting worker leaves the floor playable',async({page,isMobile})=>{
  test.skip(isMobile,'Desktop graphics.');
  test.setTimeout(100_000);
  await page.setViewportSize(desktopCaptureViewport);
  await page.addInitScript(()=>{
    window.Worker=new Proxy(window.Worker,{construct(target,args){
      if(String(args[0]).includes('light-worker'))throw Error('Blocked worker');
      return Reflect.construct(target,args);
    }});
  });
  await page.goto('?stats=1&tier=desktop');
  await enterResort(page);
  await page.locator('#floor-menu').click();
  await toggle(page).click();
  await expect(page.locator('#ultra-note')).toContainText('Standard lighting is active');
  await expect(toggle(page)).not.toBeChecked();
  await page.locator('#close-guide').click();
  await expect(page.locator('#view')).toBeFocused();
  expect((await read(page)).ultra).toBeUndefined();
});

test('losing the context in Settings repaints standard lighting without resuming play',async({page,isMobile})=>{
  test.skip(isMobile,'Desktop graphics.');
  test.setTimeout(120_000);
  await page.setViewportSize(compactDesktop);
  await page.goto('?stats=1&tier=desktop');
  await enterResort(page);
  await page.waitForFunction(()=>Number(document.body.dataset.playTicks)>0);
  await page.locator('#floor-menu').click();
  const ticks=await page.locator('body').getAttribute('data-play-ticks');
  await toggle(page).check();
  await waitForPaths(page);
  await page.locator('#view').evaluate(async node=>{
    const ext=(node as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    await new Promise<void>(done=>{
      node.addEventListener('webglcontextrestored',()=>done(),{once:true});
      node.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),150),{once:true});
      ext.loseContext();
    });
  });
  await expect(toggle(page)).not.toBeChecked();
  await expect.poll(async()=>(await read(page)).ultra,{timeout:30_000}).toBeUndefined();
  expect((await read(page)).textures).toBeGreaterThan(0);
  await expect(page.locator('body')).toHaveAttribute('data-play-ticks',ticks!);
});
