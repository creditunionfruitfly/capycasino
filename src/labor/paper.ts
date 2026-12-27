import { assetUrl } from '../core/assets.ts';
import type { JobId, Order } from './shift.ts';
import type { Pair } from './round.ts';

export const ink='#362035',cream='#fff3d5',gold='#ffca54',red='#b8353c',teal='#116062',blue='#254977';
export const width=960, height=384;
export const showing=(r:Pair)=>r.age<0?0:r.item;
export const since=(r:Order)=>r.tick-Math.max(...r.markedAt);
export const frames=(ticks:number)=>Math.floor(ticks*12/30);

function surface(w:number,h:number) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
}

// Keep just the chosen sheet. Rasterize once so filters and vector paths
// never run on the hot path, and release canvases when returning to the board.
export async function openPaper(id:JobId,canvas:HTMLCanvasElement,reduced:boolean,signal?:AbortSignal){
  const image=new Image();
  image.src=assetUrl('art/labor/'+id+'-work.svg');
  const stop=()=>image.removeAttribute('src');
  signal?.addEventListener('abort',stop,{once:true});
  try {
    await image.decode();
    signal?.throwIfAborted();
  } finally {signal?.removeEventListener('abort',stop);}
  const atlas=surface(1024,1024), backdrop=surface(width,height);
  atlas.getContext('2d')!.drawImage(image,0,0,1024,1024);
  canvas.width=width;canvas.height=height;
  const props=(c:HTMLCanvasElement)=>paper(c.getContext('2d',{alpha:false})!,atlas,reduced);
  const stage=props(canvas);
  return {
    stage,scenery:props(backdrop),
    reset(){stage.ctx.drawImage(backdrop,0,0);},
    dispose(){atlas.width=backdrop.width=canvas.width=0;}
  };
}

function paper(ctx:CanvasRenderingContext2D,atlas:HTMLCanvasElement,reduced:boolean){
  ctx.lineJoin='round';ctx.lineCap='round';ctx.textAlign='center';ctx.textBaseline='middle';
  function color(fill:string,stroke=0,outline=ink){
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=outline;ctx.lineWidth=stroke;ctx.stroke();}
  }
  function box(x:number,y:number,w:number,h:number,c:string,r=0,stroke=0,outline=ink){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);color(c,stroke,outline);
  }
  function oval(x:number,y:number,w:number,h:number,c:string,stroke=0,outline=ink){
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);color(c,stroke,outline);
  }
  function line(x:number,y:number,u:number,v:number,c=ink,s=4,dash=0){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
    if(dash)ctx.setLineDash([dash,dash]);
    color('',s,c);
    if(dash)ctx.setLineDash([]);
  }
  function text(t:string|number,x:number,y:number,size=28,c=ink,limit=width){
    ctx.fillStyle=c;ctx.font='900 '+size+'px system-ui,sans-serif';
    ctx.fillText(String(t),x,y,limit);
  }
  function tag(t:string|number,x:number,y:number,w:number,c=cream,fg=ink,size=27){
    box(x-w/2,y-21,w,42,c,10,4);text(t,x,y,size,fg,w-12);
  }
  function sprite(i:number,x:number,y:number,size:number,angle=0){
    if(angle){ctx.save();ctx.translate(x,y);ctx.rotate(angle);x=y=0;}
    ctx.drawImage(atlas,i%8*128,768+Math.floor(i/8)*128,128,128,x-size/2,y-size/2,size,size);
    if(angle)ctx.restore();
  }
  function pose(i:number,x:number,y:number,size:number){
    ctx.drawImage(atlas,i%4*256,Math.floor(i/4)*256,256,256,x-size/2,y-size/2,size,size);
  }
  function worker(r:Order,x:number,y:number,size:number,busy=false){
    const f=frames(r.tick),t=since(r);
    const last=r.markedAt[1]!>=r.markedAt[0]!?1:0;
    const success=!r.done&&t>=24?undefined:r.marks[last];
    const idle=f%36===35?3:f%12<6?0:1;
    const work=busy||r.tick<14||success!==undefined&&t<6;
    const frame=work?4+f%4:success!==undefined&&t<38?success?8+f%3:11:idle;
    const dx=Math.min(0,r.tick-12)*4;
    pose(reduced?success===undefined?0:success?8:11:frame,x+(reduced?0:dx),y,size);
  }
  function badge(hit:boolean|undefined,x:number,y:number,size=72){
    if(hit!==undefined)sprite(hit?12:13,x,y,size);
  }
  function tiles(c:string,grout:string,step=48){
    box(0,0,width,height,grout);
    for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
      box(x+1,y+1,step-2,step-2,c,4);
      line(x+6,y+5,x+step-8,y+5,'#ffffff38',3);
    }
  }
  function board(x:number,y:number,w:number,h:number,c:string,r=12) {
    box(x+3,y+6,w,h,'#42203080',r);box(x,y,w,h,c,r,5);
    line(x+12,y+7,x+w-12,y+7,'#ffffff77',3);
  }
  return {ctx,box,line,oval,text,tag,sprite,pose,worker,badge,tiles,board,reduced};
}
export type Paint=ReturnType<typeof paper>;
