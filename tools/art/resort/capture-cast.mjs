import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const url=process.argv[2]??'http://localhost:4233/capycasino/';
const out=process.argv[3]??'art/review/resort';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:chromium.executablePath(),args:['--use-gl=angle','--use-angle=metal']});
try {
  for(const tier of ['desktop','low']){
    const page=await browser.newPage({viewport:tier==='desktop'?{width:1000,height:600}:{width:844,height:390}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await page.goto(url+'tools/art/resort/lookdev.html?tier='+tier);
    await page.locator('body[data-ready=true]').waitFor();
    for(const view of (process.argv[4]??'salon,alcove,spa,citrus,keno,book').split(',')){
      const stats=await page.evaluate(async view=>{
        const fixture=await globalThis.castFixture(view);
        const timing=await globalThis.benchmark();
        return {...fixture,...timing};
      },view);
      console.log(tier,view,JSON.stringify(stats));
      const file=out+'/cast-'+view+'-'+tier+'.jpg';
      await page.screenshot({path:file,quality:89});
      writeFileSync(file+'.prov.yaml',[
        'source: Original resort environment rendered in the browser',
        'tool: tools/art/resort/capture-cast.mjs', "date: '2026-12-11'",'license: original','author_role: artist','',
      ].join('\n'));
    }
    if(errors.length)throw Error(errors.join('\n'));
    await page.close();
  }
}finally{await browser.close();}
