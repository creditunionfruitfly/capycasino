import {expect,it} from 'vitest';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {createRng} from '../../src/core/rng.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import type {GameAdapter} from '../../src/games/station-types.ts';
import {cabinetRest,satAtCabinet} from '../../src/heat/banks.ts';
import {flatOffer,service,standUp,takeSeat,warningReply,watchedWager,type Seat} from '../../src/heat/play.ts';

const seat=(id:string):Seat=>({station:'table',profile:resolveProfile(id)!,dealer:'clover',table:true,played:false});
const house=(heat=0)=>({...freshRun('pool'),name:'Juniper',heat});
function play(g:SaveData,s:Seat,action?:string,stake=s.profile.minCents,adapter=adapterFor(s.profile)!){
  const old=g.wagers[s.station],round=old?.round;
  const command={station:s.station,profileId:s.profile.id,bet:s.profile.bets[0]!,
    sequence:old?.sequence??0,step:round?.step??0,action,stakeCents:stake};
  const result=watchedWager(g,command,s.profile,adapter,()=>undefined,s);
  s.played=true;
  return result;
}
const seedFor=(pick:(s:string)=>number,limit:number)=>Array.from({length:2000},(_,i)=>'pool'+i).find(s=>pick(s)<limit)!;
const lucky=seedFor(s=>createRng(s).fork('luck').fork('table').fork('round:1').next(),.02);

it('observes one committed receipt at each posted profile, including a delayed reveal, never a player pot',()=>{
  const adapter:GameAdapter={
    start:()=>({pieces:[],actions:['Reveal']}),
    act:(_p,r)=>({pieces:[],grossCents:r.stakeCents*20}),
  };
  for(const id of Object.keys(catalog.profiles)){
    const g:SaveData={...house(),seed:lucky},s=seat(id);
    const wager=play(g,s,undefined,s.profile.minCents,adapter);
    expect(g.heat).toBe(0);
    const received=play(g,s,'Reveal',s.profile.minCents,adapter);
    expect(received.id).toBe(wager.id);
    expect(g.heat,id).toBe(s.profile.gameId==='poker-room'?0:25);
    expect(g.pit?.history.length??0).toBe(g.heat?1:0);
    expect(()=>play(g,s,'Reveal',s.profile.minCents,adapter)).toThrow();
    expect(g.heat).toBe(s.profile.gameId==='poker-room'?0:25);
  }
});

it('counts two nearby rounds only on a hot shoe, then notices a prompt exit on a cold one',()=>{
  const s=seat('shoe-blackjack'),g:SaveData=house();
  g.wagers.table={sequence:0,memory:{shoeKey:s.profile.id,shoe:Array(104).fill(0),hiLo:4}};
  takeSeat(g,s,1);expect(g.heat).toBe(0);standUp(g,s);
  takeSeat(g,s,2);expect(g.heat).toBe(8);
  const draw:GameAdapter={start:()=>({pieces:Array(7).fill({kind:'card',label:'Dealer',value:'K♣'}),grossCents:0})};
  play(g,s,undefined,500,draw);
  expect(g.pit?.drop).toMatchObject({station:'table',age:0});
  standUp(g,s);standUp(g,s);
  expect(g.heat).toBe(16);
  for(const age of [2,3]){
    g.pit!.drop={station:'table',age:0};
    const before=g.heat;
    for(let i=0;i<age;i++)play(g,s,undefined,500,draw);
    standUp(g,s);expect(g.heat-before).toBe(age===2?8:0);
  }
});

it('prices a flash on the following play, then preserves the original result',()=>{
  const s=seat('shoe-blackjack'),g:SaveData=house();
  g.seed=seedFor(x=>createRng(x).fork('station:table').fork('round:1').fork('step:0').fork('dealer-flash').next(),.05);
  g.wagers.table={sequence:0,memory:{shoeKey:s.profile.id,shoe:[...Array(110).fill(2),8,2,10,1,4,0]}};
  const first=play(g,s);
  expect(first.actions).toContain('Read flash');
  const original=structuredClone(g);
  play(g,s,'Read flash');expect(g.heat).toBe(0);
  play(g,s,'Hit');expect(g.heat).toBe(10);
  play(original,s,'Hit');
  expect(play(g,s,'Stand').grossCents).toBe(play(original,s,'Stand').grossCents);
  expect(g.balanceCents).toBe(original.balanceCents);
  expect(g.pit?.hands).toHaveLength(1);
});

it('interrupts a cabinet at actual entry, including a visit between two distant NPC turns',()=>{
  const g:SaveData=house(),s=seat('lily-pad-link'),memory={};
  satAtCabinet(memory,s.station,s.profile.id,0);
  g.wagers['floor-traffic']={sequence:0,memory};
  g.ticks=3599;
  takeSeat(g,s,0);standUp(g,s);
  expect(cabinetRest(g.wagers['floor-traffic']!.memory,s.station,3601,false)).toBe(false);
  expect(cabinetRest(memory,s.station,3601,false)).toBe(true);
});

it('matches the actual VIP card after a turn crosses the watched cutoff',()=>{
  const g:SaveData=house(40),s=seat('salon-baccarat');
  const back=service(g,s,'turn')?.back;
  expect(back).toBeTruthy();
  expect(g.heat).toBe(50);
  expect(warningReply(g,s,'continue')).toBe(true);
  const card=play(g,s).pieces.find(v=>v.kind==='card' && v.label==='Player 1')!;
  expect(back!.startsWith('▲')).toBe(['6','7','8','9'].includes(card.value.slice(0,-1)));
  expect(g.pit?.turned).toBeUndefined();
  expect(service(g,seat('mini-baccarat'),'turn')).toBeUndefined();
});

it('enforces the flat agreement before dealing and keeps all in-hand decisions',()=>{
  const g:SaveData=house(75),s=seat('shoe-blackjack');
  takeSeat(g,s,0);
  expect(warningReply(g,s,'continue')).toBe(false);
  expect(flatOffer(g,s)).toBe(500);
  expect(warningReply(g,s,'flat')).toBe(true);
  expect(()=>play(g,s,undefined,1000)).toThrow(/flat/);
  const r=play(g,s);
  if(r.actions.includes('Stand'))expect(play(g,s,'Stand').grossCents).toBeDefined();
  standUp(g,s);
  const slot=seat('golden-yuzu-7s');
  takeSeat(g,slot,0);
  expect(g.pit?.warning).toBe('host');
  expect(warningReply(g,slot,'flat')).toBe(false);
  expect(warningReply(g,slot,'leave')).toBe(true);
  expect(()=>play(g,slot)).toThrow(/Primrose/);
});
