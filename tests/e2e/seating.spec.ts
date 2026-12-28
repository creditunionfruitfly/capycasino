import { expect, test, type Page } from '@playwright/test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import { desktopCaptureViewport, enterResort, seedSave } from './guest.ts';

type Point = [number, number, number];
type Position = [number, number];
type Seat = { position: Position; exit: Position; yaw: number };
type Station = { id: string; label:string; kind: string; target: Point; seats: Seat[] };
type Stats = {
  x: number; z: number; yaw: number; camera: Point; cameraQuaternion: [number, number, number, number];
  seatPhase: string; hoveredStation: string | null; station: string | null; seatIndex: number | null;
  sitClip: string | null; sitTime: number; playerDraws:number; floorDraws:number; floorTriangles:number; calls: number; triangles: number;
};

test.describe.configure({ timeout: 180_000 });

const stats = (page: Page): Promise<Stats> => page.evaluate(() => JSON.parse(document.body.dataset.floorStats!));

async function screenPoint(page: Page, point: Point) {
  const view = page.viewportSize()!;
  const state = await stats(page);
  const camera = new PerspectiveCamera(58,view.width/view.height,.045,145);
  camera.position.fromArray(state.camera);
  camera.quaternion.fromArray(state.cameraQuaternion);
  camera.updateMatrixWorld();
  const projected = new Vector3(...point).project(camera);
  expect(Math.abs(projected.x)).toBeLessThan(1);
  expect(Math.abs(projected.y)).toBeLessThan(1);
  expect(projected.z).toBeLessThan(1);
  return {x:(1+projected.x)*view.width/2,y:(1-projected.y)*view.height/2};
}

async function select(page: Page, point: Point, touch: boolean) {
  const {x,y} = await screenPoint(page,point);
  if (touch) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
}

async function boot(page: Page, tier: string, start: Position | ((stations:Station[])=>Position),vip=false) {
  if (tier === 'desktop') await page.setViewportSize(desktopCaptureViewport);
  // Start in the aisle beside this fixture. Keep the served station data,
  // colliders, character, camera and normal input for the entire approach.
  let spawn: Position;
  const layoutURL = /\/assets\/art\/resort\/layout\.json(?:\?|$)/;
  await page.route(layoutURL,async route => {
    const response = await route.fetch();
    const layout=await response.json();
    spawn=typeof start==='function'?start(layout.stations):start;
    await route.fulfill({response,json:{...layout,spawn}});
  });
  const layoutResponse = page.waitForResponse(layoutURL);
  const key = await seedSave(page,{schemaVersion:2,name:'Linden',seed:'seating',ticks:0,balance:vip?251000:81234,heat:0,coolingTicks:0,consecutiveLosses:1});
  await page.goto('?stats=1&tier='+tier+(vip?'&flags=vip':''));
  await enterResort(page);
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  const layout = await (await layoutResponse).json() as {stations: Station[]};
  const state = await stats(page);
  expect([state.x,state.z]).toEqual(spawn!);
  return {key, stations:layout.stations,live:await page.locator('#floor-directory-button').isVisible()};
}

function nearestStation(stations: Station[], x: number, z: number) {
  return stations.reduce((a,b) => Math.hypot(a.target[0]-x,a.target[2]-z) <
    Math.hypot(b.target[0]-x,b.target[2]-z) ? a : b);
}

async function atSeat(page: Page, station: Station, mobile: boolean) {
  await expect.poll(async () => (await stats(page)).seatPhase,{timeout:45_000}).toBe('seated');
  const state = await stats(page);
  expect(state.station).toBe(station.id);
  expect(state.playerDraws).toBe(0);
  expect(state.calls).toBeLessThanOrEqual(mobile?120:250);
  const direction = new Vector3(0,0,-1).applyQuaternion(
    new Quaternion().fromArray(state.cameraQuaternion));
  const focus=new Vector3(...station.target);
  if(await page.locator('#station-game').isVisible()){
    if(station.kind==='cabinet'||station.kind==='terminal')focus.y=1.35;
    if(station.kind==='table'){
      const chair=station.seats[state.seatIndex!]!.position;
      focus.set(.78*focus.x+.22*chair[0],.82,.78*focus.z+.22*chair[1]);
    }
  }
  const targetDirection = focus.sub(new Vector3(...state.camera)).normalize();
  expect(direction.dot(targetDirection)).toBeGreaterThan(.96);
  const leave = page.getByRole('button',{name:'Leave',exact:true});
  await expect(leave).toBeVisible();
  const box = (await leave.boundingBox())!, view = page.viewportSize()!;
  expect(box.x).toBeGreaterThan(view.width/2);
  expect(box.y).toBeGreaterThan(view.height/2);
  expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(44);
  expect(state.seatIndex).not.toBeNull();
  return {leave,seat:station.seats[state.seatIndex!]!};
}

test('approaches a blackjack chair, frames the felt, and restores floor controls', async ({page,isMobile},info) => {
  // Three desktop SwiftShader captures can take over a minute. The approach
  // still has to finish within the same 180 simulation ticks.
  if(!isMobile)test.setTimeout(240_000);
  const {key,stations,live} = await boot(page,isMobile?'phone':'desktop',[-3.5,14]);
  const table = nearestStation(stations,-4.5,9.4);
  const preview = page.getByRole('region',{name:'Table preview'});
  await expect(preview).toBeHidden();
  const {position:chair,yaw} = table.seats[0]!;
  const pose = await stats(page);
  expect(Math.hypot(pose.x-chair[0],pose.z-chair[1])).toBeGreaterThan(1.5);
  const point: Point = [chair[0]-.32*Math.sin(yaw),.97,chair[1]-.32*Math.cos(yaw)];
  if (!isMobile) {
    const {x,y} = await screenPoint(page,point);
    await page.mouse.move(x,y);
    // Hover picking and the observable stats update on a rendered floor frame.
    await page.waitForFunction(id => JSON.parse(document.body.dataset.floorStats!).hoveredStation === id,
      table.id, {timeout:45_000});
    await page.screenshot({path:info.outputPath('blackjack-hover.png')});
  }
  await select(page,point,isMobile);
  const transition = await page.evaluate(async () => {
    const samples: Stats[] = [];
    const firstTick = Number(document.body.dataset.playTicks);
    do {
      await new Promise(requestAnimationFrame);
      samples.push(JSON.parse(document.body.dataset.floorStats!));
      if (samples.at(-1)!.seatPhase !== 'seated' && !document.getElementById('table-preview')!.hidden) {
        throw Error('Table preview shown before seating completed');
      }
      if (Number(document.body.dataset.playTicks)-firstTick > 180) throw Error('Seat transition exceeded six simulation seconds');
    } while (samples.at(-1)!.seatPhase !== 'seated');
    return samples;
  });
  expect(transition.some(s=>s.seatPhase==='approaching')).toBe(true);
  const sitting = transition.filter(s=>s.seatPhase==='sitting');
  expect(sitting.some(s=>s.sitClip?.includes('sit') && s.sitTime>0)).toBe(true);
  expect(new Set(sitting.map(s=>s.camera.join(','))).size).toBeGreaterThan(1);
  const {leave,seat} = await atSeat(page,table,isMobile);
  expect(seat.position).toEqual(chair);
  if(live){
    const game=page.locator('#station-game'),panel=page.locator('#station-result');
    await expect(game).toBeVisible();await expect(page.locator('#station-title')).toHaveText('Shoe Blackjack');
    await expect(preview).toBeHidden();await expect(page.locator('#chip-total')).toContainText('Min');
    await expect(page.locator('#station-stake')).toBeHidden();
    await page.locator('#chip-tray [data-cents="2500"]').click();
    await page.locator('[data-spot="Main"]').click();
    await expect(page.locator('#chip-total')).toHaveText('CB$ 25');
    await page.screenshot({path:info.outputPath('blackjack-draft.png')});
    await game.getByRole('button',{name:'Deal',exact:true}).click();
    await expect(page.locator('#station-receipt')).toContainText('Stake CB$ 25');
    await expect(panel.locator('.station-card').first()).toBeVisible();
    const saved=()=>page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)!).wagers[id].round,{key,id:table.id});
    const hand=await saved();
    const labor=page.getByRole('button',{name:'Labor',exact:true});
    await labor.click();await expect(page.getByRole('dialog',{name:'Labor board'})).toBeVisible();
    await page.keyboard.press('h');
    await page.locator('#labor-gigs button').first().click();
    if(await page.locator('#labor-play').isVisible()){
      const prior=await stats(page);
      await page.locator('#labor-play').click();await page.locator('#work-primary').click();
      await expect(page.locator('#work')).toHaveAttribute('data-view','playing');
      await page.keyboard.press('h');await page.keyboard.press('s');await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Escape');await expect(page.locator('#work')).toHaveAttribute('data-view','paused');
      await page.locator('#work-secondary').click();
      const after=await stats(page);
      expect([after.x,after.z,after.yaw,after.seatIndex]).toEqual([prior.x,prior.z,prior.yaw,prior.seatIndex]);
    }
    await page.keyboard.press('Escape');await expect(labor).toBeFocused();
    expect((await saved()).step).toBe(hand.step);
    await page.screenshot({path:info.outputPath('blackjack-seat.png')});
    await leave.click();await expect(game).toBeHidden();
    await expect.poll(async()=>(await stats(page)).seatPhase,{timeout:45_000}).toBe('roaming');
    const back=await stats(page);expect(Math.hypot(back.x-seat.exit[0],back.z-seat.exit[1])).toBeLessThan(.2);
    await expect(page.locator('#view')).toBeFocused();await expect(page.locator('#sit-prompt')).toBeVisible();
    await page.keyboard.press('e');await atSeat(page,table,isMobile);
    expect((await saved()).id).toBe(hand.id);
    if(hand.grossCents===undefined){
      await expect(game.getByRole('button',{name:'Stand',exact:true})).toBeEnabled();
      if(isMobile)await game.getByRole('button',{name:'Stand',exact:true}).tap();else await page.keyboard.press('s');
    }
    // The resumed decision shares the save queue with the pit and the
    // other guests. Wait for a posted return before rereading the ledger.
    await expect(page.locator('#station-receipt')).toContainText('Gross',{timeout:30_000});
    const round=await saved();expect(round.id).toBe(hand.id);
    const {balanceCents,pit}=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
    expect(balanceCents).toBe(8123400-round.stakeCents+round.grossCents);
    // A Labor break and a return to the same hand do not create a second
    // opening stake, a second table or a duplicate count sample.
    expect(pit.hands).toEqual([[2500,expect.any(Number)]]);
    expect(pit.tables).toEqual([[table.id,expect.any(Number)]]);
    await page.keyboard.press('Escape');await expect(leave).toBeHidden();return;
  }
  await expect(preview.getByRole('heading')).toHaveText('Blackjack');
  await expect(preview.getByRole('img',{name:'Face-down card'})).toBeVisible();
  const chip = preview.getByRole('combobox'), add = preview.getByRole('button',{name:'Add chip'});
  const hit = preview.getByRole('button',{name:'Hit'}), stand = preview.getByRole('button',{name:'Stand'});
  const wager = preview.getByRole('status',{name:'Preview wager'});
  expect(await chip.locator('option').allTextContents()).toEqual(['5','25','100','500','1,000','5,000','25,000']);
  const before = await stats(page);
  await page.keyboard.press('h');
  await expect(hit).toHaveAttribute('aria-pressed','true');
  if (isMobile) { await stand.tap(); await chip.selectOption('25'); await add.tap(); }
  else { await page.keyboard.press('s'); await page.keyboard.press('2'); await add.click(); }
  await expect(stand).toHaveAttribute('aria-pressed','true');
  await expect(hit).toHaveAttribute('aria-pressed','false');
  await expect(wager).toHaveText('CB$ 25');
  await expect(preview.getByRole('img')).toHaveCount(4);
  const labor = page.getByRole('button',{name:'Labor',exact:true});
  await labor.click();
  await expect(page.getByRole('dialog',{name:'Labor board'})).toBeVisible();
  await page.keyboard.press('h'); await page.keyboard.press('7'); await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await expect(labor).toBeFocused();
  await expect(leave).toBeVisible();
  await expect(stand).toHaveAttribute('aria-pressed','true');
  await expect(chip).toHaveValue('25');
  await expect(wager).toHaveText('CB$ 25');
  const after = await stats(page);
  expect([after.x,after.z,after.yaw,after.floorDraws,after.floorTriangles]).toEqual([before.x,before.z,before.yaw,before.floorDraws,before.floorTriangles]);
  const controls = preview.locator('button,select');
  for (const box of await controls.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))) {
    expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(44);
    expect(box.right).toBeLessThan((await leave.boundingBox())!.x);
  }
  await page.screenshot({path:info.outputPath('blackjack-seat.png')});
  await preview.getByRole('button',{name:'Clear preview wager'}).click();
  await expect(wager).toHaveText('CB$ 0');
  await add.click();
  await page.keyboard.press('Space');
  await page.keyboard.press('Digit5');
  await expect(page.locator('#player-balance')).toHaveText('CB$ 81,234');
  await expect(leave).toBeVisible();
  await leave.click();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
  const back = await stats(page);
  expect(Math.hypot(back.x-seat.exit[0],back.z-seat.exit[1])).toBeLessThan(.2);
  await expect(preview).toBeHidden();
  await expect(page.locator('#view')).toBeFocused();
  await expect(page.getByRole('button',{name:/sit at/i})).toBeVisible();
  await page.keyboard.press('e');
  await atSeat(page,table,isMobile);
  await expect(chip).toHaveValue('5');
  await expect(wager).toHaveText('CB$ 0');
  await expect(stand).toHaveAttribute('aria-pressed','false');
  await page.keyboard.press('Escape');
  await expect(leave).toBeHidden();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
  // The player stands between the lens and the middle of the felt at this chair.
  const [cx,cy,cz] = table.target;
  await select(page,[cx+1,cy,cz],isMobile);
  await atSeat(page,table,isMobile);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  await expect(preview).toBeHidden();
  await page.getByRole('button',{name:'Return to title'}).click();
  await expect(leave).toBeHidden();
  await expect(preview).toBeHidden();
  await page.getByRole('button',{name:'New game',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Welcome to the resort'})).toBeVisible();
  await expect(preview).toBeHidden();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Enter the casino'}).click();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
  const stored=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  expect(stored.balanceCents??stored.balance*100).toBe(8123400);
  expect(stored).toMatchObject({heat:0,consecutiveLosses:1});
});

async function editStake(page: Page) {
  const stake = page.getByLabel('Stake CB$', {exact:true});
  await stake.fill('30');
  await page.keyboard.press('Backspace');
  await expect(stake).toHaveValue('3');
  await expect(stake).toBeFocused();
}

test('aims at an individual cabinet, honors reduced motion, and ignores a drag', async ({page,isMobile},info) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const {stations,live} = await boot(page,isMobile?'low':'desktop',[-21.75,3.9]);
  const machine = nearestStation(stations,-21.75,-.1);
  const {x,y} = await screenPoint(page,machine.target);
  const initialYaw = (await stats(page)).yaw;
  if (isMobile) {
    const input = await page.context().newCDPSession(page);
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+35,y}]});
    await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await input.detach();
  } else {
    await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x+35,y); await page.mouse.up();
  }
  // Like hover picking, a camera drag becomes observable on a rendered frame.
  await expect.poll(async () => Math.abs((await stats(page)).yaw-initialYaw),{timeout:30_000}).toBeGreaterThan(.12);
  expect((await stats(page)).seatPhase).toBe('roaming');
  await select(page,machine.target,isMobile);
  const {leave} = await atSeat(page,machine,isMobile);
  await expect(page.getByRole('region',{name:'Table preview'})).toBeHidden();
  if(live){
    const game=page.locator('#station-game');await expect(game).toBeVisible();
    await editStake(page);
    await game.getByRole('button',{name:'Spin',exact:true}).click();
    await expect(page.locator('#station-receipt')).toContainText('Stake CB$ 3 · Gross');
    await expect(page.locator('#station-result')).toContainText('Reel 1');
  }
  const fixed = (await stats(page)).camera;
  await page.screenshot({path:info.outputPath('cabinet-seat.png')});
  expect((await stats(page)).camera).toEqual(fixed);
  if (live) {
    await page.locator('#station-rules-button').focus();
    await page.keyboard.press('Backspace');
  } else await leave.click();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
});

test('keeps the physical craps table standing',async ({page,isMobile},info) => {
  const {stations,live} = await boot(page,isMobile?'low':'desktop',[9.7,12]);
  expect(stations.every(s=>Math.hypot(s.target[0]-9.7,s.target[2]-9.5)>1)).toBe(true);
  // The avatar can cover the center of this table from the aisle. Aim at the visible right rail.
  await select(page,[10.85,1.23,10.35],isMobile);
  await page.keyboard.press('Enter');
  if(live){
    await expect(page.locator('#station-game')).toBeVisible({timeout:45000});
    expect((await stats(page)).station).toBe('craps-rail');expect((await stats(page)).sitClip).toBeNull();
    await page.locator('[data-spot="Pass"]').click();
    await page.locator('#station-actions').getByRole('button',{name:'Roll',exact:true}).click();
    // On Desktop SwiftShader the default five seconds sometimes covers just one frame.
    await expect(page.locator('#station-result')).toContainText('Die 1',isMobile?{}:{timeout:15_000});
    await page.screenshot({path:info.outputPath('standing-craps.png')});
    await page.getByRole('button',{name:'Leave',exact:true}).click();return;
  }
  await expect(page.getByRole('button',{name:'Leave',exact:true})).toBeHidden();
  await expect(page.getByRole('button',{name:/sit at/i})).toBeHidden();
  expect((await stats(page)).station).toBeNull();
  await page.screenshot({path:info.outputPath('standing-craps.png')});
});

test('leaves the VIP blackjack table and takes the adjacent slot stool',async ({page,isMobile}) => {
  test.skip(isMobile,'The cabinet touch interaction is covered in its own test.');
  // Positions move when the salon expands. Saved wagers still use the same IDs.
  const vipTable=(stations:Station[])=>stations.find(s=>s.id==='table--7.15_-18.4')!;
  const {stations,live} = await boot(page,'desktop',list=>vipTable(list).seats[1]!.exit,true);
  const table=vipTable(stations), slot=stations.find(s=>s.id==='vip-slot')!;
  await page.getByRole('button',{name:live?/Sit at Salon (Double Deck|Shoe)/:'Sit at Blackjack'}).click();
  const {leave} = await atSeat(page,table,false);
  if(live){
    await page.locator('[data-spot="Main"]').click();
    await page.getByRole('button',{name:'Deal',exact:true}).click();
  }
  else await page.getByRole('button',{name:'Add chip'}).click();
  await leave.click();
  // Turn in place in the aisle between the table and the cabinet.
  await page.mouse.move(700,185); await page.mouse.down(); await page.mouse.move(72,185); await page.mouse.up();
  await page.keyboard.down('w');
  try { await expect(page.getByRole('button',{name:live?'Sit at '+catalog.profiles['vip-gold'].title:'Sit at VIP Video Slot'})).toBeVisible({timeout:15000}); }
  finally { await page.keyboard.up('w'); }
  await page.keyboard.press('e');
  await atSeat(page,slot,false);
  await expect(page.getByRole('region',{name:'Table preview'})).toBeHidden();
});

test('uses the posted game at the selected electronic terminal',async ({page,isMobile},info) => {
  test.skip(!isMobile,'Desktop table keyboard input is covered at blackjack.');
  const {stations,live} = await boot(page,'low',[46.53,21.03]);
  const terminal = nearestStation(stations,46.53,19.145);
  const options=catalog.banks['Electronic Tables'],id=options[Number(terminal.id.split('-').at(-1))%options.length]!;
  const program=catalog.profiles[id as keyof typeof catalog.profiles];
  await page.getByRole('button',{name:'Sit at '+(live?program.title:'Electronic Tables')}).tap();
  await atSeat(page,terminal,true);
  const preview = page.getByRole('region',{name:'Table preview'});
  if(live){
    await expect(page.locator('#station-title')).toHaveText(program.title);
    await expect(page.locator('#chip-tray')).toBeHidden();
    await editStake(page);
    const action=program.gameId.startsWith('roulette-')?'Spin':'Deal';
    await page.locator('#station-actions').getByRole('button',{name:action,exact:true}).tap();
    await expect(page.locator('#station-receipt')).toContainText('Stake');
    await expect(page.locator('#station-receipt')).toContainText('Stake CB$ 3');
    await page.screenshot({path:info.outputPath('electronic-table.png')});return;
  }
  await expect(preview.getByRole('heading')).toHaveText('Electronic Baccarat');
  await expect(preview).toContainText('Last banker · 7');
  await preview.getByRole('button',{name:'Banker'}).tap();
  await expect(preview.getByRole('button',{name:'Banker'})).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:info.outputPath('electronic-baccarat.png')});
});
