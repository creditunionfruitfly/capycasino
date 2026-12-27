// Reproduce the Week B playability sweep without the DOM or a fast-forward mode in the game.
import assert from 'node:assert/strict';
import catalog from '../../data/jobs.json' with {type:'json'};
import { buttons,touch } from '../../src/labor/guide.ts';
import { roundTicks } from '../../src/labor/round.ts';
import { duration,maxMarks,rounds,shift } from '../../src/labor/shift.ts';

const seeds=512;

function solve(game,seed){
  const order=game.order;
  const wait=tick=>{
    assert.ok(tick<=roundTicks && tick>=order.tick);
    for(let remaining=tick-order.tick;remaining>0;remaining--)game.step();
  };
  const press=index=>order.input(buttons(order)[index].input);
  const tap=(x,y)=>{const action=touch(order,x,y);assert.ok(action);order.input(action);};
  const reaction=11+seed%8;
  switch(order.id){
    case 'griddle-stack':
      wait(reaction);press(order.lanes[0]);wait(125+reaction);press(order.lanes[1]);break;
    case 'bento-by-bike':
      wait(reaction);tap(800,order.cart===0?340:190);
      wait(order.arrival(order.target)+seed%13-6);press(3);break;
    case 'mop-sweep':{
      wait(reaction);
      if(seed%2){
        for(let i=0;i<43;i++)game.step({x:1,y:0});
        const turn=order.sections[1][1].y-order.y;
        for(let i=0;i<Math.round(Math.abs(turn)/7);i++)game.step({x:0,y:Math.sign(turn)});
        for(let i=0;i<28;i++)game.step({x:1,y:0});
      }else{
        tap(order.x,order.y);
        for(const {x,y} of order.sections.flat()){
          wait(order.tick+6);order.input({gesture:'drag',x,y});
        }
      }
      break;
    }
    case 'stem-trim':
      for(let i=0;i<2;i++){
        const start=i?Math.max(105,order.markedAt[0]+21):0;
        wait(start+order.centers[i]+seed%15-7);press(0);
      }
      break;
    case 'parcel-post':case 'sock-hop':case 'shelf-shuffle':
      for(let i=0;i<2;i++){
        wait(i?111+seed%20:reaction);
        const matches=order.id==='parcel-post'?order.chutes.map(v=>v===order.labels[i]):
          order.id==='sock-hop'?order.baskets[i].map(v=>v===order.samples[i]):
          order.row.spines.slice(0,-1).map((v,k)=>v<order.row.book&&order.row.spines[k+1]>order.row.book);
        assert.equal(matches.filter(Boolean).length,1);
        press(matches.indexOf(true));
      }
      break;
    case 'seedling-squad':
      for(let i=0;i<2;i++){
        wait(i?111+seed%20:reaction);press(0);
        while(order.pouring&&order.level<order.bands[i]-2&&order.tick<roundTicks)game.step();
        if(order.controls.toggle)press(0);else order.input('release');
      }
      break;
    default:throw Error('Missing playthrough for '+order.id);
  }
  wait(roundTicks);
  assert.equal(order.score,2,order.id+' seed '+seed+' round ending at '+game.elapsed);
}

for(const {id} of catalog.jobs){
  for(let seed=0;seed<seeds;seed++)for(const assist of [true,false]){
    const game=shift(id,'navy-'+seed,seed*9973,{assist,toggle:!!(seed%2)},()=>{});
    for(let n=0;n<rounds;n++)solve(game,seed);
    assert.equal(game.elapsed,duration);
    assert.equal(game.result.marks,maxMarks);
    assert.equal(game.result.wage,catalog.wages.S);
  }
  console.log(id,seeds*2,'shifts',seeds*2*rounds,'orders',seeds*2*maxMarks,'marks');
}
