import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const browser = await chromium.launch({headless:true});
try {
  mkdirSync('art/review/cast', {recursive:true});
  for (const [tier,width,height] of [['desktop',1480,960],['low',960,540]]) {
    for (const pageName of ['wardrobe','poses','handoff']) {
      const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
      await page.goto('http://127.0.0.1:4294/capycasino/tools/art/cast/lookdev.html?tier='+tier+'&page='+pageName);
      await page.locator('body[data-ready=true]').waitFor();
      if(errors.length) throw new Error(errors.join('\n'));
      const path='art/review/cast/'+tier+'-'+pageName+'.png';
      await page.screenshot({path});
      writeFileSync(path+'.prov.yaml', "source: public/assets/art/cast\ntool: tools/art/cast/review.mjs and Chromium\ndate: '2026-12-11'\nlicense: original\nauthor_role: artist\n");
      console.log(tier,pageName,await page.locator('body').evaluate(b=>({...b.dataset})));
      await page.close();
    }
  }
} finally {
  await browser.close();
}
