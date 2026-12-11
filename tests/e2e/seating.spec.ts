import { expect, test, type Page } from '@playwright/test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { enterResort, seedSave } from './guest.ts';

type Point = [number, number, number];
type Position = [number, number];
type Seat = { position: Position; exit: Position; yaw: number };
type Station = { id: string; kind: string; target: Point; seats: Seat[] };
type Stats = {
  x: number; z: number; yaw: number; camera: Point; cameraQuaternion: [number, number, number, number];
  seatPhase: string; hoveredStation: string | null; station: string | null; seatIndex: number | null;
  sitClip: string | null; sitTime: number; characterDraws: number; calls: number; triangles: number;
};

test.describe.configure({ timeout: 180_000 });

const stats = (page: Page): Promise<Stats> => page.evaluate(() => JSON.parse(document.body.dataset.floorStats!));

// These short routes follow clear aisles, first along Z and then along X.
// Stop each key hold on a rendered frame so different browser speeds follow the same route.
async function walk(page: Page, ...path: Position[]) {
  await page.evaluate(async points => {
    for (const [x,z] of points) {
      for (const [axis, target, positive, negative] of [
        ['z',z,'KeyS','KeyW'], ['x',x,'KeyD','KeyA'],
      ] as const) {
        const coordinate = () => JSON.parse(document.body.dataset.floorStats!)[axis] as number;
        const delta = target - coordinate();
        if (Math.abs(delta) < .13) continue;
        const code = delta > 0 ? positive : negative;
        const press = (kind: string, key: string) => window.dispatchEvent(new KeyboardEvent(kind, {code:key}));
        press('keydown','ShiftLeft');
        press('keydown',code);
        const started = performance.now();
        try {
          while ((target - coordinate()) * Math.sign(delta) > .05) {
            if (Math.abs(target-coordinate()) < 1) press('keyup','ShiftLeft');
            if (performance.now() - started > 40_000) throw Error('Blocked walking to ' + [x,z] + ' at ' + coordinate());
            await new Promise(requestAnimationFrame);
          }
        } finally { press('keyup',code); press('keyup','ShiftLeft'); }
      }
    }
    // Allow the critically damped follow camera to settle after the last key release.
    const end = Number(document.body.dataset.playTicks) + 18;
    while (Number(document.body.dataset.playTicks) < end) await new Promise(requestAnimationFrame);
  },path);
}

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

async function boot(page: Page, tier: string) {
  const key = await seedSave(page,{schemaVersion:2,name:'Linden',seed:'seating',ticks:0,balance:81234,heat:0,coolingTicks:0,consecutiveLosses:1});
  await page.goto('?stats=1&tier='+tier);
  await enterResort(page);
  await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
  const url = (await page.request.get('assets/art/resort/layout.json'));
  const layout = await url.json() as {stations: Station[]};
  return {key, stations:layout.stations};
}

function nearestStation(stations: Station[], x: number, z: number) {
  return stations.reduce((a,b) => Math.hypot(a.target[0]-x,a.target[2]-z) <
    Math.hypot(b.target[0]-x,b.target[2]-z) ? a : b);
}

async function atSeat(page: Page, station: Station, mobile: boolean) {
  await expect.poll(async () => (await stats(page)).seatPhase,{timeout:45_000}).toBe('seated');
  const state = await stats(page);
  expect(state.station).toBe(station.id);
  expect(state.characterDraws).toBe(0);
  expect(state.calls).toBeLessThanOrEqual(mobile?120:250);
  const direction = new Vector3(0,0,-1).applyQuaternion(
    new Quaternion().fromArray(state.cameraQuaternion));
  const targetDirection = new Vector3(...station.target).sub(new Vector3(...state.camera)).normalize();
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
  const {key,stations} = await boot(page,isMobile?'phone':'desktop');
  const table = nearestStation(stations,-4.5,9.4);
  await walk(page,[-3.5,14]);
  const {position:chair,yaw} = table.seats[0]!;
  const pose = await stats(page);
  expect(Math.hypot(pose.x-chair[0],pose.z-chair[1])).toBeGreaterThan(1.5);
  const point: Point = [chair[0]-.32*Math.sin(yaw),.97,chair[1]-.32*Math.cos(yaw)];
  if (!isMobile) {
    const {x,y} = await screenPoint(page,point);
    await page.mouse.move(x,y);
    await expect.poll(async () => (await stats(page)).hoveredStation).toBe(table.id);
    await page.screenshot({path:info.outputPath('blackjack-hover.png')});
  }
  await select(page,point,isMobile);
  const transition = await page.evaluate(async () => {
    const samples: Stats[] = [];
    const start = performance.now();
    do {
      await new Promise(requestAnimationFrame);
      samples.push(JSON.parse(document.body.dataset.floorStats!));
      if (performance.now()-start > 45_000) throw Error('Seat transition did not complete');
    } while (samples.at(-1)!.seatPhase !== 'seated');
    return samples;
  });
  expect(transition.some(s=>s.seatPhase==='approaching')).toBe(true);
  const sitting = transition.filter(s=>s.seatPhase==='sitting');
  expect(sitting.some(s=>s.sitClip?.includes('sit') && s.sitTime>0)).toBe(true);
  expect(new Set(sitting.map(s=>s.camera.join(','))).size).toBeGreaterThan(1);
  const {leave,seat} = await atSeat(page,table,isMobile);
  expect(seat.position).toEqual(chair);
  await page.screenshot({path:info.outputPath('blackjack-seat.png')});
  await page.keyboard.press('Space');
  await page.keyboard.press('Digit5');
  await expect(page.locator('#player-balance')).toHaveText('CB$ 81,234');
  await expect(leave).toBeVisible();
  await leave.click();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
  const back = await stats(page);
  expect(Math.hypot(back.x-seat.exit[0],back.z-seat.exit[1])).toBeLessThan(.2);
  await expect(page.locator('#view')).toBeFocused();
  await expect(page.getByRole('button',{name:/sit at/i})).toBeVisible();
  await page.keyboard.press('e');
  await atSeat(page,table,isMobile);
  await page.keyboard.press('Escape');
  await expect(leave).toBeHidden();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
  // The player stands between the lens and the middle of the felt at this chair.
  const [cx,cy,cz] = table.target;
  await select(page,[cx+1,cy,cz],isMobile);
  await atSeat(page,table,isMobile);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  await page.getByRole('button',{name:'Return to title'}).click();
  await expect(leave).toBeHidden();
  await page.getByRole('button',{name:'Enter the casino'}).click();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
  expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key)).toMatchObject({balance:81234,heat:0,consecutiveLosses:1});
});

test('aims at an individual cabinet, honors reduced motion, and ignores a drag', async ({page,isMobile},info) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const {stations} = await boot(page,isMobile?'low':'desktop');
  const machine = nearestStation(stations,-21.75,-.1);
  await walk(page,[-1,22],[-1,6.3],[-21.75,6.3],[-21.75,3.9]);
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
  await expect.poll(async () => Math.abs((await stats(page)).yaw-initialYaw)).toBeGreaterThan(.12);
  expect((await stats(page)).seatPhase).toBe('roaming');
  await select(page,machine.target,isMobile);
  const {leave} = await atSeat(page,machine,isMobile);
  const fixed = (await stats(page)).camera;
  await page.screenshot({path:info.outputPath('cabinet-seat.png')});
  expect((await stats(page)).camera).toEqual(fixed);
  await leave.click();
  await expect.poll(async () => (await stats(page)).seatPhase).toBe('roaming');
});

test('keeps the physical craps table standing',async ({page,isMobile},info) => {
  const {stations} = await boot(page,isMobile?'low':'desktop');
  expect(stations.every(s=>Math.hypot(s.target[0]-9.7,s.target[2]-9.5)>1)).toBe(true);
  await walk(page,[0,12],[9.7,12]);
  // The avatar can cover the center of this table from the aisle. Aim at the visible right rail.
  await select(page,[10.85,1.23,10.35],isMobile);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button',{name:'Leave',exact:true})).toBeHidden();
  await expect(page.getByRole('button',{name:/sit at/i})).toBeHidden();
  expect((await stats(page)).station).toBeNull();
  await page.screenshot({path:info.outputPath('standing-craps.png')});
});
