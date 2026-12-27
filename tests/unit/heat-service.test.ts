import {expect,it} from 'vitest';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {npcSeats} from '../../src/heat/banks.ts';
import {shoeRead} from '../../src/heat/cards.ts';
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {watchedWager,type Seat} from '../../src/heat/play.ts';
import {compsAllowed,tableComp,tip} from '../../src/heat/watch.ts';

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
  g.wagers['npc-'+station]={sequence:1,memory:{},round:{id:1,profileId:profile.id,bet:profile.bets[0]!,
    stakeCents:profile.minCents,step:0,pieces:[],privateState:{},actions:['War','Surrender']}};
  const cmd={station,sequence:0,step:0,profileId:profile.id,bet:profile.bets[0]!,stakeCents:profile.minCents};
  const play=()=>watchedWager(g,cmd,profile,adapterFor(profile)!,()=>undefined);
  expect(play).toThrow(/finishing the tie/);
  g.wagers['npc-'+station]!.round!.grossCents=0;
  g.wagers['npc-'+station]!.round!.actions=[];
  expect(play().id).toBe(1);
});
