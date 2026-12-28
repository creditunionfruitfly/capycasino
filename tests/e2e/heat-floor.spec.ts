import {expect,test,type Page} from '@playwright/test';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {createRng} from '../../src/core/rng.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {drawKeno} from '../../src/games/ticket-board.ts';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';

test.describe.configure({timeout:150_000});
const read=(page:Page,key:string):Promise<SaveData>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const phase=(page:Page,name:string)=>expect(page.locator('#heat-encounter[open]')).toHaveAttribute('data-phase',name,{timeout:50000});
const action=(page:Page,id:string)=>page.locator('#heat-actions [data-action="'+id+'"]');

async function visit(page:Page,station:string,profile:string,heat:number,mobile:boolean){
  if(!mobile)await page.setViewportSize(desktopCaptureViewport);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch(),layout=await response.json();
    const spawn=layout.stations.find((s:{id:string})=>s.id===station).seats[0].exit;
    await route.fulfill({response,json:{...layout,spawn}});
  });
  const run=freshRun('tangerine'),vip=profile==='salon-baccarat';
  if(vip)run.balanceCents=25100000;
  const key=await seedSave(page,{...run,name:'Tulip',heat});
  await page.goto('?stats=1&flags=heat'+(vip?',vip':'')+'&tier='+(mobile?'phone':'desktop'));
  await enterResort(page);
  await page.locator('#floor-directory-button').click();
  await page.locator('#floor-directory select').selectOption(profile);
  await page.locator('#directory-go').click();
  await expect(page.locator('#station-game')).toBeVisible({timeout:50000});
  // The seat appears on screen before its serialized observation is durable.
  await expect.poll(async()=>!!(await read(page,key)).pit,{timeout:30000}).toBe(true);
  return key;
}

test('a real reserved Keno award draws the eye once and survives replay',async({page,isMobile},info)=>{
  test.skip(isMobile,'The touch case exercises Primrose and the meter.');
  // Two WebGL loads and two full captures. The second screenshot
  // completed at 155 s on the software renderer in run 52175270726.
  test.setTimeout(210_000);
  await page.setViewportSize(desktopCaptureViewport);
  // Choose a deterministic qualifying receipt in this fixture only. The
  // runtime receives the original reserved balls, pick slip and normal seed.
  const station='keno-booth',profile=resolveProfile('keno')!;
  const seed=Array.from({length:2000},(_,i)=>'orchard'+i).find(s=>
    createRng(s).fork('luck').fork(station).fork('round:1').next()<.02)!;
  const wager=wagerTransition(seed,50007,{},{
    station,profileId:profile.id,bet:profile.bets[0]!,sequence:0,step:0,stakeCents:profile.minCents,
    selection:drawKeno(seed,1).slice(0,3).map(String),
  },profile,adapterFor(profile)!,0);
  const key=await seedSave(page,{...freshRun(seed),name:'Dot',balanceCents:wager.balanceCents,wagers:wager.wagers,
    ticks:Number(wager.round.privateState.dueTick)});
  await page.goto('?flags=heat&stats=1');
  await phase(page,'notice');
  await expect(page.locator('#heat-reason')).toContainText('big win');
  const settled=await read(page,key);
  expect(settled.heat).toBe(25);
  expect(settled.wagers[station]!.round!.grossCents).toBe(profile.minCents*33);
  expect(settled.balanceCents).toBe(50007+profile.minCents*32);
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats!).heatScene?.action==='stare');
  await page.screenshot({path:info.outputPath('heat-noticed.png')});
  await page.keyboard.press('Escape');
  await expect(page.locator('#heat-open')).toBeVisible();
  await page.reload();await enterResort(page);
  await page.locator('#heat-open').click();
  await expect(page.locator('#heat-record li')).toHaveCount(1);
  await expect(page.locator('#heat-record')).toContainText('+25');
  await page.screenshot({path:info.outputPath('heat-reports.png')});
  expect((await read(page,key)).balanceCents).toBe(settled.balanceCents);
});

test('the VIP dealer turns the committed card, calls the watcher and offers flat terms',async({page,isMobile},info)=>{
  test.skip(isMobile,'Keyboard and chip play at the private tables.');
  const id='table--12_-15.25',key=await visit(page,id,'salon-baccarat',40,false);
  await page.locator('#heat-open').click();
  await page.locator('#heat-turn').click();
  const answer=page.locator('#heat-answer');
  await expect(answer).toContainText('first Player card');
  const high=(await answer.innerText()).startsWith('▲');
  await page.screenshot({path:info.outputPath('heat-turned-back.png')});
  await page.locator('#heat-close').click();
  await phase(page,'watch');
  await expect(page.locator('#heat-line')).toContainText('shuffle');
  await page.screenshot({path:info.outputPath('heat-watched.png')});
  await action(page,'continue').click();
  const place=async()=>{
    await page.locator('#chip-tray [data-cents="10000"]').click();
    await page.locator('#chip-board [data-spot=Player]').click();
  };
  const deal=page.locator('#station-actions').getByRole('button',{name:'Deal'});
  // The receipt lands before the presentation finishes. Wait for both
  // events on software WebGL without bypassing the station's action lock.
  const settled=async(sequence:number)=>{
    await expect.poll(async()=>(await read(page,key)).wagers[id]?.sequence,{timeout:30000}).toBe(sequence);
    await expect(page.locator('#station-actions')).not.toHaveAttribute('inert','',{timeout:30000});
  };
  await place();await deal.click();
  await settled(1);
  const player=(await read(page,key)).wagers[id]!.round!.pieces.find(v=>v.label==='Player 1')!;
  expect(/^[6-9]/.test(player.value)).toBe(high);
  await page.locator('#heat-open').click();
  for(const heat of [60,70,80]){
    await page.locator('#heat-turn').click();
    await expect(page.locator('#heat-total')).toHaveText(heat+' / 100');
  }
  await page.locator('#heat-close').click();
  await phase(page,'backoff');
  await page.screenshot({path:info.outputPath('heat-flat.png')});
  await action(page,'flat').click();
  await place();await place();await deal.click();
  await expect(page.locator('#station-notice')).toContainText('flat stake');
  expect((await read(page,key)).wagers[id]!.sequence).toBe(1);
  await page.locator('#chip-board [data-remove=Player]').click();
  await deal.click();
  await settled(2);
  await page.locator('#heat-open').click();await page.locator('#heat-tip').click();
  await expect(page.locator('#heat-total')).toHaveText('78 / 100');
  await expect(page.locator('#heat-tip')).toBeDisabled();
});

test('the actual meter and Primrose move a hot player along by touch',async({page,isMobile},info)=>{
  test.skip(!isMobile,'The VIP and timed cases use desktop controls.');
  const key=await visit(page,'bank-32.65_20.8-1','yuzu-collector',71,true);
  await page.locator('#heat-open').tap();await page.locator('#heat-inspect').tap();
  await expect(page.locator('#heat-answer')).toContainText('/ 15 fruit');
  await page.screenshot({path:info.outputPath('heat-orchard.png')});
  await page.locator('#heat-close').tap();await phase(page,'host');
  await expect(page.locator('#heat-speaker')).toHaveText('Primrose');
  await expect(action(page,'flat')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('heat-primrose.png')});
  await action(page,'leave').tap();
  await expect(page.locator('#station-game')).toBeHidden();
  await expect(page.locator('#floor-menu')).toBeVisible();
  expect((await read(page,key)).pit?.history[0]?.signal).toBe('slotScouting');
});
