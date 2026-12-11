import {createRng} from '../../src/core/rng.ts';
import {blackjack} from '../../src/games/dealer-blackjack.ts';
import {count,total,type DealerProfile} from '../../src/games/dealer-shoe.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};
import {sampleRounds} from './roulette.ts';
import type {GameStep,StationRound,StationState} from '../../src/games/station-types.ts';

/** Fixed total-dependent policy. Only the exposed dealer card and the acting hand inform a decision. */
export function basicDecision(profile:DealerProfile, s:GameStep) {
  const state=s.privateState!, active=Number(state.seat);
  const hands=state.hands as {cards:number[]}[], h=hands[active]!.cards;
  const up=count((state.dealer as number[])[0]!)||10, dealer=up===1?11:up;
  const t=total(h), value=t.value, actions=s.actions!;
  const pair=count(h[0]!), free=profile.gameId==='free-bet-blackjack';
  if(actions.includes('Rescue'))return value<=16 && dealer>=8?'Rescue':'Stand';
  if(actions.includes('Split') && (pair===1 || pair===8 || (free && pair!==10) ||
    (pair===9 && dealer!==7 && dealer<10) || (pair===7 && dealer<=7) ||
    (pair===6 && dealer<=6) || (pair===4 && (dealer===5 || dealer===6)) || (pair<=3 && dealer<=7)))return 'Split';
  if(actions.includes('Surrender') && !t.soft && ((value===16 && dealer>=9)||(value===15 && dealer===10)))return 'Surrender';
  if(t.soft) {
    const double=value<=14?dealer===5||dealer===6:value<=16?dealer>=4&&dealer<=6:
      value<=18?dealer>=3&&dealer<=6:false;
    if(double && actions.includes('Double'))return 'Double';
    return value>=19 || (value===18 && dealer<=8)?'Stand':'Hit';
  }
  if(actions.includes('Double') && ((free && value>=9 && value<=11) ||
    (value===11 && dealer<11)||(value===10 && dealer<=9)||(value===9 && dealer>=3 && dealer<=6)))return 'Double';
  return value>=17 || (value>=13&&dealer<=6) || (value===12&&dealer>=4&&dealer<=6)?'Stand':'Hit';
}
export function blackjackReport(profile:DealerProfile, rounds:number, seed:string, policy:(profile:DealerProfile,step:GameStep)=>string=basicDecision) {
  const rng=createRng(seed), state:StationState={sequence:0,memory:{}};
  const unit=100;
  let net=0,squared=0,staked=0,pairGross=0;
  for(let i=0;i<rounds;i++) {
    let step=blackjack.start(profile,'Main',unit,rng,state), stake=unit;
    const player=step.pieces.filter(p=>p.label.startsWith('Player'));
    if(player[0]!.value.slice(0,-1)===player[1]!.value.slice(0,-1))pairGross+=profile.pairGrossPay!;
    while(step.grossCents===undefined) {
      const round={pieces:step.pieces,privateState:step.privateState,stakeCents:stake} as StationRound;
      step=blackjack.act!(profile,round,policy(profile,step),rng,state);
      stake+=step.extraStakeCents??0;
    }
    const profit=(step.grossCents-stake)/unit;
    net+=profit;squared+=profit*profit;staked+=stake/unit;
  }
  const mean=net/rounds, ci=1.96*Math.sqrt((squared/rounds-mean*mean)/(rounds-1));
  const cards=(profile.gameId==='spanish-21'?48:52)*profile.decks!;
  return {netPerAnte:mean,lower95:mean-ci,upper95:mean+ci,rtpAllStakes:1+net/staked,
    yuzuPairObserved:pairGross/rounds,yuzuPairExact:profile.pairGrossPay!*(4*profile.decks!-1)/(cards-1)};
}
if(import.meta.main) {
  const rounds=sampleRounds();
  for(const [id,profile] of Object.entries(programs.profiles))if(['blackjack','spanish-21','free-bet-blackjack'].includes(profile.gameId)){
    const seed='floor-v1/basic/'+id;
    console.info(JSON.stringify({id,rounds,seed,...blackjackReport(profile,rounds,seed)}));
  }
}
