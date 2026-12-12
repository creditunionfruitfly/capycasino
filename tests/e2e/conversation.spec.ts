import {expect,test} from '@playwright/test';
import {desktopCaptureViewport,enterResort,seedSave} from './guest.ts';
import cast from '../../data/cast.json' with {type:'json'};
import lines from '../../data/conversations.json' with {type:'json'};

const approaches={
  'mr-marlowe':[-13.95,-6.4], 'the-big-cheese':[-2.36,-14.57], mudslide:[1.25,-19.1],
  pinstripe:[-1.9,-16.93], knuckles:[-1.9,-10.9], lefty:[-9.2,7.15],
  accountant:[-8.83,-6.77],'mrs-tusk':[0.6,11.2],
};
test('approach the speaking cast, change topic, skip and leave the conversation',async({page,isMobile},info)=>{
  test.setTimeout(210000);
  if(!isMobile)await page.setViewportSize(desktopCaptureViewport);
  await seedSave(page,{schemaVersion:3,name:'Hazel',seed:'guest',balance:200,ticks:0,heat:0,coolingTicks:0,
    consecutiveLosses:0,consecutiveLaborGigs:0,lastLaborCompletionTick:0});
  let spawn:number[]=[];
  await page.route(/\/assets\/art\/resort\/layout\.json(?:\?|$)/,async route=>{
    const response=await route.fetch();await route.fulfill({response,json:{...await response.json(),spawn}});
  });
  const errors:string[]=[];page.on('pageerror',err=>errors.push(err.message));
  const speakers=isMobile?['accountant'] as const:Object.keys(approaches) as (keyof typeof approaches)[];
  for(const id of speakers){
    spawn=approaches[id];
    await page.goto('?tier='+(isMobile?'phone':'low'));await enterResort(page);
    const name=cast.cast.find(c=>c.id===id)!.displayName;
    const prompt=page.getByRole('button',{name:'Talk to '+name});
    await expect(prompt).toBeVisible();
    if(isMobile)await prompt.tap();else await page.keyboard.press('t');
    const dialog=page.getByRole('dialog',{name});
    await expect(dialog).toBeVisible();
    const before=await page.locator('body').getAttribute('data-play-ticks');
    await expect(page.locator('#dialogue-transcript')).toContainText(lines[id].greeting);
    const topic=dialog.getByRole('button',{name:lines[id].topic,exact:true});
    if(isMobile)await topic.tap();else await topic.click();
    await page.locator('#dialogue-next').click();
    await expect(page.locator('#dialogue-line')).toHaveText(lines[id].reply.replace('{balance}','CB$ 200'));
    await page.screenshot({path:info.outputPath(id+'-conversation.png')});
    await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
    await expect(page.locator('#dialogue-transcript')).toContainText(lines[id].aside);
    expect(await page.locator('body').getAttribute('data-play-ticks')).toBe(before);
    if(isMobile)await dialog.getByRole('button',{name:'Goodbye'}).tap();else await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();await expect(prompt).toBeFocused();
  }
  expect(errors).toEqual([]);
});
