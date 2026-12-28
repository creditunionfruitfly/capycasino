import {expect,test,type Locator,type Page} from '@playwright/test';
import {battleView,playBattle,startBattle,type BattleAction} from '../../src/battle/engine.ts';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {minute,startBook} from '../../src/debt/ledger.ts';
import {cheeseBooth,vipAllowed} from '../../src/debt/vip.ts';
import {pit} from '../../src/heat/watch.ts';
import {seedSave} from './guest.ts';
import {shiftTime} from './shift-time.ts';

test.describe.configure({timeout:180000});
const read=(page:Page,key:string):Promise<SaveData>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const use=(locator:Locator,touch:boolean)=>touch?locator.tap():locator.press('Enter');
const stats=(page:Page)=>page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));

/** Pick genuine orders, never a scripted response, patched deck or rigged
 * probability in the running game. Only the saved pre-visit state is sent. */
function guest(i:number,owed:number){
  const g=freshRun('closing edition '+i);
  g.name='Marigold';startBook(g,String(owed));g.ticks=25*minute;
  return g;
}
function finalHand(){
  for(let i=0;i<128;i++){
    const g=guest(i,200000);
    if(g.ledger!.order!.actor!=='accountant')continue;
    g.ledger!.nerve=3;g.ledger!.hands=48;g.ledger!.biggest=1000099;
    pit(g).timeOuts=1;g.consecutiveLosses=2;return g;
  }
  throw Error('Expected a high-tier order');
}

async function arrive(page:Page,g:SaveData,mobile:boolean,reduce:boolean){
  await page.setViewportSize(mobile?{width:568,height:320}:{width:960,height:600});
  await page.emulateMedia({reducedMotion:reduce?'reduce':'no-preference'});
  const key=await seedSave(page,{...g});
  await page.goto('?stats=1&flags=debt,battle,vip&tier='+(mobile?'phone':'desktop'));
  const host=page.locator('#collection[open]');
  await expect(host.locator('.collector button')).toBeVisible({timeout:60000});
  expect(cheeseBooth(g.ticks)).toBe('vip');expect(vipAllowed(g)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(host).toBeVisible();
  return {host,key,move:(id:string)=>host.locator('[data-move="'+id+'"]')};
}
async function accept(host:Locator,touch:boolean){
  await use(host.locator('.collector button'),touch);
  await use(host.getByRole('button',{name:'Deal me in'}),touch);
  await expect(host).toHaveAttribute('data-scene','fight',{timeout:30000});
}

test('a public collection from behind the rope ends on the third loss and reprints without charging twice',async({page,isMobile},info)=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const drive=await shiftTime(page);
  const g=finalHand(),{host,key,move}=await arrive(page,g,isMobile,isMobile);
  await expect(host.locator('h2')).toHaveText('The Accountant');
  await drive(96);
  const shot=await stats(page);
  expect(shot.debtScene).toMatchObject({actor:'accountant',phase:'approach',action:'calculator-tap'});
  console.log('Collection frame',shot.tier,{calls:shot.calls,triangles:shot.triangles});
  expect.soft(shot.calls).toBeLessThanOrEqual(isMobile?120:250);
  expect.soft(shot.triangles).toBeLessThanOrEqual(isMobile?250000:600000);
  await page.screenshot({path:info.outputPath('debt-approach.png')});
  await accept(host,isMobile);
  await expect(move('fold')).toBeVisible();
  await use(move('fold'),isMobile);
  await expect(move('settle')).toBeVisible();
  const reserved=await read(page,key);
  expect(reserved.ticks).toBe(g.ticks);
  expect(reserved.balanceCents).toBe(g.balanceCents);
  expect(reserved.collection!.game!.outcome).toBe('loss');
  await use(move('settle'),isMobile);
  await expect(host).toHaveAttribute('data-scene','ending');
  await drive(14);
  await expect(host.locator('.duel')).toBeVisible();
  await drive(3);
  await expect(host).toHaveAttribute('data-scene','pond');
  if(!isMobile){
    await drive(17);
    await expect(host.locator('article')).toBeHidden();
    await page.screenshot({path:info.outputPath('debt-pond.png')});
  }
  await drive(65);
  const pageOne=host.locator('.pond-scene article');
  await expect(pageOne).toContainText('MARIGOLD SLEEPS WITH THE KOI');
  await expect(pageOne).toContainText('The Accountant');
  await expect(pageOne).toContainText('CB$ 200,000.00');
  await expect(pageOne).toContainText('CB$ 10,000.99');
  await expect(pageOne).toContainText('floating assets');
  // The newspaper keeps its final transform with animation-fill-mode: both.
  if(!isMobile)await expect.poll(()=>pageOne.evaluate(p=>p.getAnimations().every(a=>a.playState==='finished'))).toBe(true);
  await page.screenshot({path:info.outputPath('debt-gazette.png')});
  const final=await read(page,key);
  expect(final).toMatchObject({balanceCents:9000000,consecutiveLosses:3,
    ledger:{hands:49,owed:20000000,lastOpponent:'accountant'}});
  expect(final.collection).toBeUndefined();
  if(!isMobile){
    await page.reload();await expect(pageOne).toBeVisible({timeout:50000});
    expect(await read(page,key)).toEqual(final);
    await pageOne.getByRole('button',{name:'Start a new game'}).click();
    await expect(page.locator('#guest-name')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

function lefty(){
  for(let i=0;i<400;i++){
    const g=guest(i,100000),b=g.ledger!;
    if(b.order!.actor!=='lefty')continue;
    b.items=['spritzer','cigar','yuzu'];b.nerve=77;g.consecutiveLosses=1;
    const hand=startBattle(g.seed+':collection:'+b.sequence,'lefty',77,0,{spritzer:1,cigar:1,yuzu:1});
    if(hand.palm)return g;
  }
  throw Error('No opening twitch');
}
test('a saved sleeve twitch survives an item, a reload and a correct Call it',async({page,isMobile},info)=>{
  const g=lefty(),{host,key,move}=await arrive(page,g,isMobile,true);
  await accept(host,isMobile);
  await expect(host.locator('.deal-caption')).toContainText('His sleeve twitches.');
  await expect(host.locator('.away .face-down')).toHaveCount(2);
  await expect(move('callIt')).toBeInViewport({ratio:1});
  await expect(host.locator('.duel')).toHaveAttribute('data-four','true');
  await use(host.locator('.pocket'),isMobile);
  const guide=host.locator('.duel-guide');
  if(isMobile){
    // The first tap locks landscape on supported devices. Leave fullscreen
    // like a player would before rotating the window with the guide open.
    await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
    await page.setViewportSize({width:320,height:568});
    await expect(page.locator('#debt-rotate')).toBeVisible();
    await page.setViewportSize({width:568,height:320});
    await expect(page.locator('#debt-rotate')).toBeHidden();
  }
  await guide.getByLabel('Hand strength helper').check();
  await use(move('spritzer'),isMobile);
  await expect(host.locator('.home.corner')).toContainText('Nerve 97');
  await expect(host.locator('.holding')).toContainText('equity');
  // Lefty's moving cuff extends into the lower fifth of the sprite.
  // Both the gesture and the scoreboard must clear the card backs.
  const tell=await host.evaluate(el=>{
    const box=(s:string)=>el.querySelector(s)!.getBoundingClientRect();
    const sprite=box('.portrait.away canvas'),cards=box('.portrait.away .cards');
    return {clearance:sprite.top-box('.duel-score').bottom,visible:(cards.top-sprite.top)/sprite.height};
  });
  expect(tell.clearance).toBeGreaterThanOrEqual(0);
  expect(tell.visible).toBeGreaterThanOrEqual(.84);
  await page.screenshot({path:info.outputPath('debt-tell.png')});
  const before=await read(page,key);
  if(!isMobile){
    await page.reload();
    await expect(move('callIt')).toBeVisible({timeout:50000});
    expect((await read(page,key)).collection).toEqual(before.collection);
    await page.keyboard.press('i');
  }else await move('callIt').tap();
  await expect(host.locator('.deal-caption')).toContainText('Caught in the act');
  await expect(host.locator('.away.corner')).toContainText('Nerve 90');
  await use(move('next'),isMobile);
  await expect(host.locator('.hand-id')).toContainText('Hand 02');
  const after=await read(page,key);
  expect(after.ticks).toBe(g.ticks);
  expect(after.collection?.game?.history).toEqual(['spritzer','callIt','next']);
  const hand=after.collection!.game!;
  const view=battleView(hand);
  const command:BattleAction=view.actions.includes('check')?'check':'call';
  await use(move(command),isMobile);
  await expect(host.locator('.hand-id')).toContainText('Flop');
  expect((await read(page,key)).collection?.game).toEqual(playBattle(hand,command));
  await page.screenshot({path:info.outputPath('debt-flop.png')});
});
