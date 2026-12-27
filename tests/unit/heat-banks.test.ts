import {expect,it} from 'vitest';
import {freshRun} from '../../src/core/player-run.ts';
import {npcRound} from '../../src/games/npc-rounds.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import type {StationLedger} from '../../src/games/station-ledger.ts';
import type {JsonObject} from '../../src/games/station-types.ts';
import {bankWalk,cabinetEmpty,cabinetRest,npcSeats,readMeters,satAtCabinet,swoop} from '../../src/heat/banks.ts';

const lily='bank-21.75_19.1-1',orchard='bank-32.65_20.8-1';
const title=(id:string)=>resolveProfile(id)!;

it('counts a full traverse once per direction, with jitter, cross-aisle, jump and reset rejection',()=>{
  const walk=bankWalk([0,1,2,3,4,5,6,7,8].map(x=>({id:'bank--4.2_8-'+x,seats:[{exit:[x,4] as [number,number]}]})));
  const pass=(xs:number[],z=4)=>xs.map(x=>walk(x,z)).filter(Boolean);
  expect(pass([0,.5,.1,1,1.4,2])).toEqual([]);
  expect(pass([2.5,3,4,5,6,7,8,7.8,7,6,5,4,3,2,1,0])).toEqual(['bank--4.2_8','bank--4.2_8']);
  expect(pass([1,3,0,6,8,0])).toEqual([]);
  expect(pass([1,2,3,4],5.61)).toEqual([]);
  pass([1,2]);walk();expect(pass([3,4])).toEqual([]);
});

it('reads only public amounts and ignores private thresholds, pooled Grand and ordinary video poker',()=>{
  const ledger:StationLedger={'floor-meters':{sequence:0,memory:{minor:100,minorThreshold:1234,major:0,majorThreshold:500505}}};
  expect(readMeters(ledger,lily,title('lily-pad-link'))).toEqual([
    {label:'Lily minor',value:100100,limit:250000},
    {label:'Lily major',value:1000000,limit:2500000},
    {label:'Grand Capybara',value:10000000},
  ]);
  expect(readMeters(ledger,orchard,title('grand-capybara'))[0]?.limit).toBeUndefined();
  expect(readMeters(ledger,orchard,title('jacks-or-better'))).toEqual([]);
  expect(readMeters(ledger,lily,title('pantanal-stud'))[0]?.value).toBe(1000000);
});

it('does not call a player displacing an NPC a departure',()=>{
  const m:JsonObject={};
  satAtCabinet(m,lily,'lily-pad-link',300);
  expect(cabinetRest(m,lily,3899,false)).toBe(false);
  expect(cabinetRest(m,lily,3900,true)).toBe(true);
  expect(cabinetEmpty({'floor-traffic':{memory:m,sequence:0}},lily)).toBe(false);
  expect(cabinetRest(m,lily,3901,false)).toBe(false);
});

function departure(id:string,game:string){
  let ledger:StationLedger={};
  const profile=title(game);
  const resolve=(s:string)=>s===id?{profile,adapter:adapterFor(profile)!}:undefined;
  const tick=30*(npcSeats(true).findIndex(s=>s.station===id)+1);
  for(let t=30;t<=tick+5000;t+=30){
    ledger=npcRound('visit',ledger,t,undefined,resolve,true)!.wagers;
    if(cabinetEmpty(ledger,id))return {ledger,t,profile};
  }
  throw Error('No vacancy');
}
it('opens a real NPC departure once, at 12 of 15 fruit and through the last tick of 60 seconds',()=>{
  const {ledger,t,profile}=departure(orchard,'yuzu-collector');
  const guest=freshRun('visit');
  guest.ticks=t;
  expect(ledger[orchard]!.memory.fruit).toBeGreaterThan(0);
  ledger[orchard]!.memory.fruit=11;
  expect(swoop({...guest},ledger,orchard,profile)).toBe(false);
  ledger[orchard]!.memory.fruit=12;
  expect(swoop({...guest,ticks:t+1801},ledger,orchard,profile)).toBe(false);
  expect(swoop({...guest},ledger,lily,profile)).toBe(false);
  guest.ticks=t+1800;
  expect(swoop(guest,ledger,orchard,profile)).toBe(true);
  expect(swoop(guest,ledger,orchard,profile)).toBe(false);
});
it('takes five percent of the displayed Lily ceiling, never of a hidden hit point',()=>{
  const {ledger,t,profile}=departure(lily,'lily-pad-link');
  const shared=ledger['floor-meters']!.memory;
  const hit=()=>swoop({...freshRun('visit'),ticks:t},ledger,lily,profile);
  shared.minor=137499;shared.major=1374999;
  expect(hit()).toBe(false);
  shared.minor=137500;
  expect(hit()).toBe(true);
  shared.minor=0;shared.major=1375000;
  expect(hit()).toBe(true);
});
