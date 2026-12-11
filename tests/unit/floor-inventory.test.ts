import {expect,it} from 'vitest';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import inventory from '../../data/games.json' with {type:'json'};
import {bookBoard,marketFor} from '../../src/games/ticket-board.ts';
import {adapterFor,resolveProfile,stadiumRules} from '../../src/games/floor-catalog.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {freshRun} from '../../src/core/player-run.ts';
import {migrateSave} from '../../src/save/store.ts';
import {programEntries} from '../../src/floor/station-play.ts';
import type {Station} from '../../src/floor/resort-seating.ts';
import type {StationLedger} from '../../src/games/station-ledger.ts';

it('finds the original kiosk after reload and keeps its paid ticket visible',()=>{
  const kiosk=(column:number,x:number):Station=>({id:'bank-test-'+column,label:'Electronic Tables',kind:'terminal',
    bounds:[0,0,0,1,1,1],target:[x,1,0],seats:[{position:[x,0],exit:[x,1],yaw:0}]});
  const near=kiosk(4,1),far=kiosk(12,20),id='swim-kiosk';
  const entry=(saved:StationLedger)=>programEntries([near,far],saved,30,p=>p.id===id,[0,0])[0]!;
  expect(entry({}).station.id).toBe(near.id);
  const wager={id:1,profileId:id,bet:'Runner',stakeCents:500,step:0,pieces:[],actions:['Redeem'],privateState:{}};
  const ledger:StationLedger={[far.id]:{sequence:1,memory:{},round:wager}};
  expect(entry(structuredClone(ledger))).toMatchObject({station:{id:far.id},resume:true});
  ledger[far.id]!.round={...wager,grossCents:0,actions:[]};
  expect(entry(ledger)).toMatchObject({station:{id:far.id},receipt:true});
  ledger[near.id]={sequence:1,memory:{},round:wager};
  expect(entry(ledger)).toMatchObject({station:{id:near.id},resume:true});
});

it('resumes every posted program from a serialized wager and conserves the final bankroll against the saved receipt',()=>{
  const games=new Set<string>();
  for(const id of Object.keys(catalog.profiles)){
    const p=resolveProfile(id)!,adapter=adapterFor(p);
    expect(adapter,id).toBeDefined();games.add(p.gameId);
    const seed='floor-program:'+id,initial=freshRun(seed);
    const tick=1,opening={station:'test-station',profileId:id,sequence:0,step:0,bet:p.bets[0]!,stakeCents:p.minCents,selection:[] as string[]};
    if(p.gameId==='keno')opening.selection=['17','42'];
    if(p.gameId==='sportsbook-and-racebook'){
      const market=bookBoard(seed,marketFor(id),tick).markets[0]!;
      opening.selection=[market.name,market.quote];
    }
    let t=wagerTransition(seed,initial.balanceCents,{},opening,p,adapter!,tick);
    for(let turns=0;t.round.grossCents===undefined;turns++){
      expect(turns,id).toBeLessThan(2000);
      const saved=migrateSave(JSON.parse(JSON.stringify({...initial,balanceCents:t.balanceCents,wagers:t.wagers})))!;
      const r=saved.wagers['test-station']!.round!;
      const preferred=['Cash out','Stand','House way','Draw','Surrender','Fold','Reveal','Redeem','Roll'];
      const action=preferred.find(a=>r.actions.includes(a))??r.actions[0]!;
      t=wagerTransition(seed,saved.balanceCents,saved.wagers,{...opening,step:r.step,sequence:r.id,action},
        p,adapter!,Math.max(tick,Number(r.privateState.dueTick??tick)));
    }
    expect(t.round.pieces.length,id).toBeGreaterThan(0);
    expect(t.balanceCents,id).toBe(initial.balanceCents-t.round.stakeCents+t.round.grossCents!);
  }
  expect([...games].sort()).toEqual(inventory.games.map(g=>g.id).sort());
});

it('shares one real source draw across a physical subscription and two terminals with opposite wagers',()=>{
  const chosen=(id:string)=>resolveProfile(id)!;
  const seed='shared ordinary seats',source='table-2.3_6.1',initial=freshRun(seed);
  let wagers=initial.wagers,balanceCents=initial.balanceCents;
  const stations=[[source,'american-roulette','Red'],['test-terminal-one','stadium-roulette','Red'],['test-terminal-two','stadium-roulette','Black']];
  for(const [station,id,bet] of stations) {
    const profile=chosen(id!);
    const t=wagerTransition(seed,balanceCents,wagers,{station:station!,profileId:id!,bet:bet!,stakeCents:500,
      sequence:0,step:0},profile,adapterFor(profile)!,1);
    expect(t.round.grossCents).toBeUndefined();expect(t.round.pieces.some(p=>p.kind==='pocket')).toBe(false);
    wagers=t.wagers;balanceCents=t.balanceCents;
  }
  let first='';
  for(const [station,id,bet] of stations){
    const profile=chosen(id!);
    const t=wagerTransition(seed,balanceCents,wagers,{station:station!,profileId:id!,bet:bet!,stakeCents:500,
      sequence:1,step:0,action:'Reveal'},profile,adapterFor(profile)!,300);
    const pocket=t.round.pieces.find(p=>p.kind==='pocket')!;
    if(first)expect(pocket.value).toBe(first);
    else first=pocket.value;
    expect(t.round.grossCents).toBe(pocket.label.endsWith(bet!)?1000:0);
    wagers=t.wagers;balanceCents=t.balanceCents;
  }
});

it.each([
  ['stadium-roulette','american-roulette','table-2.3_6.1','Red'],
  ['stadium-baccarat','ez-baccarat','table-9.6_3.55','Banker'],
])('posts the actual locked source rules on %s across reload and past the draw close',(id,locked,source,bet)=>{
  const stadium=resolveProfile(id!)!,physical=resolveProfile(locked!)!,seed='terminal rules';
  const initial=freshRun(seed),terminal='kiosk-terminal';
  const start=(station:string,profile:typeof stadium,wagers:typeof initial.wagers)=>wagerTransition(seed,initial.balanceCents,wagers,
    {station,profileId:profile.id,bet:bet!,stakeCents:profile.minCents,sequence:0,step:0},profile,adapterFor(profile)!,1);
  const live=start(source!,physical,{}),slip=start(terminal,stadium,live.wagers);
  expect(stadiumRules(stadium,2,live.wagers,terminal).id).toBe(locked);
  const saved=JSON.parse(JSON.stringify(slip.wagers));
  expect(stadiumRules(stadium,301,saved,terminal)).toBe(physical);
  delete saved[terminal].round.privateState.sourceProfileId;
  expect(stadiumRules(stadium,301,saved,terminal)).toBe(physical);
  expect(stadiumRules(stadium,301,{},terminal)).not.toBe(physical);
});
