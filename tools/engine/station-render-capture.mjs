/* global document */
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const [url,dir,tier='desktop',...profiles]=process.argv.slice(2);
const view=tier==='desktop'?{width:960,height:540}:{width:800,height:400};
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const context=await browser.newContext({viewport:view,hasTouch:tier!=='desktop',isMobile:tier!=='desktop',recordVideo:{dir,size:view}});
const page=await context.newPage(),errors=[],metrics=[];page.setDefaultTimeout(45000);
page.on('pageerror',e=>errors.push(String(e)));
try {
 await page.goto(url+'?flags=playable-floor&stats=1&tier='+tier);
 await page.waitForFunction(()=>document.body.dataset.ready==='true');
 if(await page.locator('#welcome').isVisible()){await page.getByLabel('Name your capybara').fill('Maris');await page.getByRole('button',{name:'Enter the resort'}).click();}
 for(const profile of profiles){
  console.log('Approaching',profile);
  await page.locator('#floor-directory-button').click();
  await page.locator('#floor-directory select').selectOption(profile);
  await page.locator('#directory-go').click();
  await page.locator('#station-game').waitFor({state:'visible',timeout:180000});
  console.log('At seat',profile,await page.locator('#station-title').innerText());
  await page.locator('#station-actions button').first().click();
  await page.waitForFunction(()=>document.querySelector('#station-receipt')?.textContent?.includes('Stake'));
  const firstTick=await page.evaluate(()=>Number(document.body.dataset.playTicks));
  await page.waitForFunction(t=>Number(document.body.dataset.playTicks)>t+92,firstTick,{timeout:60000});
  const result=await page.locator('#station-result').innerText(),receipt=await page.locator('#station-receipt').innerText();
  const stats=await page.evaluate(()=>JSON.parse(document.body.dataset.floorStats));
  console.log(profile,'calls',stats.calls,'triangles',stats.triangles,receipt);
  await page.screenshot({path:dir+'/'+profile+'-'+tier+'.png'});
  metrics.push({profile,tier,calls:stats.calls,triangles:stats.triangles,result,receipt,
    memory:await page.evaluate(()=>performance.memory?.usedJSHeapSize),
    firstDownload:await page.evaluate(()=>performance.getEntriesByType('resource').reduce((a,e)=>a+e.transferSize,0))});
  await page.locator('#leave-seat').click();
 }
} catch(e){errors.push(String(e));await page.screenshot({path:dir+'/failure-'+tier+'.png'});process.exitCode=1;}
finally{await writeFile(dir+'/results-'+tier+'.json',JSON.stringify({metrics,errors},null,2));await context.close();await browser.close();}
