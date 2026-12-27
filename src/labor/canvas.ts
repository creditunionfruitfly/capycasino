import type { JobId, Order } from './shift.ts';
import { openPaper } from './paper.ts';
import { serviceBackdrop, diner, street, hall, florist } from './counter.ts';
import { shopBackdrop, post, laundry, shop, nursery } from './shop.ts';

export async function workshop(id:JobId,canvas:HTMLCanvasElement,reduced:boolean,signal?:AbortSignal) {
  const {stage,scenery,reset,dispose}=await openPaper(id,canvas,reduced,signal);
  serviceBackdrop(scenery,id);
  shopBackdrop(scenery,id);
  return { dispose, draw(r:Order){
    reset();
    switch(r.id){
      case 'griddle-stack':return diner(stage,r);
      case 'bento-by-bike':return street(stage,r);
      case 'mop-sweep':return hall(stage,r);
      case 'stem-trim':return florist(stage,r);
      case 'parcel-post':return post(stage,r);
      case 'sock-hop':return laundry(stage,r);
      case 'shelf-shuffle':return shop(stage,r);
      case 'seedling-squad':return nursery(stage,r);
    }
  }};
}
