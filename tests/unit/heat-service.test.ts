import {expect,it} from 'vitest';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {npcRound} from '../../src/games/npc-rounds.ts';
import {npcSeats} from '../../src/heat/banks.ts';
import {shoeRead} from '../../src/heat/cards.ts';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {warningReply,watchedWager,type Seat} from '../../src/heat/play.ts';
import {compsAllowed,observe,tableComp,tip} from '../../src/heat/watch.ts';

it('stops poker tea on an existing hand at 50 and restores it without changing the deal',()=>{
  const profile=resolveProfile('holdem')!,station='poker-test';
  const s:Seat={profile,station,table:true,played:false};
  const g:SaveData={...freshRun('tea-at-the-felt'),heat:50,balanceCents:1000000};
  const play=(action?:string)=>watchedWager(g,{
    station,sequence:g.wagers[station]?.sequence??0,step:g.wagers[station]?.round?.step??0,
    profileId:profile.id,stakeCents:profile.minCents,bet:profile.bets[0]!,action,
  },profile,adapterFor(profile)!,()=>undefined,s);
  const opening=play();
  expect(opening.actions).toContain(tableComp);
  expect(compsAllowed(g)).toBe(false);
  const ledger=structuredClone(g.wagers);
  expect(()=>play(tableComp)).toThrow(/Complimentary/);
  expect(g.wagers).toEqual(ledger);
  expect(tip(g)).toBe(true);
  expect(compsAllowed(g)).toBe(true);
  const balance=g.balanceCents;
  const served=play(tableComp);
  expect(served.pieces.filter(v=>v.label!=='Citrus tea')).toEqual(opening.pieces);
  expect(g.balanceCents).toBe(balance);
  expect(g.heat).toBe(48);
});

it('lets a poker player acknowledge a backoff from an earlier house ticket without folding',()=>{
  const g:SaveData={...freshRun('late-ticket'),heat:50};
  const s:Seat={station:'poker-test',profile:resolveProfile('holdem')!,table:true,played:true};
  observe(g,'luck');
  expect(g.pit?.warning).toBe('backoff');
  expect(warningReply(g,s,'flat')).toBe(false);
  expect(warningReply(g,s,'continue')).toBe(true);
  expect(g.pit?.warning).toBeUndefined();
  expect(g.pit?.flat).toBeUndefined();
  expect(g.heat).toBe(75);
});

it('puts a real neighboring player at every physical shoe and avoids synthetic terminal seats',()=>{
  const traffic=npcSeats(true).map(s=>s.station);
  for(const [station,rotations] of Object.entries(catalog.stations)){
    if(!station.startsWith('table-'))continue;
    for(const id of rotations){
      const profile=resolveProfile(id)!;
      if(shoeRead({},station,profile,0))expect(traffic,id).toContain(station);
    }
  }
  expect(new Set(traffic).size).toBe(traffic.length);
});

it('will not draw across an unresolved neighbor’s war tie',()=>{
  const station='table-13.97_6.5',profile=resolveProfile('capy-war')!;
  const g=freshRun('old-shoe');
  const actor={profile,adapter:adapterFor(profile)!},resolve=()=>actor;
  const seats=npcSeats(true),turn=seats.findIndex(s=>s.station===station);
  expect(turn).toBeGreaterThanOrEqual(0);
  const shoe=Array.from({length:100},(_,i)=>i%52).concat(14,1);
  g.wagers[station]={sequence:0,memory:{shoeKey:profile.id,shoe}};
  g.wagers['floor-traffic']={sequence:0,memory:{turn,nextTick:30}};
  const opening=npcRound(g.seed,g.wagers,30,undefined,resolve,true)!;
  expect(opening.event?.round.actions).toEqual(['War','Surrender']);
  g.wagers=opening.wagers;g.ticks=30;
  const cmd={station,sequence:0,step:0,profileId:profile.id,bet:profile.bets[0]!,stakeCents:profile.minCents};
  const play=()=>watchedWager(g,cmd,profile,actor.adapter,resolve);
  expect(()=>play()).toThrow(/finishing the tie/);
  // Queue the next turn of this same neighbor while the guest is seated.
  g.wagers['floor-traffic']!.memory.turn=turn+seats.length;
  g.ticks=60;
  const finish=npcRound(g.seed,g.wagers,g.ticks,station,resolve,true)!;
  expect(finish.event?.round.grossCents).toBe(profile.minCents/2);
  g.wagers=finish.wagers;
  expect(play().id).toBe(1);
  expect(g.wagers[station]!.memory.shoe).toHaveLength(shoe.length-4);
});
