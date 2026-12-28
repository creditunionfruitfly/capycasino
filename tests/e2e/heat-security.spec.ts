import {expect,test,type Page,type TestInfo} from '@playwright/test';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {pit,startSurround} from '../../src/heat/watch.ts';
import {desktopCaptureViewport,seedSave} from './guest.ts';
import {shiftTime} from './shift-time.ts';

test.describe.configure({timeout:210_000});
const action=(page:Page,id:string)=>page.locator('#heat-actions [data-action="'+id+'"]');
const read=(page:Page,key:string):Promise<SaveData>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const live=(page:Page)=>page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
const phase=(page:Page)=>page.locator('#heat-encounter[open]');
const waitFor=(page:Page,name:string)=>expect(phase(page)).toHaveAttribute('data-phase',name,{timeout:55000});
async function capture(page:Page,info:TestInfo,name:string,mobile:boolean){
  const {heatScene:s,calls,triangles,tier}=await live(page);
  const cost={calls:calls+s.feedCalls,triangles:triangles+s.feedTriangles};
  console.log('Heat frame',tier,name,JSON.stringify({...cost,feed:s.feedFrames,actor:s.actor,action:s.action,guards:s.guards}));
  await page.screenshot({path:info.outputPath('heat-'+name+'.png'),timeout:45000});
  expect.soft(cost.calls).toBeLessThanOrEqual(mobile?120:250);
  expect.soft(cost.triangles).toBeLessThanOrEqual(mobile?250000:600000);
  return s;
}

test('one order, live security coverage, pause, failed skip and durable return',async({page,isMobile},info)=>{
  if(!isMobile)await page.setViewportSize(desktopCaptureViewport);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/WebGL: INVALID/.test(m.text()))errors.push(m.text());});
  await page.emulateMedia({reducedMotion:isMobile?'reduce':'no-preference'});
  const advance=await shiftTime(page);
  const run={...freshRun('station-five'),name:'Juniper',heat:100,balanceCents:210005};
  const key=await seedSave(page,run);
  await page.goto('?stats=1&flags=heat&tier='+(isMobile?'phone':'desktop'));
  await waitFor(page,'surround');
  await expect.poll(async()=>(await read(page,key)).pit?.custody?.started).toBeDefined();
  // Hold the real rendering loop at selected play ticks for small captures.
  // Never change the order, the playback clock or the live game's state.
  await advance(0);
  const order=(await read(page,key)).pit!.custody!;
  const at=async(t:number)=>{
    const now=await page.evaluate(()=>Number(document.body.dataset.playTicks??0));
    await advance(Math.max(0,order.started!+t-now));
  };
  await at(122);
  const ring=await capture(page,info,'ring',isMobile);
  expect(ring.guards).toBe(order.guards);
  expect(ring.guards).toBeGreaterThanOrEqual(2);expect(ring.guards).toBeLessThanOrEqual(4);
  for(const radius of ring.ring)expect(radius).toBeCloseTo(1.2,3);
  await expect(page.locator('#floor-menu')).toBeHidden();
  await page.keyboard.press('Escape');
  await at(225);await waitFor(page,'escort');
  const escort=await capture(page,info,'escort',isMobile);
  expect(escort.playerAction).toBe('escorted-walk');
  await at(340);await waitFor(page,'room');
  // Measure the room on an actual monitor refresh, including the cost
  // of each floor view. The cameras alternate on different play ticks.
  const feed=async(name:string)=>{
    for(let frame=0;frame<6;frame++){
      await advance(5);
      if((await live(page)).heatScene.feedCalls>0)return capture(page,info,name,isMobile);
    }
    throw Error('No CCTV pass in the time-out room.');
  };
  const first=await feed('room');
  const room=await feed('room-second');
  expect(room.feedFrames).toBe(first.feedFrames+1);
  expect(room.actor).toBe('officer-doze');
  expect(room.feedFrames).toBeGreaterThan(1);
  expect(room.secondsLeft).toBeGreaterThan(290);
  if(isMobile)await action(page,'pause').tap();else await page.keyboard.press('Escape');
  await advance(0);
  await expect(action(page,'resume')).toBeVisible();
  const paused=await page.locator('#heat-time').innerText();
  const ticks=await page.locator('body').getAttribute('data-play-ticks');
  await advance(60);
  expect(await page.locator('body').getAttribute('data-play-ticks')).toBe(ticks);
  expect(await page.locator('#heat-time').innerText()).toBe(paused);
  await action(page,'resume').click();await advance(0);await advance(36);
  expect(await page.locator('#heat-time').innerText()).not.toBe(paused);
  expect((await live(page)).heatScene.feedFrames).toBeGreaterThan(room.feedFrames);
  await action(page,'offer').click();
  await expect(action(page,'back')).toBeFocused();
  await action(page,'back').click();
  expect((await read(page,key)).balanceCents).toBe(run.balanceCents);
  if(!isMobile){
    await action(page,'offer').click();
    const suspended=await page.locator('#view').evaluate(async node=>{
      const ext=(node as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
      let locked=false;
      await new Promise<void>(done=>{
        node.addEventListener('webglcontextrestored',()=>done(),{once:true});
        node.addEventListener('webglcontextlost',()=>{
          const actions=document.querySelector('#heat-actions')!;
          locked=!actions.querySelector('[data-action=skip]') &&
            actions.querySelector('[data-action=offer]')?.getAttribute('aria-disabled')==='true';
          setTimeout(()=>ext.restoreContext(),150);
        },{once:true});
        ext.loseContext();
      });
      return locked;
    });
    expect(suspended).toBe(true);
    await advance(0);
    await expect(action(page,'offer')).toHaveAttribute('aria-disabled','false');
    expect((await read(page,key)).balanceCents).toBe(run.balanceCents);
    await page.evaluate(k=>{
      const save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(k===name&&JSON.parse(value).pit?.custody?.released){
          Storage.prototype.setItem=save;
          throw new Error('Quota exceeded');
        }
        save.call(this,name,value);
      };
    },key);
    await action(page,'offer').click();await action(page,'skip').click();
    await expect.poll(async()=>{await advance(0);return action(page,'retry').isVisible();}).toBe(true);
    expect((await read(page,key)).balanceCents).toBe(run.balanceCents);
    await action(page,'retry').click();await advance(0);
  }
  await action(page,'offer').click();
  if(isMobile)await action(page,'skip').tap();else await action(page,'skip').click();
  await expect.poll(async()=>(await read(page,key)).pit?.custody?.released).toBe(true);
  await advance(0);await advance(52);
  await waitFor(page,'release');
  const doze=await capture(page,info,'release',isMobile);
  expect(doze.action).toBe('door-point');
  await page.reload();
  await waitFor(page,'release');
  await action(page,'continue').click();
  await expect(page.locator('#floor-menu')).toBeVisible();
  await expect(page.locator('#heat-value')).toHaveText('Heat 25');
  const settled=await read(page,key);
  expect(settled.pit?.custody).toBeUndefined();
  expect(settled.pit?.timeOuts).toBe(1);
  expect(settled.balanceCents).toBe(110005);
  // The dialog closes when the save commits. Diagnostics still describe
  // the bench until the first floor render. Draw it without advancing play.
  await advance(0);
  const hall=await live(page);
  expect(hall.x).toBeCloseTo(-9.5,1);
  expect(hall.z).toBeCloseTo(17.28,1);
  expect(errors).toEqual([]);
});

test('a second order expires at ten minutes without a purchase on Low',async({page,isMobile})=>{
  test.skip(!isMobile,'The regular desktop phase sequence is covered above.');
  const run={...freshRun('last-minute'),name:'Fig',heat:100,ticks:300+18000-120,balanceCents:99999};
  pit(run).timeOuts=1;
  startSurround(run);pit(run).custody!.started=0;
  const key=await seedSave(page,run);
  await page.goto('?flags=heat&stats=1&tier=low');
  await waitFor(page,'room');
  await expect(action(page,'offer')).toBeDisabled();
  await waitFor(page,'release');
  await action(page,'continue').tap();
  await expect(page.locator('#heat-value')).toHaveText('Heat 25');
  const stored=await read(page,key);
  expect(stored.balanceCents).toBe(99999);
  expect(stored.pit?.timeOuts).toBe(2);
  expect(stored.ticks).toBeGreaterThanOrEqual(18300);
});
