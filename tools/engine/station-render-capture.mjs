/* global document */
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {PerspectiveCamera,Vector3} from 'three';
import machines from '../../data/machine-rules.json' with {type:'json'};
import programs from '../../data/floor-programs.json' with {type:'json'};
import {mkdir,writeFile} from 'node:fs/promises';
const [url,dir,tier='desktop',...args]=process.argv.slice(2);
const fixture=args.includes('--near-seat'),profiles=args.filter(id=>!id.startsWith('--'));
const view=tier==='desktop'?{width:960,height:540}:{width:800,height:400};
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const cdp=await browser.newBrowserCDPSession();
async function processMemory(){
 if(!['darwin','linux'].includes(process.platform))return {};
 const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
 const rss=r=>Number(execFileSync('ps',['-p',String(r.id),'-o','rss='],{encoding:'utf8'}).trim())*1024;
 try{
  const renderers=processInfo.filter(p=>p.type==='renderer').map(rss),gpu=processInfo.filter(p=>p.type==='GPU').map(rss);
  return {isolatedRendererRssBytes:Math.max(0,...renderers),rendererCount:renderers.length,gpuRssBytes:gpu.reduce((a,b)=>a+b,0)};
 }catch{return {};}
}
const context=await browser.newContext({viewport:view,hasTouch:tier!=='desktop',isMobile:tier!=='desktop',recordVideo:{dir,size:view}});
await context.addInitScript(()=>{
 const observatory=new EventTarget(),scenes=[];
 observatory.addEventListener('observe',event=>{if(event.detail.isScene)scenes.push(event.detail);});
 globalThis.__THREE_DEVTOOLS__=observatory;globalThis.__capyCaptureScenes=scenes;
});
const page=await context.newPage(),errors=[],metrics=[];page.setDefaultTimeout(45000);
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',msg=>{if(msg.type()==='error'&&/WebGL|shader|graphics context/i.test(msg.text()))errors.push(msg.text());});
try {
 let firstPlayableTransferredBytes=0;
 for(const [i,profile] of profiles.entries()){
  if(fixture){
   const route=/\/assets\/art\/resort\/layout\.json(?:\?|$)/;
   await page.unroute(route);
   await page.route(route,async request=>{
    const response=await request.fetch(),data=await response.json();
    const seat=data.stations.find(s=>{
      const bank=programs.banks[s.label],slot=Number(s.id.split('-').at(-1));
      return programs.stations[s.id]?.includes(profile)||bank&&bank[slot%bank.length]===profile;
    });
    data.spawn=seat?.seats[0].exit??(profile==='money-wheel'?[-4.75,18.2]:[9.7,11.65]);
    await request.fulfill({response,json:data});
   });
  }
  if(!i||fixture){
   await page.goto(url+'?flags=playable-floor&stats=1&tier='+tier);
   await page.waitForFunction(()=>document.body.dataset.ready==='true');
   if(await page.locator('#welcome').isVisible()){await page.getByLabel('Name your capybara').fill('Maris');await page.getByRole('button',{name:'Enter the resort'}).click();}
   if(!i)firstPlayableTransferredBytes=await page.evaluate(()=>performance.getEntriesByType('resource').reduce((a,e)=>a+e.transferSize,0));
  }
  console.log('Approaching',profile);
  for(let attempt=0;attempt<3;attempt++){
   await page.locator('#floor-directory-button').click();
   await page.locator('#floor-directory select').selectOption(profile);
   await page.locator('#directory-go').click();
   await page.waitForFunction(()=>{
    const d=document.body.dataset.floorStats;return d&&JSON.parse(d).seatPhase!=='roaming';
   },undefined,{timeout:10000});
   await page.waitForFunction(()=>{
    const game=document.querySelector('#station-game'),d=document.body.dataset.floorStats;
    return game&&!game.hidden||d&&JSON.parse(d).seatPhase==='roaming';
   },undefined,{timeout:180000});
   if(await page.locator('#station-game').isVisible())break;
   if(attempt===2)throw Error('Could not reach '+profile);
  }
  console.log('At seat',profile,await page.locator('#station-title').innerText());
  if(profile==='keno'){
   await page.getByRole('button',{name:'Mark numbers'}).click();
   await page.getByRole('button',{name:'7',exact:true}).click();
   await page.getByRole('button',{name:'Done',exact:true}).click();
  }
  if(['swim-race','water-polo','grass-bowl','swim-kiosk','polo-kiosk','grass-kiosk'].includes(profile)){
   await page.getByRole('button',{name:'Choose entrant'}).click();await page.locator('dialog[open] button:not([disabled])').first().click();
  }
  const lever=args.includes('--lever')&&machines.titles[profile]?.strips.length===3;
  if(lever){
   const stats=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats));
   const layout=await (await page.request.get(url+'assets/art/resort/layout.json')).json();
   const station=layout.stations.find(s=>s.id===stats.station),seat=station.seats[stats.seatIndex];
   const camera=new PerspectiveCamera(58,view.width/view.height,.045,145);
   camera.position.fromArray(stats.camera);camera.quaternion.fromArray(stats.cameraQuaternion);camera.updateMatrixWorld();
   const handle=new Vector3(.544,1.587,.206).applyAxisAngle(new Vector3(0,1,0),seat.yaw+Math.PI);
   handle.x+=station.target[0];handle.z+=station.target[2];handle.project(camera);
   await page.mouse.click((handle.x+1)*view.width/2,(1-handle.y)*view.height/2);
  }else await page.locator('#station-actions button').first().click();
  await page.waitForFunction(()=>document.querySelector('#station-receipt')?.textContent?.includes('Stake'));
  const firstTick=await page.evaluate(()=>Number(document.body.dataset.playTicks));
  const reelCount=await page.locator('#station-result span').evaluateAll(items=>items.filter(e=>/^Reel \d/.test(e.textContent)).length);
  const until=firstTick+Math.max(161,Math.ceil(reelCount/3)*54+40);
  await page.waitForFunction(t=>Number(document.body.dataset.playTicks)>t,until,{timeout:180000});
  const result=await page.locator('#station-result').innerText(),receipt=await page.locator('#station-receipt').innerText();
  if(!receipt||!await page.locator('#station-game').isVisible())throw Error('Seat unloaded during capture of '+profile);
  const stats=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats));
  const renderedPieces=await page.evaluate(()=>{
   const active=JSON.parse(document.body.dataset.floorStats).station,result=[];
   for(const scene of globalThis.__capyCaptureScenes){
    const stage=scene.getObjectByName('Committed pieces · '+active);if(!stage)continue;
    stage.traverse(node=>{if(node.userData.readback)result.push(...node.userData.readback());});
    break;
   }
   return result;
  });
  const lines=await page.locator('#station-result span').allTextContents(),reels=machines.titles[profile]?.strips.length??0;
  if(reels){
   const actual=renderedPieces.filter(p=>p.kind==='reel').map(p=>p.values[1]);
   const expected=lines.filter(l=>/^Reel \d/.test(l)).slice(-reels).map(l=>l.replace(/^Reel \d+ /,''));
   if(actual.join('|')!==expected.join('|'))throw Error('Reel texture and receipt differ: '+JSON.stringify({actual,expected}));
  }
  for(const stack of renderedPieces.filter(v=>v.kind==='chips')){
   const money=s=>Math.round(Number(s.replaceAll(',',''))*100);
   const line=lines.find(v=>v.startsWith(stack.label+' '));
   let expected;
   if(stack.label==='Payout')expected=money(receipt.match(/Gross CB\$ ([\d.,]+)/)?.[1]??'');
   else if(stack.label==='Wager')expected=money(receipt.match(/Stake CB\$ ([\d.,]+)/)?.[1]??'');
   else if(line){
    const raw=line.slice(stack.label.length+1);
    expected=raw.startsWith('CB$ ')?money(raw.slice(4)):Number(raw.replace(/ chips$/,''));
   }
   if(expected!==undefined&&Number(stack.value)!==expected)throw Error('Chip instances and receipt differ: '+JSON.stringify({stack,expected}));
  }
  for(const kind of ['die','wheel','pocket','card']){
   const observed=renderedPieces.filter(p=>p.kind===kind).map(p=>p.value);
   const expected=lines.flatMap(line=>{
    const pattern={die:/^Die \d+ (\d)$/,wheel:/^Wheel stop (.+)$/,pocket:/^Pocket .+ (\d+)$/,card:/ (10[♠♥♣♦]|[A2-9JQK][♠♥♣♦]|Joker|Back)$/}[kind];
    const match=line.match(pattern);return match?[match[1]]:[];
   });
   if(!expected.length)continue;
   if(observed.sort().join('|')!==expected.sort().join('|')){
    const diagnostic=await page.evaluate(()=>{
     const stats=JSON.parse(document.body.dataset.floorStats),onStage=[];
     for(const scene of globalThis.__capyCaptureScenes)scene.traverse(node=>{
      if(node.name!=='Committed pieces · '+stats.station)return;
      onStage.push(node.children.map(p=>({type:p.type,visible:p.visible,shape:p.geometry?.type,position:p.position.toArray(),rotation:p.rotation.toArray().slice(0,3),sample:p.userData.readback?.()})));
     });
     return {station:stats.station,seat:stats.seatIndex,statsPieces:stats.pieces,onStage};
    });
    throw Error('Rendered '+kind+' and receipt differ: '+JSON.stringify({observed,expected,diagnostic}));
   }
  }
  console.log(profile,'calls',stats.calls,'triangles',stats.triangles,receipt);
  await page.screenshot({path:dir+'/'+profile+'-'+tier+'.png'});
  metrics.push({profile,tier,input:lever?'lever':'button',nearbySpawnFixture:fixture,...await processMemory(),renderedPieces,calls:stats.calls,triangles:stats.triangles,result,receipt,
    jsHeapBytes:await page.evaluate(()=>performance.memory?.usedJSHeapSize),
    firstPlayableTransferredBytes,transferredThroughSeatBytes:await page.evaluate(()=>performance.getEntriesByType('resource').reduce((a,e)=>a+e.transferSize,0))});
  await page.locator('#leave-seat').click();
 }
} catch(e){errors.push(String(e));await page.screenshot({path:dir+'/failure-'+tier+'.png'});process.exitCode=1;}
finally{if(errors.length)process.exitCode=1;await writeFile(dir+'/results-'+tier+'.json',JSON.stringify({metrics,errors},null,2));await context.close();await browser.close();}
