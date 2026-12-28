import {expect,it} from 'vitest';
import heat from '../../data/heat.json' with {type:'json'};
import {createRng} from '../../src/core/rng.ts';
import type {DealerProfile} from '../../src/games/dealer-shoe.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {cardGlyph} from '../../src/games/poker-hands.ts';
import {wagerTransition,type StationLedger} from '../../src/games/station-ledger.ts';
import {visibleRound} from '../../src/games/station-types.ts';
import {cardSignals,shoeRead,turnedBack,type CardPolicy} from '../../src/heat/cards.ts';

const station='table',shoe='shoe-blackjack',careless={heat:0,careless:true},read='Read flash';
const offers=(seed:string)=>createRng(seed).fork('station:table').fork('round:1').fork('step:0')
  .fork('dealer-flash').next()<heat.signals.holeCard.flashChance;
const flashSeed=Array.from({length:1024},(_,i)=>'pool'+i).find(offers)!;
type Play=ReturnType<typeof wagerTransition>;
function play(id:string,wagers:StationLedger={},policy?:CardPolicy,seed=flashSeed,action?:string,funds=1000000) {
  const p=resolveProfile(id)!,last=wagers[station]?.round;
  const cmd={station,profileId:id,sequence:last?.id??0,step:last?.step??0,action,
    bet:p.bets[0]!,stakeCents:p.minCents*(policy?.raised?2:1)};
  return wagerTransition(seed,funds,wagers,cmd,p,adapterFor(p)!,0,policy);
}
const act=(hand:Play,action:string)=>play(hand.round.profileId,hand.wagers,undefined,flashSeed,action,hand.balanceCents);
const signal=(hand:Play,action:string)=>cardSignals(resolveProfile(hand.round.profileId)!,hand.wagers[station],action).holeCard;
const shown=(hand:Play,label:string)=>hand.round.pieces.find(p=>p.label===label)?.value;
function blackjack(order:number[],id=shoe):StationLedger {
  const p:DealerProfile=resolveProfile(id)!;
  const deck=Array.from({length:p.decks!*52},(_,i)=>i%52).filter(n=>id!=='yuzu-21' || n%13!==8);
  for(const c of order)deck.splice(deck.indexOf(c),1);
  return {[station]:{sequence:0,memory:{shoeKey:id,shoe:[...deck.slice(0,100),...order.slice().reverse()]}}};
}

it('samples one independent careless-dealer offer per eligible hand without affecting the cards',()=>{
  expect(heat.signals.holeCard.flashChance).toBe(.05);
  const start=blackjack([0,4,1,10,2,8]);
  for(let i=0;i<200;i++){
    const seed='pool'+i;
    const hand=play(shoe,start,careless,seed),ordinary=play(shoe,start,undefined,seed);
    expect(hand.round.actions.includes(read)).toBe(offers(seed));
    expect(ordinary.round.actions).not.toContain(read);
    expect(hand.round.pieces).toEqual(ordinary.round.pieces);
    expect(hand.wagers[station]!.memory).toEqual(ordinary.wagers[station]!.memory);
  }
  expect(play(shoe,start,{heat:0}).round.actions).not.toContain(read);
  expect(play(shoe,start,careless).round.actions).toContain(read);
});

it('uses the saved dealer card only on an explicit read, then signals once on real play',()=>{
  const hand=play(shoe,blackjack([0,4,1,10,2,8]),careless);
  const count=(d:Play)=>shoeRead(d.wagers,station,resolveProfile(shoe)!,0)!.running;
  expect(signal(hand,read)).toBe(false);
  expect(signal(hand,'Hit')).toBe(false);
  expect(shown(hand,'Dealer 2')).toBe('Back');
  expect(count(hand)).toBe(3);
  const seen=act(JSON.parse(JSON.stringify(hand)),read);
  expect(seen.balanceCents).toBe(hand.balanceCents);
  expect(seen.wagers[station]!.memory.shoe).toEqual(hand.wagers[station]!.memory.shoe);
  expect(shown(seen,'Dealer 2')).toBe('Q♣');
  expect(shown(seen,'Dealer flash')).toContain('Q♣');
  expect(count(seen)).toBe(2);
  expect(()=>act(seen,read)).toThrow(/unavailable/);
  expect(signal(seen,'Hit')).toBe(true);
  const hit=act(seen,'Hit');
  expect(count(hit)).toBe(3);
  expect(shown(hit,'Dealer 2')).toBe('Q♣');
  expect(signal(hit,'Stand')).toBe(false);
  const end=act(hit,'Stand'),ordinary=act(act(hand,'Hit'),'Stand');
  expect(end.round.pieces).toEqual(ordinary.round.pieces);
  expect(end.balanceCents).toBe(ordinary.balanceCents);
  expect(end.wagers[station]!.memory).toEqual(ordinary.wagers[station]!.memory);
  expect(count(end)).toBe(2);
});

it('keeps every blackjack variant private through insurance and never offers on a settled natural',()=>{
  for(const id of [shoe,'pitch-blackjack','vip-double-blackjack','vip-shoe-blackjack','yuzu-21','free-soak']){
    const pending=play(id,blackjack([0,12,1,7],id),careless);
    const natural=play(id,blackjack([0,12,1,10],id),careless);
    expect(visibleRound(pending.round)).toEqual(visibleRound(natural.round));
    expect(pending.round.actions).not.toContain(read);
    expect(act(natural,'No insurance').round.actions).toEqual([]);
    const peeked=act(pending,'No insurance');
    expect(peeked.round.actions).toContain(read);
    expect(shown(act(peeked,read),'Dealer 2')).toBe('9♣');
    expect(play(id,blackjack([0,10,1,12],id),careless).round.actions).toEqual([]);
  }
});

it('offers only real closed dealer cards, keeping the Pai Gow editor and follow-up checks honest',()=>{
  for(const id of ['tri-paw','hot-spring-holdem','pai-gow']){
    const deal=play(id,{},careless);
    const card=(deal.round.privateState.dealer as number[])[0]!;
    expect(shown(deal,'Dealer 1')).toBe('Back');
    const exposed=act(deal,read);
    expect(shown(exposed,'Dealer 1')).toBe(card===52?'Joker':cardGlyph(card));
    expect(shown(exposed,'Dealer 2')).toBe('Back');
    if(id==='pai-gow'){
      expect(signal(exposed,'Set hands')).toBe(false);
      expect(signal(act(exposed,'Set hands'),'House way')).toBe(true);
      expect(act(deal,'Set hands').round.actions).toContain(read);
    }
    if(id==='hot-spring-holdem'){
      expect(signal(exposed,'Check')).toBe(true);
      expect(signal(act(exposed,'Check'),'Check')).toBe(false);
    }
    const choice=id==='tri-paw'?'Play':id==='pai-gow'?'House way':'Raise 3×';
    const ordinary=act(deal,choice),finish=act(exposed,choice);
    expect(signal(exposed,choice)).toBe(true);
    expect(finish.balanceCents).toBe(ordinary.balanceCents);
    expect(finish.round.pieces).toEqual(ordinary.round.pieces);
  }
  for(const id of ['open-pai-gow','capy-war','salon-baccarat'])
    expect(play(id,{},careless).round.actions).not.toContain(read);
});

it('shows only the first reserved community card on a stud flash and prices one real decision',()=>{
  for(const id of ['let-it-soak','pantanal-stud']){
    const hand=play(id,{},careless);
    const card=(hand.round.privateState.board as number[])[0]!;
    expect(hand.round.actions).toContain(read);
    expect(shown(hand,'Board 1')).toBeUndefined();
    const visible=act(JSON.parse(JSON.stringify(hand)),read);
    expect(visible.balanceCents).toBe(hand.balanceCents);
    expect(shown(visible,'Board 1')).toBe(cardGlyph(card));
    expect(shown(visible,'Board 2')).toBeUndefined();
    const action=id==='let-it-soak'?'Let ride':'Raise 1×';
    expect(signal(visible,action)).toBe(true);
    let ordinary=act(hand,action),used=act(visible,action);
    expect(used.round.pieces).toEqual(ordinary.round.pieces);
    expect(used.round.actions).not.toContain(read);
    expect(signal(used,action)).toBe(false);
    while(used.round.grossCents===undefined){
      used=act(used,action);
      ordinary=act(ordinary,action);
    }
    expect(used.round.pieces).toEqual(ordinary.round.pieces);
    expect(used.balanceCents).toBe(ordinary.balanceCents);
    expect(used.round.stakeCents).toBe(ordinary.round.stakeCents);
  }
});

it('turns the real first Player back before a VIP stake, including watched raises and fresh shoes',()=>{
  const seed='petals';
  expect(turnedBack(seed,{},station,resolveProfile('mini-baccarat')!,careless)).toBeUndefined();
  for(const id of ['salon-baccarat','salon-prive']){
    const p=resolveProfile(id)!;
    expect(turnedBack(seed,{},station,p)).toBeUndefined();
    let ledger:StationLedger={};
    for(const [card,leaf] of [[3,'▼'],[4,'▲'],[7,'▲'],[8,'▼'],[12,'▼']] as const){
      const deck=Array.from({length:416},(_,i)=>i%52);
      deck.push(...deck.splice(card,1));
      const cut={[station]:{sequence:0,memory:{shoeKey:id,shoe:deck}}};
      expect(turnedBack(seed,cut,station,p,careless)?.[0]).toBe(leaf);
      expect(shown(play(id,cut,careless,seed),'Player 1')).toBe(cardGlyph(card));
    }
    for(let n=0;n<32;n++){
      const policy={heat:n<20?25:50,raised:n%3===1};
      const prior=JSON.stringify(ledger);
      const clue=turnedBack(seed,ledger,station,p,policy)!;
      expect(clue).toBe(turnedBack(seed,JSON.parse(prior),station,p,policy));
      expect(JSON.stringify(ledger)).toBe(prior);
      const result=play(id,ledger,policy,seed);
      expect(result).toEqual(play(id,JSON.parse(prior),policy,seed));
      const first=shown(result,'Player 1')!;
      expect(clue).toBe(/^[6-9]/.test(first)?'▲ Leaf at top · first Player card 6–9':'▼ Leaf at foot · first Player card 0–5');
      ledger=result.wagers;
    }
    const pending=play(shoe,blackjack([0,4,1,10]));
    expect(turnedBack(seed,pending.wagers,station,p,careless)).toBeUndefined();
  }
});
