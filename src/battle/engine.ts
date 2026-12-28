import cfg from '../../data/battle.json' with {type:'json'};
import debt from '../../data/debt.json' with {type:'json'};
import {createRng} from '../core/rng.ts';
import {bestHigh,cardGlyph,categoryOf,highName} from '../games/poker-hands.ts';
import {actor,plan,sleeve} from './ai.ts';
import {estimate} from './equity.ts';
import {enforcers,type Battle,type BattleAction,type BattleItems,type BattleResult,type BattleView,type Enforcer,type Street} from './types.ts';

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
  return remember(b);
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
  if(!validBattle(current)||!actions(current).includes(action))return;
  const next=structuredClone(current);
  next.history.push(action);
  advance(next,action);
  return remember(next);
}

// The save store validates every write. Cache the exact, detached snapshot
// for an issued object, but recheck it for edits even on a cache hit.
const verified=new WeakMap<Battle,Battle>();
function remember(b:Battle){
  verified.set(b,structuredClone(b));
  return b;
}
function matches(actual:unknown,expected:unknown):boolean {
  if(actual===expected)return true;
  if(!actual||!expected||typeof actual!=='object'||typeof expected!=='object')return false;
  if(Array.isArray(actual)!==Array.isArray(expected))return false;
  if(Array.isArray(expected) && (actual as unknown[]).length!==expected.length)return false;
  const keys=Object.keys(expected);
  return keys.length===Object.keys(actual).length && keys.every(k=>Object.hasOwn(actual,k)&&
    matches((actual as Record<string,unknown>)[k],(expected as Record<string,unknown>)[k]));
}

/** Cold saves replay the legal action log once. Compare the complete state,
 * including the current prompt, outstanding stakes and any concealed swap.
 * No saved private card, opponent choice or award is accepted on trust. */
export function validBattle(raw:unknown):raw is Battle {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
  const b=raw as Battle;
  const known=verified.get(b);
  if(known)return matches(b,known);
  // At most four decisions, four accusations and one deal per hand,
  // plus the three inventory actions across the entire challenge.
  if(!b.initial || !Array.isArray(b.history) || !Number.isSafeInteger(b.hand) ||
    b.hand<1 || b.hand>b.history.length+1 || b.history.length>b.hand*9+3)return false;
  try {
    const {nerve,pokerFace,items}=b.initial;
    const replay=startBattle(b.seed,b.foe,nerve,pokerFace,items);
    for(const action of b.history){
      if(!actions(replay).includes(action))return false;
      replay.history.push(action);
      advance(replay,action);
    }
    if(!matches(b,replay))return false;
    verified.set(b,replay);
    return true;
  } catch {
    return false;
  }
}

function prompt(b:Battle,name:string,toCall:number){
  const result=b.last;
  if(!result){
    if(!b.decision)return 'You need '+ante+' Nerve to ante. Drink a spritzer or concede.';
    const note=b.falseCall?'Empty sleeve. You lost '+cfg.palm.falseCall+' Nerve. ':'';
    if(!toCall)return note+name+' checks. Your move.';
    return note+name+' raises. Call '+toCall+' Nerve to stay in.';
  }
  if(result.reason==='exhausted')return 'Too little Nerve for the '+ante+'-point ante.';
  if(result.reason==='falseCall')return 'Empty sleeve. You lost '+result.damage+' Nerve.';
  if(result.reason==='caught')return 'Caught in the act. Lefty forfeits the hand and loses '+result.damage+' Nerve.';
  if(result.winner==='tie')return 'Split pot. You each take back '+b.stake+' Nerve.';
  const won=result.winner==='player';
  const verb=result.reason==='fold'?(won?name+' folds.':'You fold.'):(won?'You win the hand.':name+' wins the hand.');
  const bonus=result.cancelled?' Lucky yuzu blocks '+result.bonus+'.':'';
  return verb+' '+(won?name+' loses':'You lose')+' '+result.damage+' Nerve.'+bonus;
}
function holding(b:Battle){
  if(!b.hole.length)return 'No cards dealt';
  if(b.board.length)return highName(bestHigh([...b.hole,...b.board]));
  const first=b.hole[0]!,second=b.hole[1]!;
  if(first%13===second%13)return 'Pocket pair';
  return Math.floor(first/13)===Math.floor(second/13)?'Suited cards':'High card';
}

/** No seed, opponent model or private deck data goes to the renderer.
 * The optional helper samples a fresh unknown opponent from the guest's
 * own point of view. Its stream cannot affect a future hand. */
export function battleView(b:Battle,assist=false):BattleView {
  const {foe,nerve,enemyNerve,pokerFace,hand,street,stake,enemyStake,cigar,yuzu,falseCall}=b;
  const style=actor(foe),tell=b.decision?.tell??false;
  const toCall=b.decision?Math.min(nerve,enemyStake)-stake:0;
  const view:BattleView={
    foe,nerve,enemyNerve,pokerFace,hand,street,stake,enemyStake,cigar,yuzu,falseCall,items:{...b.items},
    actions:actions(b),hole:b.hole.map(cardGlyph),board:b.board.map(cardGlyph),
    enemy:b.last?.reason==='showdown'?b.enemy.map(cardGlyph):[],
    pot:stake+enemyStake,toCall,bluffChance:bluffChance(b),
    tell,tellText:tell?cfg.gesture[foe]:'',move:b.decision?.move??'check',
    prompt:prompt(b,style.displayName,toCall),handName:holding(b),foeName:style.displayName,
    maxEnemyNerve:style.nerve!,exhausted:b.hole.length===0,
  };
  if(b.last)view.last={...b.last};
  if(b.outcome)view.outcome=b.outcome;
  if(assist&&b.decision)view.strength=estimate({hole:b.hole,board:b.board},streetRng(b).fork('helper'));
  return view;
}
