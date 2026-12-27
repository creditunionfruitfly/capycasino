import {expect,it} from 'vitest';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {finishNpcShoe,npcRound} from '../../src/games/npc-rounds.ts';
import {wagerTransition,type StationLedger} from '../../src/games/station-ledger.ts';
import {shoeRead,type CardPolicy} from '../../src/heat/cards.ts';

const station='table--4.5_9.4',p=resolveProfile('shoe-blackjack')!;
const resolve=()=>({profile:p,adapter:adapterFor(p)!});
const watch={heat:50,entering:true};
function shoe(order:number[],hiLo=0,count=312,id=p.id):StationLedger {
  const deck=Array.from({length:312},(_,i)=>i%52);
  for(const c of order)deck.splice(deck.indexOf(c),1);
  return {[station]:{sequence:0,memory:{shoeKey:id,hiLo,shoe:[...deck.slice(0,count-order.length),...order.reverse()]}}};
}
function play(wagers:StationLedger,policy?:CardPolicy,action?:string,id=p.id,at=station,tick=0) {
  const prior=wagers[at]?.round,profile=resolveProfile(id)!;
  return wagerTransition('dusk',100000,wagers,{station:at,profileId:id,bet:profile.bets[0]!,stakeCents:profile.minCents,
    sequence:prior?.id??0,step:prior?.step??0,action},profile,adapterFor(profile)!,tick,policy);
}
const read=(l:StationLedger,policy?:CardPolicy)=>shoeRead(l,station,p,0,policy)!;

it('counts exposed hands across the NPC reservation, saved reveal and guest deal',()=>{
  const initial=shoe([0,4,1,10,8,2,4,3,10,8],7,260);
  const pending=npcRound('dusk',initial,30,undefined,resolve)!.wagers;
  expect(read(pending)).toMatchObject({running:10,remaining:256,trueCount:10*52/256});
  expect(read(pending,watch).locked).toBe(true);
  expect(()=>play(pending,watch)).toThrow(/Wait/);
  const closed=finishNpcShoe('dusk',JSON.parse(JSON.stringify(pending)),station,50,resolve);
  expect(read(closed)).toMatchObject({running:8,remaining:255,locked:false});
  expect(read(closed,watch)).toMatchObject({running:0,remaining:312,locked:false});
  const guest=play(closed,{heat:0});
  expect(read(guest.wagers)).toMatchObject({running:11,remaining:251});
  expect(read(play(guest.wagers,watch,'Stand').wagers)).toMatchObject({running:9,remaining:250});
  expect(read(initial).running).toBe(7);
});

it('does not count split cards twice, read the hole or include burns',()=>{
  const first=play(shoe([6,4,19,8,2,9,8],9,220));
  const split=play(first.wagers,undefined,'Split');
  const next=play(split.wagers,undefined,'Stand');
  const end=play(next.wagers,undefined,'Stand');
  expect([first,split,next,end].map(s=>read(s.wagers).running)).toEqual([10,11,10,8]);
  const war='capy-war',tied=play(shoe([10,23,0,1,2,12,25],0,312,war),undefined,undefined,war);
  const won=play(tied.wagers,undefined,'War',war);
  expect(shoeRead(won.wagers,station,resolveProfile(war)!,0)).toMatchObject({remaining:305,running:-4});
  expect(shoeRead(won.wagers,station,resolveProfile('tri-paw')!,0)).toBeUndefined();
});

it('cuts before a stake, never between actions, and replays exactly the untouched fresh deal',()=>{
  const order=[6,4,19,8,2,9,8];
  const atCut=shoe(order.slice(),6,110);
  const started=play(atCut,{heat:25});
  expect(started).toEqual(play(atCut));
  expect(read(started.wagers,watch)).toMatchObject({remaining:106,running:7});
  expect(play(started.wagers,watch,'Split')).toEqual(play(started.wagers,undefined,'Split'));
  const past=shoe(order.slice(),6,109);
  expect(read(past,{heat:24})).toMatchObject({remaining:109,running:6});
  expect(read(past,{heat:25})).toMatchObject({remaining:312,running:0});
  expect(play(past,{heat:25})).toEqual(play({},{heat:0}));
  const early=shoe(order.slice(),-9,225);
  expect(play(early,{heat:49,raised:true})).toEqual(play(early));
  expect(play(early,{heat:50})).toEqual(play(early));
  expect(play(early,{heat:50,raised:true})).toEqual(play({},{heat:0}));
  expect(play(early,watch)).toEqual(play({},{heat:0}));
});

it('quotes one physical baccarat count to both terminals only after the shared deadline',()=>{
  const pit='table-9.6_3.55',seat='terminal',table='mini-baccarat',stadium='stadium-baccarat';
  const profile=resolveProfile(stadium)!;
  const opened=play({},watch,undefined,table,pit,23);
  expect(shoeRead(opened.wagers,seat,profile,290,watch)).toMatchObject({running:0,remaining:416,locked:true});
  expect(()=>play(opened.wagers,watch,undefined,stadium,seat,290)).toThrow(/Wait/);
  const joined=play(opened.wagers,{heat:25},undefined,stadium,seat,290);
  expect(joined.round.privateState.receipt).toEqual(opened.round.privateState.receipt);
  const shown=play(joined.wagers,watch,'Reveal',stadium,seat,300);
  const cards=shown.round.pieces.filter(p=>p.kind==='card');
  const tally=cards.reduce((n,c)=>n+(/^[2-6]/.test(c.value)?1:/^(10|[JQKA])/.test(c.value)?-1:0),0);
  const count=shoeRead(shown.wagers,seat,profile,300);
  expect(count).toMatchObject({running:tally,remaining:416-cards.length});
  expect(count).toEqual(shoeRead(joined.wagers,pit,resolveProfile(table)!,300));
  expect(shoeRead(shown.wagers,seat,profile,5400)).toMatchObject({running:0,remaining:416});
  const collected=play(shown.wagers,watch,'Reveal',table,pit,325);
  const fresh=play(collected.wagers,watch,undefined,stadium,seat,350);
  const second=play(fresh.wagers,undefined,undefined,table,pit,380);
  expect(fresh.round.privateState.receipt).toEqual(second.round.privateState.receipt);
  expect(shoeRead(second.wagers,pit,resolveProfile(table)!,390)).toMatchObject({running:0,remaining:416});
});

it('recognizes the normal cut on a live draw opened without a guest policy',()=>{
  const pit='table-9.6_3.55',id='mini-baccarat',stadium=resolveProfile('stadium-baccarat')!;
  const previous={event:1,dueTick:300,profileId:id,pieces:[],sourceMemory:{},
    nextMemory:{shoeKey:id,shoe:Array.from({length:103},(_,i)=>i%52),hiLo:-8}};
  const ledger={'floor-meters':{sequence:0,memory:{['live-table/'+pit]:previous}}};
  expect(shoeRead(ledger,'terminal',stadium,305)).toMatchObject({remaining:103,running:-8});
  const deal=play(ledger,undefined,undefined,id,'npc-'+pit,315);
  expect(shoeRead(deal.wagers,'terminal',stadium,320)).toMatchObject({remaining:416,running:0});
  const joined=play(deal.wagers,{heat:25},undefined,stadium.id,'terminal',325);
  expect(joined.round.privateState.receipt).toEqual(deal.round.privateState.receipt);
});

it('recovers an older active layout without guessing hidden cards or unseen prior rounds',()=>{
  const pending=play(shoe([0,4,1,10,8],7,260));
  delete pending.wagers[station]!.memory.hiLo;
  expect(read(pending.wagers).running).toBe(3);
  expect(read(play(pending.wagers,undefined,'Stand').wagers).running).toBe(1);
});
