import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { assetUrl } from '../core/assets.ts';

export function surface(width:number,height:number) {
  const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
  return canvas.getContext('2d')!;
}
const sheets=new Map<string,Promise<HTMLImageElement>>();
export function artSheet(id:string) {
  const cached=sheets.get(id);
  if (cached) return cached;
  const image=new Image();
  const pending=new Promise<HTMLImageElement>((resolve,reject)=>{
    image.onload=()=>resolve(image);
    image.onerror=()=>{sheets.delete(id);reject(new Error('Missing artwork '+id));};
    image.src=assetUrl('art/machines/'+id+'.webp');
  });
  sheets.set(id,pending);
  if(sheets.size>4)sheets.delete(sheets.keys().next().value!);
  return pending;
}
export function painted(ctx:CanvasRenderingContext2D) {
  const map=new CanvasTexture(ctx.canvas); map.colorSpace=SRGBColorSpace;
  return new MeshBasicMaterial({map});
}
export function tile(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement,id:number,x:number,y:number,w:number,h:number) {
  ctx.drawImage(sheet,(id%4)*128,Math.floor(id/4)*128,128,128,x,y,w,h);
}
const pips:Record<string,number[][]>={
  A:[[0,0]], '2':[[0,-2],[0,2]], '3':[[0,-2],[0,0],[0,2]],
  '4':[[-1,-2],[1,-2],[-1,2],[1,2]],
  '5':[[-1,-2],[1,-2],[0,0],[-1,2],[1,2]],
  '6':[[-1,-2],[1,-2],[-1,0],[1,0],[-1,2],[1,2]],
  '7':[[-1,-2],[1,-2],[0,-1],[-1,0],[1,0],[-1,2],[1,2]],
  '8':[[-1,-2],[1,-2],[0,-1],[-1,0],[1,0],[0,1],[-1,2],[1,2]],
  '9':[[-1,-2],[1,-2],[-1,-.68],[1,-.68],[0,0],[-1,.68],[1,.68],[-1,2],[1,2]],
  '10':[[-1,-2],[1,-2],[0,-1.36],[-1,-.68],[1,-.68],[-1,.68],[1,.68],[0,1.36],[-1,2],[1,2]],
};
export function cardFace(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement|undefined,value:string,w:number,h:number,four=true) {
  const suit=value.slice(-1), rank=value.slice(0,-1), col='♠♥♣♦'.indexOf(suit);
  const joker=/joker/i.test(value);
  ctx.fillStyle='#fbf1db';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#a88a6a';ctx.lineWidth=2;ctx.strokeRect(1,1,w-2,h-2);
  if(col<0 && !joker) {
    if(sheet)tile(ctx,sheet,14,3,3,w-6,h-6);
    else {ctx.fillStyle='#7c2640';ctx.fillRect(4,4,w-8,h-8);}
    return;
  }
  const court='JQK'.indexOf(rank);
  const ink= joker ? '#87253b' : (four?['#22212a','#ad263d','#226342','#245795']:['#22212a','#ad263d','#22212a','#ad263d'])[col]!;
  if(sheet&&(joker||court>=0)) tile(ctx,sheet,joker?12:4*court+col,w*.14,h*.23,w*.72,h*.55);
  else if(pips[rank]){
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+(rank==='A'?w*.48:w*.19)+'px serif';
    for(const [x,y] of pips[rank])ctx.fillText(suit,w*(.50+.16*x!),h*(.5+.124*y!));
  }
  for(let end=0;end<2;end++){
    ctx.save();if(end){ctx.translate(w,h);ctx.rotate(Math.PI);}
    ctx.fillStyle=ink;ctx.textAlign='left';ctx.textBaseline='top';ctx.font='bold '+w*.24+'px serif';
    ctx.fillText(joker?'★':rank,w*.045,h*.02);
    ctx.font='bold '+w*.21+'px serif';ctx.fillText(joker?'J':suit,w*.057,h*.155);ctx.restore();
  }
}
export function diePaint(value:number) {
  const ctx=surface(64,64);ctx.fillStyle='#f7ecd4';ctx.fillRect(0,0,64,64);
  const tl=[15,15],br=[49,49],tr=[49,15],bl=[15,49];
  const pairs=value>1?[tl,br]:[];
  if(value>3)pairs.push(tr,bl);
  if(value===6)pairs.push([15,32],[49,32]);
  if(value%2)pairs.push([32,32]);
  ctx.fillStyle=value===1?'#96334a':'#252333';
  for(const [x,y] of pairs){ctx.beginPath();ctx.arc(x!,y!,6,0,Math.PI*2);ctx.fill();}
  return ctx;
}
