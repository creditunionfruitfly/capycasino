/* global document, requestAnimationFrame */
// Check the actual board, asset delivery, dwell time and frame pacing on
// each tier. Use a fresh browser profile and leave every test shift unpaid.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import catalog from '../../data/jobs.json' with {type:'json'};

const out=process.env.EVIDENCE_DIR??'/tmp/capy-shift-performance';
const base=new URL(process.env.LIVE_URL??'http://127.0.0.1:4188/capycasino/');
const software=process.env.SOFTWARE_GL==='1';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:software?undefined:chromium.executablePath(),
  args:software?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:
    process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[]});
const results=[];
async function rendererMB(){
  if(!['darwin','linux'].includes(process.platform))return;
  const cdp=await browser.newBrowserCDPSession();
  try{
    const renderers=(await cdp.send('SystemInfo.getProcessInfo')).processInfo
      .filter(p=>p.type==='renderer').map(p=>p.id);
    const sizes=execFileSync('ps',['-o','rss=','-p',renderers.join(',')],{encoding:'utf8'});
    return Math.max(...sizes.trim().split(/\s+/).map(Number))*1024/1e6;
  }finally{await cdp.detach();}
}

async function measure(tier){
  const phone=tier!=='desktop';
  const viewport=phone?{width:844,height:390}:{width:1280,height:720};
  const page=await browser.newPage({viewport,deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone});
  const errors=[],sheets=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{if(r.url().includes('-work.svg'))sheets.push(r.url());});
  const url=new URL(base);url.searchParams.set('stats','1');
  url.searchParams.set('tier',tier);url.searchParams.set('seed','Clementine');
  const tap=selector=>phone?page.locator(selector).tap():page.locator(selector).click();
  await page.goto(url.href);
  await page.getByLabel('Name your capybara').fill('Clementine');
  await page.getByRole('button',{name:'Enter the resort'}).click();
  await page.waitForFunction(()=>!!document.body.dataset.floorStats&&
    Number(document.body.dataset.playTicks)>0&&document.getElementById('player-balance').textContent.length>0);
  const startBalance=await page.locator('#player-balance').innerText();
  await tap('#floor-labor');
  const thumbnails=page.locator('#labor-gigs img');
  assert.equal(await thumbnails.count(),catalog.jobs.length);
  await thumbnails.evaluateAll(nodes=>Promise.all(nodes.map(img=>img.decode())));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const perf=()=>page.evaluate(()=>({
    heapMB:performance.memory?.usedJSHeapSize/1e6,
    transferMB:performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.transferSize,0)/1e6,
  }));
  const entry={tier,viewport,entry:await perf(),results:[],errors};
  results.push(entry);
  assert.equal(sheets.length,0);
  const shot=name=>page.screenshot({path:out+'/'+tier+'-'+name+'.jpg',scale:'css',quality:93});
  await shot('board');
  for(const [index,job] of catalog.jobs.entries()){
    await tap('#labor-gigs button:nth-child('+(index+1)+')');
    await tap('#labor-play');
    await page.locator('#work[data-view="intro"]').waitFor();
    if(tier==='low'&&index===0)await page.locator('#work-assist').check();
    await tap('#work-primary');
    await page.locator('#work[data-view="playing"]').waitFor();
    await page.waitForFunction(cue=>JSON.parse(document.body.dataset.audioStats??'{}').cue===cue,job.musicCue);
    const start=await page.evaluate(()=>document.body.dataset.floorStats);
    const sample=await page.evaluate(async()=>{
      const deltas=[];
      let prev=await new Promise(requestAnimationFrame);
      const ticks=()=>Number(document.body.dataset.playTicks);
      const t=ticks();
      while(deltas.length<100){
        const now=await new Promise(requestAnimationFrame);
        deltas.push(now-prev);prev=now;
      }
      const ordered=deltas.toSorted((a,b)=>a-b);
      return {mean:deltas.reduce((a,b)=>a+b)/deltas.length,p95:ordered[94],ticks:ticks()-t,
        cue:JSON.parse(document.body.dataset.audioStats).cue,
        targets:[...document.querySelectorAll('#work-pad button, #work-pause')].map(b=>{
          const {width,height}=b.getBoundingClientRect();return Math.min(width,height);
        })};
    });
    assert.equal(sheets.length,index+1);
    assert.ok(sheets.at(-1).includes('/'+job.id+'-work.svg?v='));
    assert.ok(sample.targets.every(n=>n>=44));
    assert.equal(sample.cue,job.musicCue);
    assert.equal(await page.evaluate(()=>document.body.dataset.floorStats),start);
    await shot(job.id);
    const data={id:job.id,...sample,...await perf(),rendererMB:await rendererMB()};
    entry.results.push(data);console.log(tier,job.id,JSON.stringify(data));
    await tap('#work-pause');
    await tap('#work-secondary');
    await page.locator('#work').waitFor({state:'hidden'});
    assert.equal(await page.locator('#work-sheet').evaluate(c=>c.width),0);
  }
  await tap('#close-labor');
  await page.waitForFunction(()=>!JSON.parse(document.body.dataset.audioStats).cue?.startsWith('job_'));
  assert.equal(await page.locator('#player-balance').innerText(),startBalance);
  await page.close();
  assert.deepEqual(errors,[]);
}
try {
  for(const tier of (process.env.TIERS??'desktop,phone,low').split(','))await measure(tier);
} finally {
  writeFileSync(out+'/metrics.json',JSON.stringify(results,null,2));
  await browser.close();
}
