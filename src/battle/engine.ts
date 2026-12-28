import cfg from '../../data/battle.json' with {type:'json'};
import debt from '../../data/debt.json' with {type:'json'};
import {createRng} from '../core/rng.ts';
import {bestHigh,categoryOf,highName} from '../games/poker-hands.ts';
import {actor,plan,sleeve} from './ai.ts';
import {enforcers,type Battle,type BattleAction,type BattleItems,type BattleResult,type Enforcer,type Street} from './types.ts';

export type {Battle,BattleAction,BattleItems,BattleResult,BattleView,Enforcer,Move,Street} from './types.ts';
export {enforcers};

const {ante,raises,bluffBase,bluffRange}=debt.battle;
const [small,large]=raises as [number,number];
const [low,high]=bluffRange as [number,number];
const streets:Street[]=['preflop','flop','turn','river'];
const boardSize={preflop:0,flop:3,turn:4,river:5};
const hundredths=(value:number)=>Math.round(value*100)/100;
const handRng=(b:Battle)=>createRng(b.seed).fork('battle').fork('hand:'+b.hand);
const streetRng=(b:Battle)=>handRng(b).fork(b.street);
const allIn=(b:Battle)=>b.stake>=Math.min(b.nerve,b.enemyNerve);

/** Deal the first ten positions of a fresh Fisher-Yates shuffle. Positions
 * 0–3 are alternating hands, 4–8 the board and 9 the only possible spare.
 * Neither the timing of a palm nor a decision can change the run-out. */
function deal(b:Battle){
  const rng=handRng(b).fork('deck'),deck=Array.from({length:52},(_,i)=>i);
  for(let i=0;i<10;i++){
    const j=rng.int(i,51);
    [deck[i],deck[j]]=[deck[j]!,deck[i]!];
  }
  return deck;
}

export function bluffChance(b:Battle){
  const chance=bluffBase+b.pokerFace-actor(b.foe).read!+(b.cigar?cfg.items.cigar:0);
  return Math.max(low,Math.min(high,hundredths(chance)));
}

export function actions(b:Battle):BattleAction[]{
  if(b.outcome)return [];
  if(b.last)return ['next'];
  if(!b.decision)return ['spritzer','fold'];
  const room=Math.min(b.nerve,b.enemyNerve)-b.enemyStake;
  const options:BattleAction[]=[b.stake===b.enemyStake?'check':'call'];
  if(room>=small)options.push('raise10');
  if(room>=large)options.push('raise20','bluff');
  options.push('fold');
  if(b.foe==='lefty'&&!b.falseCall)options.push('callIt');
  if(b.items.spritzer && b.nerve<cfg.maxNerve)options.push('spritzer');
  if(b.items.cigar)options.push('cigar');
  if(b.items.yuzu)options.push('yuzu');
  return options;
}

export function showdown(hole:number[],enemy:number[],board:number[],pot:number,yuzu:boolean):BattleResult {
  const a=bestHigh([...hole,...board]),b=bestHigh([...enemy,...board]);
  const winner=a===b?'tie':a>b?'player':'foe';
  const bonus=a===b?0:cfg.bonus[categoryOf(Math.max(a,b))]!;
  const cancelled=yuzu && winner==='foe' && bonus>0;
  return {reason:'showdown',winner,pot,damage:a===b?0:pot+(cancelled?0:bonus),bonus,cancelled,
    playerHand:highName(a),enemyHand:highName(b)};
}

// Stakes are exposure, not a second deduction. The winner keeps their
// own Nerve. Splitting a pot simply releases both stakes.
function finish(b:Battle,result:BattleResult){
  delete b.decision;
  b.last=result;
  if(result.cancelled)b.yuzu=false;
  if(result.winner==='player')b.enemyNerve=Math.max(0,b.enemyNerve-result.damage);
  if(result.winner==='foe')b.nerve=Math.max(0,b.nerve-result.damage);
  if(b.enemyNerve<ante){
    b.outcome='win';
    b.pokerFace=Math.min(cfg.pokerFace.max,hundredths(b.pokerFace+cfg.pokerFace.step));
  }else if(!b.nerve || result.reason==='exhausted' || (b.nerve<ante && !b.items.spritzer))b.outcome='loss';
}
function stop(b:Battle,reason:Exclude<BattleResult['reason'],'showdown'>,playerWon:boolean,damage:number){
  finish(b,{reason,winner:playerWon?'player':'foe',pot:b.stake+b.enemyStake,damage,bonus:0,cancelled:false});
}
function reveal(b:Battle){
  b.street='river';
  b.board=deal(b).slice(4,9);
  finish(b,showdown(b.hole,b.enemy,b.board,b.stake+b.enemyStake,b.yuzu));
}

function openStreet(b:Battle,street:Street){
  b.street=street;
  b.falseCall=false;
  if(allIn(b)){reveal(b);return;}
  const cards=deal(b),rng=streetRng(b);
  b.board=cards.slice(4,4+boardSize[street]);
  const gesture=b.foe==='lefty' && !b.palm?sleeve({hole:b.enemy,board:b.board},rng):undefined;
  if(gesture?.swap!==undefined){
    b.palm={hand:b.hand,street,discarded:b.enemy[gesture.swap]!};
    b.enemy[gesture.swap]=cards[9]!;
  }
  const discarded=b.palm?.hand===b.hand?b.palm.discarded:undefined;
  const room=Math.min(b.nerve,b.enemyNerve)-b.stake;
  b.decision=plan(b.foe,{hole:b.enemy,board:b.board,discarded},room,rng,gesture?.tell);
  b.enemyStake+=b.decision.move==='raise20'?large:b.decision.move==='raise10'?small:0;
}
function openHand(b:Battle){
  delete b.last;
  b.falseCall=false;b.street='preflop';
  b.hole=[];b.enemy=[];b.board=[];
  b.stake=b.enemyStake=0;
  if(b.nerve<ante){
    if(!b.items.spritzer)stop(b,'exhausted',false,0);
    return;
  }
  const cards=deal(b);
  b.hole=[cards[0]!,cards[2]!];b.enemy=[cards[1]!,cards[3]!];
  b.stake=b.enemyStake=ante;
  openStreet(b,'preflop');
}

export function startBattle(seed:string,foe:Enforcer,nerve:number,pokerFace:number,items:BattleItems):Battle {
  const count=(n:number,max:number)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const face=hundredths(Math.round(pokerFace/cfg.pokerFace.step)*cfg.pokerFace.step);
  if(typeof seed!=='string'||!seed||!enforcers.includes(foe)||!count(nerve,cfg.maxNerve)
    ||!Number.isFinite(pokerFace)||Math.abs(face-pokerFace)>1e-9||face<0||face>cfg.pokerFace.max
    ||!items||!count(items.spritzer,1)||!count(items.cigar,1)||!count(items.yuzu,1))
    throw new RangeError('Invalid battle entry');
  const stock={spritzer:items.spritzer,cigar:items.cigar,yuzu:items.yuzu};
  const b:Battle={seed,foe,nerve,pokerFace:face,enemyNerve:actor(foe).nerve!,items:stock,
    initial:{nerve,pokerFace:face,items:{...stock}},history:[],hand:1,street:'preflop',
    hole:[],enemy:[],board:[],stake:0,enemyStake:0,cigar:false,yuzu:false,falseCall:false};
  openHand(b);
  return b;
}

function challenge(b:Battle){
  if(b.palm?.hand===b.hand && b.palm.street===b.street){
    stop(b,'caught',true,cfg.palm.caught);
    return;
  }
  b.falseCall=true;
  if(b.nerve<=cfg.palm.falseCall){stop(b,'falseCall',false,cfg.palm.falseCall);return;}
  b.nerve-=cfg.palm.falseCall;
  // Return any unmatched part of the opening bet if the penalty put us
  // all in. Never ask the player to call more than their remaining Nerve.
  if(b.nerve<=b.stake){
    b.enemyStake=b.stake;
    reveal(b);
  }
}

function advance(b:Battle,action:BattleAction){
  if(action==='next'){b.hand++;openHand(b);return;}
  if(action==='cigar'||action==='yuzu'||action==='spritzer'){
    b.items[action]--;
    if(action==='spritzer'){
      b.nerve=Math.min(cfg.maxNerve,b.nerve+cfg.items.spritzer);
      if(!b.decision)openHand(b);
    }else b[action]=true;
    return;
  }
  if(!b.decision){stop(b,'exhausted',false,0);return;}
  if(action==='callIt'){challenge(b);return;}
  if(action==='fold'){stop(b,'fold',false,b.stake);return;}
  // A missed accusation may leave just enough for a short all-in call.
  b.stake=b.enemyStake=Math.min(b.nerve,b.enemyStake);
  if(action==='raise10'||action==='raise20'||action==='bluff'){
    b.stake+=action==='raise10'?small:large;
    const folds=action==='bluff'?streetRng(b).fork('force').next()<bluffChance(b):
      !(action==='raise10'?b.decision.calls10:b.decision.calls20);
    if(action==='bluff')b.cigar=false;
    if(folds){stop(b,'fold',true,b.enemyStake);return;}
    b.enemyStake=b.stake;
  }
  if(b.street==='river')reveal(b);
  else openStreet(b,streets[streets.indexOf(b.street)+1]!);
}

/** Stage one legal event on a detached copy for the guest-book transaction. */
export function playBattle(current:Battle,action:BattleAction):Battle|undefined {
  if(!actions(current).includes(action))return;
  const next=structuredClone(current);
  next.history.push(action);
  advance(next,action);
  return next;
}
