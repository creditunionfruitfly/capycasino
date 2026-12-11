import {chromium} from '@playwright/test';
const browser=await chromium.launch(process.env.HARDWARE_GL ? {channel:'chromium', headless:true, args:['--use-gl=angle','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']} : {headless:true});
try {
 for(const tier of ['low','phone']){
  const page=await browser.newPage({viewport:{width:844,height:390}});
  await page.goto('http://127.0.0.1:4294/capycasino/tools/art/cast/bench.html?tier='+tier);
  await page.locator('body[data-result]').waitFor();
  console.log(await page.locator('body').getAttribute('data-result'));
  await page.close();
 }
} finally {await browser.close();}
