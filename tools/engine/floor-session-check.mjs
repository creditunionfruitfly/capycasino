/* global document, indexedDB */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import catalog from '../../data/floor-programs.json' with {type:'json'};

const [url,dir,...args]=process.argv.slice(2);
const positioned=args.includes('--nearby'),flags=args.includes('--flags')?'&flags=playable-floor':'';
const lobbyBanks=args.includes('--lobby-banks');
if(lobbyBanks&&positioned)throw Error('Lobby routes start at the original entrance.');
const requested=args.filter(s=>!s.startsWith('--'));
const ids=args.includes('--all')?Object.keys(catalog.profiles):
  lobbyBanks&&!requested.length?[...Object.values(catalog.banks).map(bank=>bank[0]),'vip-gold']:requested;
if(!url||!dir||!ids.length)throw Error('Use a resort URL, evidence directory, and profile IDs.');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({args:process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const context=await browser.newContext({viewport:{width:820,height:480},reducedMotion:'reduce'});
const receipts=[],routes=[],errors=[];
const wait=(n)=>new Promise(resolve=>setTimeout(resolve,n));
async function run(id){
  const profile=catalog.profiles[id],page=await context.newPage();
  page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(id+' '+e));
  // Optional local regression starts at a chosen station's real exit. Selection, approach,
  // first-person view, wagers and recovery still use ordinary guest controls.
  if(positioned)await page.route(/\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch(),layout=await response.json();
    const get=s=>catalog.stations[s.id]??(catalog.banks[s.label]?[catalog.banks[s.label][Number(s.id.split('-').at(-1))%catalog.banks[s.label].length]]:[]);
    const s=layout.stations.find(s=>get(s).includes(id));if(s)layout.spawn=s.seats[0].exit;
    else if(id==='money-wheel')layout.spawn=[-4.75,18.3];else if(id==='craps'||id==='crapless')layout.spawn=[9.7,11.6];
    await route.fulfill({response,json:layout});
  });
  await page.goto(url+'?stats=1'+flags);
  await page.bringToFront();
  await page.waitForFunction(()=>document.body.dataset.ready==='true');
  if(await page.locator('#welcome').isVisible()){await page.getByLabel('Name your capybara').fill('Arden');await page.getByRole('button',{name:'Enter the resort'}).click();}
  if(await page.locator('#enter').isVisible())await page.locator('#enter').click();
  const {channel}=await (await page.request.get(new URL('version.json',url).href)).json();
  const save=()=>page.evaluate(async channel=>{
    const key='capycasino:'+channel+':run';
    if(localStorage.getItem('capycasino:'+channel+':fallback'))return JSON.parse(localStorage.getItem(key));
    const db=await new Promise((resolve,reject)=>{const op=indexedDB.open('capycasino-'+channel);op.onsuccess=()=>resolve(op.result);op.onerror=()=>reject(op.error);});
    try{return await new Promise((resolve,reject)=>{const read=db.transaction('saves').objectStore('saves').get(key);read.onsuccess=()=>resolve(JSON.parse(read.result));read.onerror=()=>reject(read.error);});}finally{db.close();}
  },channel);
  const go=async()=>{
    await page.locator('#floor-directory-button').click();
    await page.locator('#directory-game').selectOption(id);await page.locator('#directory-go').click();
    await page.locator('#station-game').waitFor({state:'visible',timeout:180000});
    await page.waitForFunction(title=>document.getElementById('station-title')?.textContent===title,profile.title,{timeout:90000});
    return page.evaluate(()=>JSON.parse(document.body.dataset.floorStats).station);
  };
  try{
    if(lobbyBanks){
      const layout=await (await page.request.get(new URL('assets/art/resort/layout.json',url).href)).json();
      const stats=()=>page.evaluate(()=>JSON.parse(document.body.dataset.floorStats));
      await page.waitForFunction(()=>document.body.dataset.floorStats);
      const initial=await stats(),startTick=await page.evaluate(()=>Number(document.body.dataset.playTicks));
      assert.deepEqual([initial.x,initial.z],layout.spawn);
      await page.locator('#floor-directory-button').click();
      await page.locator('#directory-game').selectOption(id);
      await page.locator('#directory-go').click();
      await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats).seatPhase==='approaching',undefined,{timeout:15000});
      await page.locator('#station-game').waitFor({state:'visible',timeout:300000});
      assert.equal(await page.locator('#station-title').innerText(),profile.title);
      await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats).seatPhase==='seated');
      const end=await stats(),fixture=layout.stations.find(s=>s.id===end.station);
      assert.ok(fixture,'Floor stats must identify the selected physical fixture');
      const bank=catalog.banks[fixture.label];
      const programs=bank?[bank[Number(fixture.id.split('-').at(-1))%bank.length]]:catalog.stations[fixture.id];
      assert.ok(programs?.includes(id),'The fixture must be assigned to the requested program');
      const ticks=await page.evaluate(()=>Number(document.body.dataset.playTicks))-startTick;
      assert.ok(ticks>30);
      routes.push({id,title:profile.title,bank:fixture.label,station:fixture.id,start:layout.spawn,end:[end.x,end.z],ticks});
      await page.screenshot({path:dir+'/'+id+'.png'});
      await page.locator('#leave-seat').click();
      await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats).seatPhase==='roaming');
      console.log(id,fixture.id,ticks+' ticks from the lobby');
      return;
    }
    const station=await go(),before=await save(),start=before.wagers[station]?.sequence??0;
    const actions=page.locator('#station-actions');
    const click=async name=>{
      const button=actions.getByRole('button',{name,exact:true});
      if(await button.count())return button.click();
      await actions.getByLabel('Additional decisions').selectOption(name);
      await actions.getByRole('button',{name:'Confirm',exact:true}).click();
    };
    const ticket=['keno','sportsbook-and-racebook'].includes(profile.gameId);
    if(id==='keno'){
      await page.getByRole('button',{name:'Mark numbers'}).click();
      for(const k of ['1','7','27','61','80'])await page.getByRole('dialog',{name:'Keno ticket'}).getByRole('button',{name:k,exact:true}).click();
      await page.getByRole('button',{name:'Done',exact:true}).click();
    }else if(ticket){
      await page.getByRole('button',{name:'Choose entrant'}).click();
      await page.getByRole('dialog',{name:'Posted odds'}).getByRole('button',{name:/gross/}).first().click();
    }
    await actions.locator('button').first().click();
    const waitRound=async predicate=>{
      for(let n=0;n<180;n++){const data=await save(),r=data.wagers[station]?.round;if(r&&predicate(r))return {data,r};await wait(140);}
      throw Error('Wager did not advance: '+await page.locator('#station-notice').innerText());
    };
    let {data,r}=await waitRound(r=>r.id>start),held='';
    if(ticket){
      await page.locator('#leave-seat').click();await page.reload();await page.waitForFunction(()=>document.body.dataset.ready==='true');
      if(await page.locator('#enter').isVisible())await page.locator('#enter').click();
      assert.equal(await go(),station,'A returning ticket must lead to its original station');
      const stored=(await save()).wagers[station].round;assert.equal(stored.id,r.id);
      const due=r.privateState.dueTick;
      await page.waitForFunction(d=>Number(document.body.dataset.playTicks)>=d+30,due,{timeout:680000});
      ({data,r}=await waitRound(r=>r.grossCents!==undefined));
    }
    for(let step=0;r.grossCents===undefined && step<850;step++){
      const offered=r.actions;
      let action;
      if(profile.gameId==='video-poker' && !held){held=r.pieces[0].value;action='Hold 1';}
      else action=['Draw','Cash out','Next hand','Check','Call','Roll','Reveal','Collect','Stand','House way','Play','Let ride','War','Fold'].find(a=>offered.includes(a))??offered[0];
      const old=r.step;
      if(action==='Reveal' && r.privateState.dueTick){
        await page.waitForFunction(d=>Number(document.body.dataset.playTicks)>=d,r.privateState.dueTick,{timeout:180000});
        ({data,r}=await waitRound(next=>next.id===r.id&&next.grossCents!==undefined));
        continue;
      }
      const afterWait=(await save()).wagers[station].round;
      if(afterWait.grossCents===undefined)await click(action);
      ({data,r}=await waitRound(r=>r.step>old||r.grossCents!==undefined));
    }
    assert.equal(typeof r.grossCents,'number');
    assert.equal(data.balanceCents,before.balanceCents-r.stakeCents+r.grossCents);
    if(held)assert.equal(r.pieces[0].value,held);
    const amount=page.locator('#station-receipt');
    await amount.filter({hasText:'Gross'}).waitFor();
    const cents=(text)=>Math.round(100*Number(text.replaceAll(',','').trim()));
    const receipt=await amount.innerText();
    const amounts=[...receipt.matchAll(/CB\$\s*(-?[\d,.]+)/g)].map(match=>cents(match[1]));
    assert.deepEqual(amounts,[r.stakeCents,r.grossCents,r.grossCents-r.stakeCents],receipt);
    assert.equal(cents((await page.locator('#player-balance').textContent()).replace('CB$','')),data.balanceCents);
    const stats=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats));
    const output={id,station,round:r.id,stake:r.stakeCents,gross:r.grossCents,net:r.grossCents-r.stakeCents,balance:data.balanceCents,
      label:receipt,draws:stats.calls,triangles:stats.triangles,pieces:r.pieces};
    await page.screenshot({path:dir+'/'+id+'.png'});
    console.log(id,output.label);receipts.push(output);
    await page.locator('#leave-seat').click();
  }catch(e){
    const state=await page.evaluate(()=>({ticks:document.body.dataset.playTicks,
      floor:JSON.parse(document.body.dataset.floorStats??'{}'),visibility:document.visibilityState,
      notice:document.getElementById('station-notice')?.textContent,directory:document.querySelector('#floor-directory p')?.textContent}));
    await writeFile(dir+'/'+id+'-failure.json',JSON.stringify(state,null,2));
    errors.push(id+' '+e);console.error(id,e);await page.screenshot({path:dir+'/'+id+'-failed.png'});
  }
  finally{await page.close();await writeFile(dir+'/receipts.json',JSON.stringify({receipts,routes,errors},null,2));}
}
try{for(const id of ids)await run(id);}finally{await context.close();await browser.close();}
if(errors.length)process.exitCode=1;
