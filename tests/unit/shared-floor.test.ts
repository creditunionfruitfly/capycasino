import {expect,it} from 'vitest';
import {createRng} from '../../src/core/rng.ts';
import {linkedTableAdapter,liveTableBoard} from '../../src/games/shared-table.ts';
import {finishNpcShoe,npcRound,npcWallet} from '../../src/games/npc-rounds.ts';
import {machineAdapter} from '../../src/games/machines.ts';
import type {GameAdapter,StationRound} from '../../src/games/station-types.ts';
import {validLedger,type StationLedger} from '../../src/games/station-ledger.ts';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import sessions from '../../data/floor-sessions.json' with {type:'json'};

it('a terminal and its table deal one shared result, close first and advance their shoe once',()=>{
  const p={...catalog.profiles['mini-baccarat'],id:'mini-baccarat'};
  const raw:GameAdapter={start(_p,bet,stake,rng,s){
    const card=Number(s.memory.card??rng.int(0,51));
    s.memory.card=card+1;
    return {pieces:[{kind:'card',label:'Player',value:String(card)}],grossCents:bet==='Player'?2*stake:0};
  }};
  const source='table-9.6_3.55',linked=linkedTableAdapter(source,()=>({profile:p,adapter:raw}));
  const state={sequence:0,memory:{},tick:100,runSeed:'shared'};
  const a=linked.start(p,'Player',100,createRng('terminal'),state);
  const b=linked.start(p,'Banker',200,createRng('pit'),{...state,shared:a.shared});
  expect(a.pieces[0]?.kind).toBe('ticket');expect(b.privateState?.receipt).toEqual(a.privateState?.receipt);
  expect(liveTableBoard(b.shared!,source,299)).toEqual([]);
  const round={...a,id:1,profileId:p.id,bet:'Player',stakeCents:100,step:0,actions:a.actions!,privateState:a.privateState!} as StationRound;
  expect(()=>linked.act!(p,round,'Reveal',createRng(3),state)).toThrow();
  state.tick=sessions.linkedDrawTicks;
  expect(linked.act!(p,round,'Reveal',createRng(4),state).grossCents).toBe(200);
  const shown=liveTableBoard(b.shared!,source,state.tick);expect(shown).toEqual(a.privateState?.receipt);
  const next=linked.start(p,'Player',100,createRng(5),{...state,shared:b.shared});
  expect(next.privateState?.event).toBe(2);
  expect(liveTableBoard(next.shared!,source,state.tick)).toEqual(shown);
  expect(Number(liveTableBoard(next.shared!,source,600)[0]!.value)).toBe(Number(shown[0]!.value)+1);
});
it('NPCs use the same settlement adapter and cabinet memory across leave and reload',()=>{
  const p={...catalog.profiles['yuzu-collector'],id:'yuzu-collector'};
  const physical=sessions.npcSeats[0]!.station;
  const initial:StationLedger={[physical]:{sequence:0,memory:{fruit:14}}};
  const resolve=()=>({profile:p,adapter:machineAdapter});
  const turn=npcRound('floor',initial,30,undefined,resolve)!;
  expect(validLedger(turn.wagers)).toBe(true);expect(turn.event?.station).toBe(physical);
  expect(npcWallet(turn.wagers,physical)).toBe(sessions.npcBankrollCents-p.minCents+turn.event!.round.grossCents!);
  expect(turn.wagers[physical]!.memory).toEqual(turn.wagers['npc-'+physical]!.memory);
  expect(turn.wagers['floor-meters']!.memory.grandCents).toBeGreaterThan(0);
  expect(npcRound('floor',turn.wagers,30,undefined,resolve)).toBeUndefined();
  expect(npcRound('floor',turn.wagers,60,undefined,resolve)).toEqual(npcRound('floor',JSON.parse(JSON.stringify(turn.wagers)),60,undefined,resolve));
  expect(npcRound('floor',initial,30,physical,resolve)?.event).toBeUndefined();
});

it('closes an outstanding NPC hand from its pinned shoe before a guest opens another program',()=>{
  const station=sessions.npcSeats[0]!.station,id='npc-'+station;
  const shoe={...catalog.profiles['shoe-blackjack'],id:'shoe-blackjack'};
  const pitch={...catalog.profiles['pitch-blackjack'],id:'pitch-blackjack'};
  const dealer:GameAdapter={
    start(p,_bet,_stake,_rng,state){
      state.memory.shoeKey=p.id!;
      state.memory.shoe=p.id===shoe.id?[7,2,19]:[42,37];
      return {pieces:[],actions:['Stand'],privateState:{},state:state.memory};
    },
    act(_p,_h,_a,_rng,state){
      const card=(state.memory.shoe as number[]).pop()!;
      return {pieces:[{kind:'card',label:'Dealer',value:String(card)}],grossCents:200,state:state.memory};
    }
  };
  const resolve=(_station:string,_tick:number,pinned?:string)=>({profile:pinned===shoe.id?shoe:pitch,adapter:dealer});
  const start=npcRound('rng',{},30,undefined,()=>({profile:shoe,adapter:dealer}))!.wagers;
  const before=npcWallet(start,station);
  const closed=finishNpcShoe('rng',JSON.parse(JSON.stringify(start)),station,6000,resolve);
  expect(closed[id]!.round!.pieces[0]!.value).toBe('19');
  expect(npcWallet(closed,station)).toBe(before+200);
  expect(closed[station]!.memory.shoe).toEqual([7,2]);
  expect(finishNpcShoe('rng',closed,station,6010,resolve)).toBe(closed);
  expect(start[station]!.memory.shoe).toEqual([7,2,19]);
  // Preserve an already advanced player shoe on a legacy save.
  const changed={...start,[station]:{sequence:0,memory:{shoeKey:pitch.id,shoe:[42]}}};
  const recovered=finishNpcShoe('rng',changed,station,6000,resolve);
  expect(recovered[id]!.round!.pieces[0]!.value).toBe('19');
  expect(recovered[station]!.memory).toEqual(changed[station]!.memory);
});
