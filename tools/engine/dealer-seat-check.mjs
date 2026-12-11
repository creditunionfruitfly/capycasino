/* global document, window, WebGL2RenderingContext, CanvasRenderingContext2D, indexedDB */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import catalog from '../../data/floor-programs.json' with {type:'json'};

const [url,dir,tier='desktop',...selected]=process.argv.slice(2);
if(!url||!dir)throw Error('Supply a running resort URL, evidence directory, tier, and optional profile IDs.');
const defaultIds=['shoe-blackjack','pitch-blackjack','vip-double-blackjack','vip-shoe-blackjack','yuzu-21','free-soak',
  'mini-baccarat','midi-baccarat','ez-baccarat','salon-baccarat','salon-prive','stadium-baccarat','tri-paw','hot-spring-holdem',
  'open-pai-gow','pai-gow','let-it-soak','pantanal-stud','capy-war'];
const sweep=selected.includes('--decisions'),allFaces=selected.includes('--faces'),requestedIds=selected.filter(v=>!v.startsWith('--'));
const ids=requestedIds.length?requestedIds:defaultIds;
const goals={
  'shoe-blackjack':['Hit','Double','Split','Stand'],'vip-double-blackjack':['Surrender'],
  'yuzu-21':['Double','Rescue'],'free-soak':['Double','Split'],
  'tri-paw':['Play','Fold'],'hot-spring-holdem':['Raise 4×','Raise 3×','Raise 2×','Play','Fold','Check'],
  'pantanal-stud':['Raise 1×','Raise 2×','Raise 3×','Fold'],'let-it-soak':['Pull back','Let ride'],
  'capy-war':['War','Surrender'],
};
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({args:process.env.HARDWARE_GL==='1'?['--use-angle=metal','--no-sandbox']:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const view=tier==='desktop'?{width:768,height:432}:{width:740,height:370};
const context=await browser.newContext({viewport:view,isMobile:tier!=='desktop',hasTouch:tier!=='desktop',reducedMotion:'reduce'});
const page=await context.newPage(),errors=[],receipts=[];
const press=control=>tier==='desktop'?control.click():control.tap();
let accessibilityChecked=false;
let failure;
page.on('pageerror',e=>errors.push(String(e)));
page.setDefaultTimeout(45000);

// Read the UVs consumed by an indexed GPU draw. This independently checks which faces the felt actually drew.
await page.addInitScript(()=>{
  const gl=WebGL2RenderingContext.prototype, known=new WeakMap(), bindings=new WeakMap();
  const glState=new WeakMap(), names=[...Array.from('♠♥♣♦').flatMap(s=>['A','2','3','4','5','6','7','8','9','10','J','Q','K'].map(r=>r+s)),'Joker','Back'];
  const state=(ctx)=>{if(!glState.has(ctx))glState.set(ctx,{});return glState.get(ctx);};
  const screens=new WeakMap(),paint=CanvasRenderingContext2D.prototype;
  const {fillRect,fillText}=paint;
  paint.fillRect=function(x,y,w,h){
    if(x===0 && y===0 && w===768 && h===480)screens.set(this.canvas,{rank:'',corners:[]});
    return fillRect.call(this,x,y,w,h);
  };
  paint.fillText=function(value,...rest){
    const screen=screens.get(this.canvas);
    if(screen){
      if(/^(?:[2-9]|10|[AJQK])$/.test(value))screen.rank=value;
      else if(screen.rank && /^[♠♥♣♦]$/.test(value)){screen.corners.push(screen.rank+value);screen.rank='';}
    }
    return fillText.call(this,value,...rest);
  };
  for(const op of ['texImage2D','texSubImage2D']){
    const upload=gl[op];
    gl[op]=function(...args){
      for(const source of args){
        const screen=typeof source==='object'&&source?screens.get(source):undefined;
        if(screen?.corners.length){
          const faces=screen.corners.filter((_,i)=>i%2===0);
          (window.uploadedDealerFaces??={})[faces.join('|')]=performance.now();
        }
      }
      return upload.apply(this,args);
    };
  }
  const {bindBuffer,bufferData,bindVertexArray,vertexAttribPointer,drawElements}=gl;
  gl.bindBuffer=function(target,buffer){if(target===this.ARRAY_BUFFER)state(this).buffer=buffer;return bindBuffer.call(this,target,buffer);};
  gl.bindVertexArray=function(vao){state(this).vao=vao;return bindVertexArray.call(this,vao);};
  gl.bufferData=function(target,data,...rest){
    const buf=state(this).buffer;
    if(buf && target===this.ARRAY_BUFFER && data instanceof Float32Array && data.length>=8 && data.length<=256 && data.length%8===0){
      const faces=[];
      for(let i=0;i<data.length;i+=8){
        const x=1024*data[i], y=1024*(1-data[i+5]);
        const c=(x-1)/128,r=(y-1)/146,id=r*8+c;
        if(!Number.isInteger(c)||c<0||c>7||!Number.isInteger(r)||!names[id]||Math.abs(1024*(data[i+2]-data[i])-126)>.02){faces.length=0;break;}
        faces.push(names[id]);
      }
      if(faces.length)known.set(buf,faces);
    }
    return bufferData.call(this,target,data,...rest);
  };
  gl.vertexAttribPointer=function(index,...args){
    const s=state(this);
    if(s.vao){if(!bindings.has(s.vao))bindings.set(s.vao,new Map());bindings.get(s.vao).set(index,s.buffer);}
    return vertexAttribPointer.call(this,index,...args);
  };
  gl.drawElements=function(mode,count,...args){
    const attrs=bindings.get(state(this).vao);
    if(attrs)for(const b of attrs.values()){
      const faces=known.get(b);
      if(faces && faces.length*6===count){
        const draws=window.drawnDealerFaces??={};
        draws[[...faces].sort().join('|')]=performance.now();
      }
    }
    return drawElements.call(this,mode,count,...args);
  };
});
const base=new URL(url);base.search='';
const version=await(await page.request.get(new URL('version.json',base).href)).json();
async function readSave(){
  return page.evaluate(async channel=>{
    const key='capycasino:'+channel+':run';
    if(localStorage.getItem('capycasino:'+channel+':fallback'))return JSON.parse(localStorage.getItem(key));
    const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('capycasino-'+channel);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    try{return await new Promise((resolve,reject)=>{const req=db.transaction('saves').objectStore('saves').get(key);
      req.onsuccess=()=>resolve(JSON.parse(req.result));req.onerror=()=>reject(req.error);});}finally{db.close();}
  },version.channel);
}
async function enter(){
  await page.waitForFunction(()=>document.body.dataset.ready==='true');
  if(await page.locator('#welcome').isVisible()){await page.getByLabel('Name your capybara').fill('Aster');await page.getByRole('button',{name:'Enter the resort'}).click();}
  await page.locator('#floor-directory-button').waitFor({state:'visible'});
}
async function visit(id){
  await page.locator('#floor-directory-button').click();await page.locator('#directory-game').selectOption(id);
  await page.locator('#directory-go').click();await page.locator('#station-game').waitFor({state:'visible',timeout:180000});
  const p=catalog.profiles[id];
  await page.waitForFunction(title=>document.querySelector('#station-title')?.textContent===title,p.title,{timeout:120000});
  const actual=await page.locator('#station-title').textContent();
  assert.equal(actual,p.title,'Directory should seat the guest at '+id);
  return page.evaluate(()=>JSON.parse(document.body.dataset.floorStats).station);
}
async function sample(id,choice,missing=[]){
  console.info('Visiting',id,choice??'main');
  const p=catalog.profiles[id],station=await visit(id);
  console.info('Seated',id,station);
  const prior=await readSave(),previous=prior.wagers[station]?.round;
  if(choice)await page.locator('#station-bet').selectOption(choice);
  const side=p.sideBets??{};
  if(Object.keys(side).length){
    const details=page.locator('#station-side-options');
    if(!await details.evaluate(d=>d.open))await details.locator('summary').click();
    for(const [name,limit] of Object.entries(side))await details.locator('input[data-side="'+name+'"]').fill(String(limit.minCents/100));
  }
  const label=choice??p.bets[0];
  await press(page.locator('#station-actions button').first());
  await page.waitForFunction(()=>document.querySelector('#station-receipt').textContent.includes('Stake'));
  let round=(await readSave()).wagers[station]?.round;
  if(!round||round.id===previous?.id){
    await page.waitForTimeout(250);
    round=(await readSave()).wagers[station]?.round;
  }
  assert.ok(round&&round.id!==previous?.id,'Deal must commit a new round: '+await page.locator('#station-notice').innerText());
  const units=p.gameId==='let-it-ride'?3:p.gameId==='ultimate-texas-hold-em'?2:1;
  const sideCents=Object.values(side).reduce((sum,part)=>sum+part.minCents,0);
  assert.equal(round.stakeCents,p.minCents*units+sideCents,'All displayed main and side stakes must be reserved');
  const sharedSource=round.privateState.source;
  const sourceDraw=sharedSource?(await readSave()).wagers['floor-meters']?.memory['live-table/'+sharedSource]:undefined;
  const sourceFaces=sourceDraw?.event===round.privateState.event?sourceDraw?.pieces.filter(x=>x.kind==='card').map(p=>p.value):undefined;
  const titleAtDeal=round.pieces.find(piece=>piece.kind==='ticket')?.label??p.title;
  const decisions=[];
  if(id==='shoe-blackjack' && !receipts.length && round.grossCents===undefined){
    await page.locator('#leave-seat').click();await page.reload();await enter();await visit(id);
    assert.deepEqual((await readSave()).wagers[station].round,round);
  }
  for(let i=0;round.grossCents===undefined && i<12;i++){
    if(round.actions.includes('Reveal')){
      await page.waitForFunction(()=>document.querySelector('#station-receipt').textContent.includes('Gross'),null,{timeout:120000});
    }else{
      const goal=missing.find(a=>!decisions.includes(a)&&round.actions.includes(a));
      const wanted=goal??(id==='yuzu-21'&&missing.includes('Rescue')&&round.actions.includes('Double')?'Double':undefined)??(id==='open-pai-gow'&&!decisions.length?'Set hands':id==='pantanal-stud'?'Raise 2×':id==='let-it-soak'?'Pull back':undefined);
      const move=round.actions.find(a=>a.startsWith('Low '))??[wanted,'Stand','Play','House way','War','Check','Fold'].find(a=>round.actions.includes(a))??round.actions[0];
      decisions.push(move);
      const button=page.locator('#station-actions').getByRole('button',{name:move,exact:true});
      if(tier==='desktop' && move==='Stand'){
        await button.waitFor();
        await page.waitForFunction(()=>Array.from(document.querySelectorAll('#station-actions button')).some(b=>b.textContent==='Stand'&&!b.disabled));
        await page.locator('#view').focus();await page.keyboard.press('s');
      }else await press(button);
    }
    const old=round.step;
    for(let wait=0;wait<30;wait++){
      round=(await readSave()).wagers[station].round;
      if(round.step!==old)break;
      await page.waitForTimeout(100);
    }
    assert.notEqual(round.step,old,'Decision must reach ledger: '+await page.locator('#station-notice').innerText());
  }
  assert.equal(round.profileId,id);assert.ok(Number.isSafeInteger(round.grossCents));
  assert.equal((await readSave()).balanceCents,prior.balanceCents-round.stakeCents+round.grossCents);
  const cards=round.pieces.filter(piece=>piece.kind==='card'),faces=cards.map(p=>p.value);
  if(p.gameId.includes('baccarat')){
    const points=hand=>hand.reduce((sum,piece)=>{const rank=piece.value.slice(0,-1);return sum+(rank==='A'?1:Number(rank)||0);},0)%10;
    const player=cards.filter(piece=>piece.label.startsWith('Player')),banker=cards.filter(piece=>piece.label.startsWith('Banker'));
    const pv=points(player),bv=points(banker),winner=pv===bv?'Tie':pv>bv?'Player':'Banker';
    const ez=titleAtDeal.includes(catalog.profiles['ez-baccarat'].title);
    const mult=winner==='Tie'?(label==='Tie'?9:1):winner!==label?0:label==='Player'?2:ez?(banker.length===3&&bv===7?1:2):1.95;
    assert.equal(round.grossCents,Math.round(round.stakeCents*mult),'Posted baccarat wager must settle from exposed ranks');
  }
  const shown=await page.locator('#station-result .station-card').allTextContents();
  assert.deepEqual(shown,cards.map(c=>c.label+' '+c.value));
  if(id==='stadium-baccarat'){
    assert.deepEqual(faces,sourceFaces,'The terminal must use the exact physical table card sequence');
    await page.waitForFunction(key=>window.uploadedDealerFaces?.[key]!==undefined,faces.join('|'),{timeout:15000});
  }else await page.waitForFunction(key=>performance.now()-(window.drawnDealerFaces?.[key]??-1e10)<4000,[...faces].sort().join('|'),{timeout:15000});
  if(!accessibilityChecked && id!=='stadium-baccarat'){
    await press(page.locator('#floor-menu'));
    assert.equal(await page.locator('#reduce-motion').isChecked(),true);
    const four=page.locator('#four-color-deck'), first=await four.isChecked();
    await four.setChecked(!first);
    assert.equal(await page.locator('body').getAttribute('data-four-color'),String(!first));
    await four.setChecked(first);
    await press(page.locator('#close-guide'));
    assert.deepEqual((await readSave()).wagers[station].round,round);
    assert.equal(await page.locator('#station-result .station-card[aria-label]').count(),faces.filter(f=>!['Joker','Back'].includes(f)).length);
    accessibilityChecked=true;
  }
  const stat=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats));
  const file=id+(choice?'-'+choice.toLowerCase():'')+'-'+tier;
  await page.screenshot({path:dir+'/'+file+'.png'});
  receipts.push({id,station,bet:label,side,sideCents,decisions,stake:round.stakeCents,gross:round.grossCents,faces,
    verifiedFeltDraw:id!=='stadium-baccarat',verifiedCrtUpload:id==='stadium-baccarat',calls:stat.calls,triangles:stat.triangles,meanFrameMs:stat.meanFrameMs});
  await writeFile(dir+'/receipts-'+tier+'.json',JSON.stringify({receipts,errors,failure},null,2));
  console.info(file,round.stakeCents,round.grossCents);
  await page.locator('#leave-seat').click();
  return decisions;
}
try{
  base.searchParams.set('flags','playable-floor');base.searchParams.set('stats','1');base.searchParams.set('tier',tier);
  await page.goto(base.href);await enter();
  for(const id of ids){
    if(/baccarat/.test(catalog.profiles[id].gameId))for(const bet of ['Player','Banker','Tie'])await sample(id,bet);
    else{
      let missing=sweep?[...(goals[id]??[])]:[];
      for(let turn=0;turn<180;turn++){
        const decisions=await sample(id,undefined,missing);
        missing=missing.filter(a=>!decisions.includes(a));
        if(!missing.length)break;
      }
      assert.deepEqual(missing,[],'Decisions missing at '+id);
    }
  }
  if(allFaces){
    const seen=()=>new Set(receipts.filter(r=>r.verifiedFeltDraw).flatMap(r=>r.faces).filter(f=>f!=='Back'));
    for(let retry=0;seen().size<53 && retry<50;retry++)await sample('open-pai-gow');
    assert.equal(seen().size,53,'Expected all 52 ranks/suits and the joker on rendered felt');
  }
  assert.deepEqual(errors,[]);
}catch(e){
  errors.push(String(e));console.error(e);
  const run=await readSave().catch(()=>undefined);
  failure=await page.evaluate(()=>({ticks:document.body.dataset.playTicks,station:JSON.parse(document.body.dataset.floorStats??'{}').station,
    title:document.querySelector('#station-title')?.textContent,notice:document.querySelector('#station-notice')?.textContent,
    receipt:document.querySelector('#station-receipt')?.textContent,clock:document.hidden?'hidden':'foreground'})).catch(()=>({}));
  const pending=run?.wagers?.[failure.station]?.round;
  if(pending)Object.assign(failure,{id:pending.id,step:pending.step,dueTick:pending.privateState?.dueTick,actions:pending.actions});
  await page.screenshot({path:dir+'/dealer-failure-'+tier+'.png'});process.exitCode=1;
}finally{
  await writeFile(dir+'/receipts-'+tier+'.json',JSON.stringify({receipts,errors,failure},null,2));
  await context.close();await browser.close();
}
