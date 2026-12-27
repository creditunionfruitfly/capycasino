import { expect, test, type Page } from '@playwright/test';
import roster from '../../data/resort-staff.json' with { type:'json' };
import repertoire from '../../data/cast-repertoire.json' with { type:'json' };
import { enterResort, seedSave } from './guest.ts';

const read=(page:Page)=>page.evaluate(()=>JSON.parse(document.body.dataset.castStats!));
test('rehearses dealer contact and self-service at the selected station without advancing the saved schedule',async({page,isMobile},info)=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:768,height:432});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await seedSave(page,{schemaVersion:2,name:'Cinder',seed:'cast shift',ticks:8980,balance:81234,heat:0,coolingTicks:0,consecutiveLosses:1});
  await page.goto('?flags=resort-cast&lookdev=cast&stats=1');
  await enterResort(page);
  const subject=page.getByLabel('Station or actor'),game=page.getByRole('combobox',{name:'Repertoire',exact:true}),action=page.getByRole('combobox',{name:'Action',exact:true});
  await expect.poll(async()=>(await read(page)).postCount).toBe(24);
  // Check every game/action menu using the real change handlers. Each click
  // needn't run a second and a half of software-rendered animation.
  await page.evaluate(({stations,games})=>{
    const [subject,game,action]=document.querySelectorAll<HTMLSelectElement>('#cast-rehearsal select');
    const change=(el:HTMLSelectElement,id:string)=>{el.value=id;el.dispatchEvent(new Event('change'));};
    for(const [id,spec] of Object.entries(games)){
      const post=stations.find(s=>s.gameIds.includes(id));
      change(subject!,post?.id??id);change(game!,id);
      if(JSON.stringify(Array.from(action!.options,o=>o.value))!==JSON.stringify(spec.actions))throw Error(id);
    }
  },{stations:roster.stations,games:repertoire.games});
  await subject.selectOption('table--4.5_9.4');await game.selectOption('blackjack');await action.selectOption('shoe-deal');
  await expect.poll(async()=>(await read(page)).clip).toBe('capy.dealer.deal.shoe-deal');
  await page.getByRole('button',{name:'Replay',exact:true}).click();
  // A slow software renderer can consume five wall seconds before 36 active ticks.
  await expect(page.locator('#cast-rehearsal output')).toHaveText('Ready',{timeout:30_000});
  expect((await read(page)).replayMarks).toEqual(['grip','contact','release']);
  await page.getByRole('button',{name:'Hold contact'}).click();
  await expect.poll(async()=>(await read(page)).action).toBe('shoe-deal');
  await page.screenshot({path:info.outputPath('dealer-rehearsal.png')});
  await subject.selectOption('video-poker');
  await expect.poll(async()=>(await read(page)).clip).toBe('capy.crowd.action.button-slap');
  await page.getByRole('button',{name:'Next handoff'}).click();
  await expect.poll(async()=>(await read(page)).tick).toBeGreaterThan(17000);
  await page.getByRole('button',{name:'Next booth departure'}).click();
  await expect(subject).toHaveValue('the-big-cheese');
  // The camera moves before the new actor's close-up rig finishes loading.
  // Require both the target and the rendered actor in the same frame.
  await expect.poll(async()=>{
    const {selected,visibleActor}=await read(page);
    return [selected?.actor,visibleActor];
  },{timeout:30_000}).toEqual(['the-big-cheese','the-big-cheese']);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  const frozen=(await read(page)).tick;
  await page.waitForTimeout(250);expect((await read(page)).tick).toBe(frozen);
  await page.reload();await enterResort(page);
  expect((await read(page)).tick).toBeLessThan(10000);
  const metrics=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats!));
  expect(metrics.characterDraws).toBeLessThanOrEqual(isMobile?40:90);
  expect(metrics.characterTriangles).toBeLessThanOrEqual(isMobile?50000:160000);
  expect(errors).toEqual([]);
});
