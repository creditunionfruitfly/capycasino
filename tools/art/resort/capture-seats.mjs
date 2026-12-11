import { chromium } from '@playwright/test';
import { mkdirSync,writeFileSync } from 'node:fs';

const hardware=process.env.HARDWARE_GL==='1';
const browser=await chromium.launch(hardware
  ? {executablePath:chromium.executablePath(),args:['--use-gl=angle','--use-angle=metal']}
  : {args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const directory='art/review/resort';
mkdirSync(directory,{recursive:true});
try {
  for(const tier of ['desktop','phone','low']){
    const errors=[];
    const page=await browser.newPage({viewport:tier==='desktop'?{width:1000,height:700}:{width:844,height:390},deviceScaleFactor:1});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
    await page.goto('http://127.0.0.1:4197/capycasino/tools/art/resort/lookdev.html?tier='+tier);
    await page.locator('body[data-ready=true]').waitFor();
    for(const [key,id] of [['chair','table--4.5_9.4'],['stool','bank--21.75_-19.3-0']]){
      const pose=await page.evaluate(id=>globalThis.seatedFixture(id),id);
      if(pose.joints!==51 || pose.knee[2]<.28 || pose.eye[1]<1.58) throw Error(JSON.stringify(pose));
      console.log(tier,key,pose);
      if(hardware){
        console.log(tier,key,await page.evaluate(()=>globalThis.benchmark()),await page.evaluate(()=>globalThis.testInfo.driver));
      }else if(tier!=='phone'){
        const file=directory+'/seated-'+key+'-'+tier+'.png';
        await page.screenshot({path:file});
        writeFileSync(file+'.prov.yaml',"source: Original posed player on resort furniture\ntool: tools/art/resort/capture-seats.mjs with Chromium SwiftShader\ndate: '2026-12-10'\nlicense: original\nauthor_role: artist\n");
      }
    }
    if(errors.length) throw Error(errors.join('\n'));
    await page.close();
  }
} finally { await browser.close(); }
