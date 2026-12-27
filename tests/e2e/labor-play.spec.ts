import { expect,test,type CDPSession,type Page } from '@playwright/test';
import catalog from '../../data/jobs.json' with {type:'json'};
import { freshRun } from '../../src/core/player-run.ts';
import { shift,type JobId,type Order } from '../../src/labor/shift.ts';
import { roundTicks,workUntil } from '../../src/labor/round.ts';
import { enterResort,seedSave } from './guest.ts';
import { shiftTime } from './shift-time.ts';

const ticks=(page:Page)=>page.evaluate(()=>Number(document.body.dataset.playTicks));
const seed='morning-shift';
type Advance=(ticks:number,realTime?:boolean)=>Promise<void>;
async function workOrder(p:Page,r:Order,advance:Advance,phone?:CDPSession){
  const key=(k:string)=>p.keyboard.press(k);
  const press=async (n:number)=>p.locator('#work-pad button').nth(n).tap({force:true});
  const box=(await p.locator('#work-sheet').boundingBox())!;
  const x=(v:number)=>box.x+v*box.width/960,y=(v:number)=>box.y+v*box.height/384;
  const tap=(u:number,v:number)=>p.touchscreen.tap(x(u),y(v));
  let clock=0;
  const until=async(t:number)=>{if(t>clock)await advance(t-clock);clock=t;};
  switch(r.id){
    case 'griddle-stack':
      for(const i of [0,1] as const){
        await until(i?138:12);
        const target=r.lanes[i];
        if(phone)await tap(306+target*142,255);
        else {
          const lane=i?r.lanes[0]:2;
          for(let j=0;j<Math.abs(target-lane);j++)await key(target>lane?'ArrowRight':'ArrowLeft');
        }
      }
      break;
    case 'bento-by-bike':
      if(phone)await tap(830,r.cart===0?339:191);
      else await key(r.cart===0?'ArrowDown':'ArrowUp');
      await until(r.arrival(r.target));
      if(phone)await press(3);else await key('Space');
      break;
    case 'mop-sweep':{
      if(phone){
        const cdp=phone;
        const release=await p.locator('#work-sheet').evaluateHandle(el=>{
          const last={type:''};
          el.addEventListener('pointerup',e=>last.type=(e as PointerEvent).pointerType,{once:true});
          return last;
        });
        const point=(u:number,v:number)=>[{x:x(u),y:y(v)}];
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(r.x,r.y)});
        for(const t of r.sections.flat())
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(t.x,t.y)});
        // Rest the mop before lifting. A fast flick can consume the next tap.
        clock=6;await advance(clock,true);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        expect((await release.jsonValue()).type).toBe('touch');
        await release.dispose();
      }else{
        const hold=async(name:string,count:number)=>{
          await p.keyboard.down(name);await until(clock+count);await p.keyboard.up(name);
        };
        await hold('ArrowRight',43);
        const turn=r.sections[1][1]!.y-r.y;
        if(turn)await hold(turn<0?'ArrowUp':'ArrowDown',Math.round(Math.abs(turn)/7));
        await hold('ArrowRight',28);
      }
      break;
    }
    case 'stem-trim':
      for(const i of [0,1] as const){
        await until((i?Math.max(105,r.centers[0]+21):0)+r.centers[i]);
        if(phone)await tap(580,274);else await key('Space');
      }
      break;
    case 'parcel-post':case 'sock-hop':case 'shelf-shuffle':{
      let focus=r.id==='sock-hop'?1:0;
      for(const i of [0,1] as const){
        await until(i?120:12);
        const row=r.id==='shelf-shuffle'?r.rows[i]!:undefined;
        const n=r.id==='parcel-post'?r.chutes.indexOf(r.labels[i]!):r.id==='sock-hop'?
          r.baskets[i]!.indexOf(r.samples[i]!):row!.spines.findIndex(v=>v>row!.book)-1;
        if(phone)await tap(row?310+580*(n+.5)/(row.spines.length-1):373+n*228,164);
        else if(r.id==='parcel-post')await key(['ArrowLeft','ArrowDown','ArrowRight'][n]!);
        else {
          for(let j=0;j<Math.abs(n-focus);j++)await key(n>focus?'ArrowRight':'ArrowLeft');
          focus=n;await key('Space');
        }
      }
      break;
    }
    case 'seedling-squad':
      for(const i of [0,1] as const){
        await until(i?119:9);
        if(phone)await press(0);else await p.keyboard.down('Space');
        const goal=r.bands[i]!;
        const before=Math.ceil((goal-r.radius)/1.6);
        await until(clock+(phone?before+10:Math.round(goal/1.6)));
        if(phone)await press(0);else await p.keyboard.up('Space');
      }
  }
  await until(workUntil);
}

test('all eight shifts pay exactly once, then the tenth starts a shared break',async({page,isMobile},info)=>{
  test.setTimeout(180_000);
  await page.setViewportSize(isMobile?{width:480,height:270}:{width:864,height:420});
  if(isMobile)await page.emulateMedia({reducedMotion:'reduce'});
  const advance=await shiftTime(page);
  const save=await seedSave(page,{...freshRun(seed),name:'Maple',ticks:4000});
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('?stats=1&flags=labor&tier=low');await enterResort(page);
  // Let the browser present each menu before tapping it. A forced tap can
  // arrive while the previous shift is still displaying its saving screen.
  const hit=(q:string)=>isMobile?page.locator(q).tap():page.locator(q).click();
  await hit('#floor-labor');
  await advance(0);
  const first=await ticks(page);
  // Keep the drag session alive through the return to the board.
  const touch=isMobile?await page.context().newCDPSession(page):undefined;
  // Retain gesture targets in failure traces, including swallowed clicks.
  if(touch)await page.evaluate(()=>{
    for(const type of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(type,e=>{
      if(document.querySelector('#work[open][data-view=paid]'))console.debug('Payroll input',type,(e.target as Element).id);
    },true);
  });
  for(let n=0;n<10;n++){
    const idx=n<8?n:n-4,job=catalog.jobs[idx]!;
    const game=shift(job.id as JobId,seed,first+3600*n,{assist:isMobile,toggle:isMobile},()=>{});
    const tile='#labor-gigs button:nth-child('+(idx+1)+')';
    await hit(tile);
    await expect(page.locator(tile)).toHaveAttribute('aria-pressed','true');
    await hit('#labor-play');
    await expect(page.locator('#work-title')).toHaveText(job.displayName);
    if(isMobile){
      if(n===0){
        await hit('#work-options');
        await page.getByLabel('Left-handed controls').check({force:true});
        await page.getByLabel('Shift text size').selectOption('150');
        await hit('#work-primary');
        await expect(page.locator('#work')).toHaveAttribute('data-view','intro');
      }
      await expect(page.locator('#work-primary')).toBeInViewport({ratio:1});
      await page.locator('#work-assist').check({force:true});
      if(job.id==='seedling-squad')await page.locator('#work-toggle').check({force:true});
    }
    if(isMobile&&job.id==='seedling-squad'){
      await expect(page.locator('#work-copy')).toContainText('Press again');
      await expect(page.locator('#work-primary')).toBeInViewport({ratio:1});
    }
    await hit('#work-primary');
    await expect(page.locator('#work')).toHaveAttribute('data-view','playing');
    await advance(0);
    if(n<8){
      const sizes=await page.locator('#work-pad button,#work-pause').evaluateAll(nodes=>nodes.flatMap(n=>{
        const {width,height}=n.getBoundingClientRect();return [width,height];
      }));
      if(isMobile){
        const work=page.locator('#work');
        await expect(work).toHaveCSS('font-size','21px');
        expect(await work.evaluate(w=>Math.max(w.scrollWidth-w.clientWidth,w.scrollHeight-w.clientHeight))).toBeLessThanOrEqual(1);
        expect(await work.locator('header').evaluate(h=>h.scrollWidth-h.clientWidth)).toBeLessThanOrEqual(1);
        expect((await work.boundingBox())!.height).toBeLessThanOrEqual(270);
        const left=async(q:string)=>(await page.locator(q).boundingBox())!.x;
        expect(await left('#work-pause')).toBeLessThan(await left('#work-round'));
        if(job.id==='bento-by-bike')expect(await left('#work-pad button:last-child')).toBeLessThan(await left('#work-pad button:first-child'));
      }
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
      await page.screenshot({path:info.outputPath(job.id+'.png')});
      for(let j=0;j<12;j++){
        await workOrder(page,game.order,advance,touch);
        expect(await page.locator('#work-marks').textContent(),job.displayName+' round '+(j+1)).toBe(2*j+2+' / 24');
        // The browser handles touch gestures on its own clock. Present the
        // final marks in real time so a swipe and the wage tap stay separate.
        await advance(roundTicks-workUntil,isMobile&&j===11);
        for(let k=0;k<roundTicks;k++)game.step();
      }
    }else await advance(3600);
    await expect(page.locator('#work')).toHaveAttribute('data-view','paid');
    await expect(page.locator('#work-stamp')).toHaveText(n<8?'S':'D');
    const expected=first+3600*(n+1);
    expect(await ticks(page)).toBe(expected);
    const earned=Math.min(n+1,8)*1000+Math.max(0,n-7)*150;
    expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),save)).toMatchObject({
      balanceCents:(100000+earned)*100,lastLaborCompletionTick:expected,consecutiveLaborGigs:n+1
    });
    if(n===9)await page.screenshot({path:info.outputPath('tenth-shift.png')});
    await expect(page.locator('#work-secondary')).toBeEnabled();
    await hit('#work-secondary');
    await expect(page.locator('#work')).toBeHidden();
    await expect(page.locator('#labor-board')).toBeVisible();
    if(n<9)await expect(page.locator('#labor-status')).toHaveText((n+1)+'/10 shifts');
  }
  await touch?.detach();
  await expect(page.locator('#labor-limit')).toContainText('60 min remaining');
  await expect(page.locator('#labor-play')).toBeHidden();
  await page.reload();await enterResort(page);
  await expect(page.locator('#player-balance')).toHaveText('CB$ 108,300');
  await hit('#floor-labor');await hit('#labor-gigs button:last-child');
  await expect(page.locator('#labor-status')).toHaveText('On break');
  await expect(page.locator('#labor-play')).toBeHidden();
  expect(errors).toEqual([]);
});
