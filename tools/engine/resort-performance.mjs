/* global document, KeyboardEvent, requestAnimationFrame, window */
// Run against vite preview or set LIVE_URL. Capture hardware by default. SOFTWARE_GL=1 uses SwiftShader. ULTRA=1 opts into desktop path tracing.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync,writeFileSync } from 'node:fs';
const base = new URL(process.env.LIVE_URL ?? 'http://127.0.0.1:4188/capycasino/');
const output = process.env.EVIDENCE_DIR ?? '/tmp/capy-resort-evidence';
const software = process.env.SOFTWARE_GL === '1';
mkdirSync(output,{recursive:true});
const browser = await chromium.launch({executablePath:software?undefined:chromium.executablePath(),args:software?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[]});
const layout = await fetch(new URL('assets/art/resort/layout.json',base)).then(r=>r.json());


/** Breadth-first path for a 0.8 m-wide walking corridor. Collapse collinear grid steps into real keyboard holds. */
function route(origin,zoneName) {
  const target = layout.zones.find(z=>z.name===zoneName);
  const start = origin.join(','), queue=[origin], parents = new Map([[start,'']]);
  let best=start, distance=Infinity;
  for (let i=0;i<queue.length;i++) {
    const [x,z]=queue[i], d=Math.hypot(x-target.x,z-target.z);
    if(d<distance){best=queue[i].join(',');distance=d;}
    if (d<0.4) break;
    for(const [dx,dz] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){
      const a=x+dx,b=z+dz,key=[a,b].join(',');
      const [l,n,r,s]=layout.bounds;
      if(parents.has(key)||a<l+.45||a>r-.45||b<n+.45||b>s-.45) continue;
      if(layout.colliders.some(([l,n,r,s])=>a>l-.45&&a<r+.45&&b>n-.45&&b<s+.45)) continue;
      parents.set(key,[x,z].join(','));queue.push([a,b]);
    }
  }
  if(distance>2) throw Error('No route into the slot hall');
  const path=[];for(let k=best;k;k=parents.get(k))path.unshift(k.split(',').map(Number));
  return path.filter(([x,z],i)=>i===0||i===path.length-1 ||
    (path[i-1][0]!==path[i+1][0] && path[i-1][1]!==path[i+1][1]) || (x===target.x && z===target.z));
}
const pit = route(layout.spawn,'Main Pit');
const slots = route(pit.at(-1),'Video Slots');
const waypoints = {pit,slots};
const results=[];
try {
  for(const tier of (process.env.TIERS ?? 'desktop,phone,low').split(',')){
    const page=await browser.newPage({viewport:tier==='desktop'?{width:1280,height:720}:{width:844,height:390},
      deviceScaleFactor:tier==='desktop'?1:2,hasTouch:tier!=='desktop',isMobile:tier!=='desktop'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const url=new URL(base);url.searchParams.set('tier',tier);url.searchParams.set('stats','1');
    if (!process.env.DEFAULT_ENTRY && !url.searchParams.has('flags')) url.searchParams.set('flags','floor');
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(/\/bundle\/[^/?]+\.js(?:\?|$)/, async route => { await gate; await route.continue(); });
    try {
      await page.goto(url.href,{waitUntil:'commit'});
      await page.getByRole('heading',{name:'Capy Casino'}).waitFor();
      await page.screenshot({path:output+'/'+tier+'-opening.png'});
    } finally { release(); }
    await page.getByLabel('Name your capybara').fill('Clementine');
    await page.screenshot({path:output+'/'+tier+'-welcome.png'});
    await page.getByRole('button',{name:'Enter the resort'}).click();
    await page.locator('#floor-menu').waitFor();
    await page.waitForFunction(() => Boolean(document.body.dataset.floorStats));
    const ultra=process.env.ULTRA==='1' && tier==='desktop';
    if(ultra){
      await page.locator('#floor-menu').click();
      await page.locator('#ultra-lighting').check();
      await page.waitForFunction(()=>JSON.parse(document.body.dataset.floorStats).ultra?.samples>=12);
      await page.screenshot({path:output+'/ultra-menu.png'});
      await page.locator('#close-guide').click();
    }
    for(const station of ['entrance','pit','slots']){
      if(station!=='entrance') {
        await page.evaluate(async path=>{
          const keys=new Set();
          function press(next) {
            for(const k of keys) if(!next.includes(k)){window.dispatchEvent(new KeyboardEvent('keyup',{code:k}));keys.delete(k);}
            for(const k of next) if(!keys.has(k)){window.dispatchEvent(new KeyboardEvent('keydown',{code:k}));keys.add(k);}
          }
          try {
            for(const [x,z] of path){
              const start=performance.now();
              while(true){
                const state=JSON.parse(document.body.dataset.floorStats),dx=x-state.x,dz=z-state.z;
                if(Math.abs(dx)<.11&&Math.abs(dz)<.11)break;
                if(performance.now()-start>25000) throw Error('Could not walk to '+[x,z]+', reached '+[state.x,state.z]);
                const next=[];
                if(Math.abs(dx)>=.11)next.push(dx>0?'KeyD':'KeyA');
                if(Math.abs(dz)>=.11)next.push(dz>0?'KeyS':'KeyW');
                if(Math.hypot(dx,dz)>.8)next.push('ShiftLeft');
                press(next);await new Promise(requestAnimationFrame);
              }
            }
          } finally { press([]); }
        },waypoints[station]);
      }
      await page.screenshot({path:output+'/'+tier+'-'+station+'.png'});
      const sample=await page.evaluate(async()=>{
        const frames=[],calls=[],triangles=[],characterDraws=[],characterTriangles=[],staffMs=[];
        const state=()=>JSON.parse(document.body.dataset.floorStats);
        const yaw=state().yaw;
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowLeft'}));
        let last;
        while(state().yaw-yaw<Math.PI*2){
          const t=await new Promise(requestAnimationFrame);
          if(last!==undefined)frames.push(t-last);
          last=t;const frame=state();calls.push(frame.calls);triangles.push(frame.triangles);
          characterDraws.push(frame.characterDraws);characterTriangles.push(frame.characterTriangles);
          if(document.body.dataset.castStats)staffMs.push(JSON.parse(document.body.dataset.castStats).workMs??0);
        }
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowLeft'}));
        const correction=(state().yaw-yaw)%(Math.PI*2);
        // Re-align the view for the next axis-aligned keyboard route using the ordinary drag interaction.
        const canvas=document.querySelector('canvas'), rect=canvas.getBoundingClientRect();
        return {...state(), correction, rect:rect.toJSON(), frameCount:frames.length,
          mean:frames.reduce((a,b)=>a+b,0)/frames.length,p95:frames.sort((a,b)=>a-b)[Math.floor(frames.length*.95)],
          maxDraws:Math.max(...calls),maxTriangles:Math.max(...triangles),
          maxCharacterDraws:Math.max(...characterDraws),maxCharacterTriangles:Math.max(...characterTriangles),
          p95StaffMs:staffMs.sort((a,b)=>a-b)[Math.floor(staffMs.length*.95)],
          jsHeapMB:performance.memory?.usedJSHeapSize/1e6,
          transferMB:performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.transferSize,0)/1e6};
      });
      const x=sample.rect.width*.55,y=sample.rect.height*.5;
      await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+sample.correction/.005,y);await page.mouse.up();
      delete sample.correction;delete sample.rect;
      if(process.platform==='darwin'||process.platform==='linux'){
        const cdp=await browser.newBrowserCDPSession();
        const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
        const renderers=processInfo.filter(p=>p.type==='renderer').map(p=>p.id);
        if(renderers.length) {
          const sizes=execFileSync('ps',['-o','rss=','-p',renderers.join(',')],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
          sample.largestRendererRssMB=Math.max(...sizes)*1024/1e6;
        }
        await cdp.detach();
      }
      if(ultra && !sample.ultra)errors.push('Unexpected fallback to standard rendering');
      results.push({...sample,tier,station,errors});console.log(JSON.stringify(results.at(-1)));
    }
    await page.close();
  }
} finally {
  await browser.close();writeFileSync(output+'/metrics.json',JSON.stringify({waypoints,results},null,2));
}
if(results.some(r=>r.errors.length))process.exitCode=1;
