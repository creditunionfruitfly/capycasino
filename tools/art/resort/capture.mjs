import { chromium } from '@playwright/test';
import { mkdirSync,writeFileSync } from 'node:fs';
const hardware = process.env.HARDWARE_GL === '1';
const browser=await chromium.launch(hardware
  ? {executablePath:chromium.executablePath(),args:['--use-gl=angle','--use-angle=metal']}
  : {args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
mkdirSync('art/review/resort',{recursive:true});
for (const tier of ['desktop','phone','low']) {
  const errors=[];
  const page=await browser.newPage({viewport:tier==='desktop'?{width:1100,height:780}:{width:844,height:390},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error') errors.push(e.text())});
  await page.goto('http://127.0.0.1:4197/capycasino/tools/art/resort/lookdev.html?tier='+tier);
  try {await page.locator('body[data-ready="true"]').waitFor({timeout:12000});}catch(e){throw new Error(errors.join('\n')||e.message,{cause:e})}
  const info=await page.evaluate(()=>globalThis.testInfo);
  if (info.joints!==51 || info.delta<.1) throw new Error(JSON.stringify(info));
  console.log(tier, info);
  for(const view of ['player','surfaces']){
    if(view==='surfaces') await page.evaluate(()=>globalThis.sampler());
    console.log(view, await page.evaluate(()=>globalThis.benchmark()));
    if(hardware || tier==='phone')continue;
    const out='art/review/resort/'+view+'-'+tier+'.png';
    await page.screenshot({path:out});
    writeFileSync(out+'.prov.yaml',`source: Original resort lookdev render\ntool: tools/art/resort/lookdev.html with Chromium SwiftShader\ndate: '2026-12-10'\nlicense: original\nauthor_role: artist\n`);
  }
  if (process.argv[2]) {
    await page.route('**/review-floor.glb',route=>route.fulfill({path:process.argv[2],contentType:'model/gltf-binary'}));
    const floor=await page.evaluate(()=>globalThis.testFloor(new URL('review-floor.glb',globalThis.location.href).href));
    if (floor.invalid.length || !floor.finishes.includes('screen') || !floor.finishes.includes('neon')) throw new Error(JSON.stringify(floor));
    console.log('floor',floor,await page.evaluate(()=>globalThis.benchmark()));
  }
  console.log('Errors',errors);
  if(errors.length) throw new Error(errors.join('\n'));
  await page.close();
}
await browser.close();
