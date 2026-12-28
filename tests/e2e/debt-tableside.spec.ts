import {expect,test,type Page} from '@playwright/test';
import {battleView,playBattle,startBattle,type BattleAction} from '../../src/battle/engine.ts';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {minute,startBook} from '../../src/debt/ledger.ts';
import {cheeseBooth,vipAllowed} from '../../src/debt/vip.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';
import {shiftTime} from './shift-time.ts';

const station='bank--43.55_19.1-9',profile=resolveProfile('jacks-or-better')!;
const saved=(p:Page,key:string):Promise<SaveData>=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const scene=(p:Page)=>p.evaluate(()=>JSON.parse(document.body.dataset.floorStats!).debtScene);

/** Look for a short, genuine win using only choices on the felt. The guest
 * arrives with an ordinary unsettled draw and no battle or forced cards. */
function closingTime(){
  for(let i=0;i<128;i++){
    const g=freshRun('Last call '+i);
    g.name='Clementine';g.ticks=25*minute;g.consecutiveLosses=2;
    startBook(g,'50000');
    const b=g.ledger!;
    if(b.order!.actor!=='mudslide')continue;
    g.ticks=b.order!.due-12*30;
    b.nerve=99; // The drink with the settled draw can restore only one point.
    let battle=startBattle(g.seed+':collection:'+b.sequence,'mudslide',100,0,{spritzer:0,cigar:0,yuzu:0});
    while(!battle.last){
      const {actions}=battleView(battle);
      const choice:BattleAction=actions.includes('raise20')?'raise20':actions.includes('check')?'check':'call';
      battle=playBattle(battle,choice)!;
    }
    if(battle.outcome!=='win'||battle.last.reason!=='showdown')continue;
    const wager=wagerTransition(g.seed,g.balanceCents,{},{
      station,profileId:profile.id,sequence:0,step:0,stakeCents:profile.minCents,bet:profile.bets[0]!,
    },profile,adapterFor(profile)!,g.ticks);
    g.balanceCents=wager.balanceCents;g.wagers=wager.wagers;
    return {g,moves:battle.history};
  }
  throw Error('Expected a showdown against Mudslide');
}

test('Mudslide waits for a draw and honours the cooldown after losing a real showdown',async({page,isMobile},info)=>{
  test.skip(isMobile,'Desktop draw and showdown. The other collections exercise touch.');
  test.setTimeout(240_000);
  const advance=await shiftTime(page);
  await page.setViewportSize(desktopCaptureViewport);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch(),layout=await response.json();
    const spawn=layout.stations.find((v:{id:string})=>v.id===station).seats[0].exit;
    await route.fulfill({response,json:{...layout,spawn}});
  });
  const {g,moves}=closingTime(),key=await seedSave(page,{...g});
  await page.goto('?stats=1&flags=debt,battle,vip&tier=desktop');
  await enterResort(page);
  await page.locator('#floor-directory-button').click();
  await page.locator('#floor-directory select').selectOption(profile.id);
  await page.locator('#directory-go').click();
  await expect(page.locator('#station-receipt')).toContainText('In play',{timeout:45000});
  const wait=page.locator('#debt-wait'),host=page.locator('#collection[open]');
  // Keep the entire lead-in. Drive real frames to either side of the order
  // instead of hoping SwiftShader renders twelve play seconds in time.
  const tick=()=>page.evaluate(()=>Number(document.body.dataset.playTicks));
  await advance(0);
  const due=g.ledger!.order!.due,now=await tick();
  expect(now).toBeLessThan(due);
  await advance(due-now-1);
  expect(await tick()).toBe(due-1);
  await expect(wait).toBeHidden();
  await expect(host).toHaveCount(0);
  await advance(1);
  expect(await tick()).toBe(due);
  await expect(wait).toContainText('half an ice cube');
  await expect(wait).toBeVisible();
  await expect(host).toHaveCount(0);
  await expect.poll(()=>scene(page)).toMatchObject({phase:'waiting',actor:'mudslide',action:'pillar-lean'});
  expect((await saved(page,key)).wagers[station]).toEqual(g.wagers[station]);
  await page.screenshot({path:info.outputPath('debt-wait.png')});
  await page.getByRole('button',{name:'Draw',exact:true}).click();
  await expect(page.locator('#station-receipt')).toContainText('Gross',{timeout:30000});
  // Advance through the real draw animation and guest write. The table
  // decides when the next collection may open.
  await expect.poll(async()=>{await advance(5);return host.isVisible();},{timeout:45000}).toBe(true);
  await expect(host.locator('h2')).toHaveText('Mudslide',{timeout:30000});
  const start=await saved(page,key);
  expect(start.wagers[station]!.round!.grossCents).toBeDefined();
  expect(start.ledger!.nerve).toBe(100);
  expect(start.ledger!.drinksAt).toBeGreaterThan(start.ticks);
  expect(cheeseBooth(start.ticks)).toBe('vip');
  expect(vipAllowed(start)).toBe(false);
  await host.getByRole('button',{name:'Is that my drink?'}).click();
  await expect(host.locator('.collector p')).toContainText('You took a while');
  await host.getByRole('button',{name:'Deal me in'}).click();
  for(const action of moves)await host.locator('[data-move="'+action+'"]').click();
  await expect(host.locator('.hand-id')).toContainText('Victory');
  await advance(5);
  expect(await tick()).toBe(start.ticks);
  await expect(host.locator('.away .face-down')).toHaveCount(0);
  await expect(host.locator('.away.portrait canvas')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('debt-victory.png')});
  await host.getByRole('button',{name:'Finish challenge'}).click();
  await expect(host.locator('.collector b')).toContainText('Poker Face 5%');
  const result=await saved(page,key);
  expect(result.balanceCents).toBe(start.balanceCents);
  expect(result.ticks).toBe(start.ticks);
  expect(result.consecutiveLosses).toBe(0);
  expect(result.ledger).toMatchObject({owed:5000000,wins:1,hands:2,rest:{mudslide:start.ticks+15*minute}});
  expect(result.collection).toBeUndefined();
  await advance(0);
  await expect.poll(()=>scene(page)).toMatchObject({phase:'resolution',actor:'mudslide',action:'sulk'});
  await page.screenshot({path:info.outputPath('debt-sulk.png')});
  await host.getByRole('button',{name:'Back to the floor'}).click();
  await expect(host).toHaveCount(0);
  await advance(1);
  await page.locator('#debt-tab').click();
  const book=page.locator('#black-book');
  await expect(book.locator('.book-cover')).toContainText(/Poker Face\s*5%/);
  await expect(book.locator('.book-cover')).toContainText('Mudslide off duty');
  await expect(book.getByText('Mudslide off duty',{exact:true})).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('debt-cooldown.png')});
});
