import { test, expect, type Page } from '@playwright/test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { desktopCaptureViewport, enterResort, seedSave } from './guest.ts';
import type { Spring } from '../../src/floor/resort-springs.ts';

type XYZ = [number,number,number];
const stats = (page: Page) => page.evaluate(() => JSON.parse(document.body.dataset.floorStats!) as {
  camera: XYZ; cameraQuaternion: [number,number,number,number]; x: number; z: number; yaw: number;
  vapor:{steam:number;ashtrays:number;cigars:number;rings:number};
  seatPhase: string; station: string | null; playerDraws: number; sitClip: string; calls: number;
});

// Wait until both endpoints of the render interpolation are from the new state.
async function settledFrame(page: Page) {
  const tick=await page.evaluate(()=>Number(document.body.dataset.playTicks));
  await page.waitForFunction(t=>Number(document.body.dataset.playTicks)>=t+2,tick);
}

async function savedRun(page: Page,key: string) {
  return page.evaluate(async k=>{
    dispatchEvent(new Event('pagehide'));
    await new Promise(requestAnimationFrame);
    return JSON.parse(localStorage.getItem(k)!) as {ticks:number;heat:number;coolingTicks:number};
  },key);
}

for (const [index,tier] of ['desktop','phone','low'].entries()) {
  test('soaks in the spring with a visible guest on '+tier,async ({page,isMobile},info)=>{
    test.skip(isMobile !== (tier!=='desktop'));
    test.setTimeout(120_000);
    if (!isMobile) await page.setViewportSize(desktopCaptureViewport);
    if (tier==='low') await page.emulateMedia({reducedMotion:'reduce'});
    const layoutURL=/\/assets\/art\/resort\/layout\.json(?:\?|$)/;
    // Relocate the starting point only. Test the authored water, exit and obstacles.
    const layout=await (await page.request.get('assets/art/resort/layout.json')).json() as {springs: Spring[]};
    expect(layout.springs).toHaveLength(3);
    const spring=layout.springs[index]!;
    await page.route(layoutURL, async route=>{
      const response=await route.fetch();
      await route.fulfill({response,json:{...await response.json(),spawn:spring.exit}});
    });
    const vip=spring.id==='vip-spring';
    const key=await seedSave(page,{schemaVersion:2,name:'Clover',seed:'spring-bath',ticks:0,balance:vip?250000:8050,heat:15,coolingTicks:0,consecutiveLosses:0});
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await page.goto('?flags=resort-cast'+(vip?',vip':'')+'&stats=1&tier='+tier);
    await enterResort(page);
    await page.waitForFunction(()=>Boolean(document.body.dataset.floorStats));
    const angle=Math.atan2(spring.exit[0]-spring.center[0],spring.exit[1]-spring.center[2]);
    if (Math.abs(angle)>.05) {
      await page.mouse.move(400,150); await page.mouse.down(); await page.mouse.move(400-angle/.005,150); await page.mouse.up();
      // The pointer handler queues the orbit for the next play tick. A prompt
      // can already be visible while stats still contain the previous heading.
      await expect.poll(async ()=>(await stats(page)).yaw,{timeout:30000}).toBeCloseTo(angle,2);
      await settledFrame(page);
    }
    const prompt=page.getByRole('button',{name:'Soak in '+spring.label,exact:true});
    await expect(prompt).toBeVisible();
    const before=await stats(page);
    const view=page.viewportSize()!;
    const camera=new PerspectiveCamera(58,view.width/view.height,.045,145);
    camera.position.fromArray(before.camera); camera.quaternion.fromArray(before.cameraQuaternion); camera.updateMatrixWorld();
    if (tier==='low') await page.keyboard.press('e');
    else {
      // Aim beside the guest at the water itself. The spring prompt is a separate target.
      const [x,y,z]=spring.center;
      const hit=new Vector3(x+Math.cos(angle)*spring.radii[0]*.52,y,z-Math.sin(angle)*spring.radii[1]*.52).project(camera);
      const sx=(1+hit.x)*view.width/2, sy=(1-hit.y)*view.height/2;
      expect(await page.evaluate(([x,y])=>document.elementFromPoint(x!,y!)?.id,[sx,sy])).toBe('view');
      if (isMobile) await page.touchscreen.tap(sx,sy); else await page.mouse.click(sx,sy);
    }
    await expect.poll(async ()=>(await stats(page)).seatPhase,{timeout:40_000}).toBe('seated');
    const leave=page.getByRole('button',{name:'Leave',exact:true});
    await expect(leave).toBeVisible();
    await expect(page.locator('#table-preview')).toBeHidden();
    await expect(page.locator('#current-zone')).toHaveText(spring.zone);
    await settledFrame(page);
    const bath=await stats(page);
    expect(bath.station).toBe(spring.id);
    expect(bath.sitClip).toBe('capy.player.onsen.soak');
    expect(bath.vapor.steam).toBeGreaterThan(0);
    expect(bath.playerDraws).toBeGreaterThan(0);
    expect(bath.calls).toBeLessThanOrEqual(isMobile?120:250);
    const bounds=(await leave.boundingBox())!;
    expect(bounds.x).toBeGreaterThan(view.width/2);
    expect(bounds.y).toBeGreaterThan(view.height/2);
    const initial=await savedRun(page,key);
    await page.waitForFunction(start=>Number(document.body.dataset.playTicks)>start+6,initial.ticks);
    const after=await savedRun(page,key);
    expect((initial.heat-after.heat)*1800+after.coolingTicks-initial.coolingTicks).toBe((after.ticks-initial.ticks)*3);
    await page.getByRole('button',{name:'Menu',exact:true}).click();
    await page.keyboard.press('Escape');
    await expect(leave).toBeFocused();
    expect((await stats(page)).camera).toEqual(bath.camera);
    await page.screenshot({path:info.outputPath(tier+'-soak.png')});
    if (isMobile) await leave.tap(); else await page.keyboard.press('Escape');
    await expect.poll(async ()=>(await stats(page)).seatPhase).toBe('roaming');
    const back=await stats(page);
    expect([back.x,back.z]).toEqual(spring.exit);
    expect(back.yaw).toBeCloseTo(before.yaw);
    if (tier==='low') {
      expect(new Vector3(...back.camera).distanceTo(new Vector3(...before.camera))).toBeLessThan(.005);
      expect(new Quaternion(...back.cameraQuaternion).angleTo(new Quaternion(...before.cameraQuaternion))).toBeLessThan(.005);
    }
    await expect(page.locator('#view')).toBeFocused();
    expect(errors).toEqual([]);
  });
}

test('rises from held cigars and ashtrays and releases a ring from the whale',async ({page,isMobile},info)=>{
  test.skip(isMobile,'The spring cases exercise mobile vapor on Phone and Low.');
  test.setTimeout(90_000);
  await page.setViewportSize(desktopCaptureViewport);
  await page.goto('?flags=resort-cast&tier=desktop&stats=1&lookdev=cast');
  await enterResort(page);
  await page.getByLabel('Station or actor').selectOption('the-baroness');
  await page.getByLabel('Action',{exact:true}).selectOption('smoke-ring');
  await page.getByRole('button',{name:'Hold contact',exact:true}).click();
  await expect.poll(async ()=>(await stats(page)).vapor.rings,{timeout:30000}).toBeGreaterThan(0);
  const visible=(await stats(page)).vapor;
  expect(visible.cigars).toBeGreaterThan(0);
  expect(visible.ashtrays).toBeGreaterThan(0);
  await page.screenshot({path:info.outputPath('vip-cigar-smoke.png')});
});
