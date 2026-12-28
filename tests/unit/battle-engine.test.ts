import {expect,it} from 'vitest';
import cfg from '../../data/battle.json' with {type:'json'};
import {actions,bluffChance,enforcers,playBattle,showdown,startBattle,
  type Battle,type BattleAction,type Enforcer} from '../../src/battle/engine.ts';

const stocked={cigar:1,spritzer:1,yuzu:1};
const empty={cigar:0,spritzer:0,yuzu:0};
function play(b:Battle,action:BattleAction){
  const next=playBattle(b,action);
  if(!next)throw Error('Rejected '+action+' on '+b.street);
  return next;
}
function opening(foe:Enforcer,condition:(b:Battle)=>boolean){
  for(let i=0;i<500;i++){
    const b=startBattle('cabana'+i,foe,100,0,stocked);
    if(condition(b))return b;
  }
  throw Error('Missing deterministic '+foe+' scenario');
}
const passive=(b:Battle)=>play(b,b.stake===b.enemyStake?'check':'call');

it('reserves both antes, matches the opening once and charges only the folding stake',()=>{
  const b=opening('pinstripe',b=>b.enemyStake>b.stake);
  const copy=structuredClone(b);
  expect(b.stake).toBe(2);
  expect(actions(b)).toContain('call');
  expect(playBattle(b,'check')).toBeUndefined();
  expect(playBattle(b,'next')).toBeUndefined();
  expect(playBattle(b,'spritzer')).toBeUndefined();
  expect(playBattle(b,'callIt')).toBeUndefined();
  const flop=play(b,'call');
  expect(flop).toMatchObject({street:'flop',stake:b.enemyStake,nerve:100});
  const lost=play(flop,'fold');
  expect(lost).toMatchObject({nerve:100-b.enemyStake,enemyNerve:80,
    last:{reason:'fold',winner:'foe',damage:b.enemyStake}});
  expect(actions(lost)).toEqual(['next']);
  const again=play(lost,'next');
  expect(again.hand).toBe(2);
  expect(again.hole).toEqual(play(lost,'next').hole);
  expect(again).toMatchObject({nerve:lost.nerve,stake:2,board:[]});
  expect(b).toEqual(copy);
});

it('prices both raises on top of the current call and resolves an AI fold at its stake',()=>{
  const call=opening('mudslide',b=>b.decision!.calls20);
  for(const action of ['raise10','raise20'] as const){
    const flop=play(call,action);
    expect(flop.stake).toBe(call.enemyStake+(action==='raise10'?10:20));
    expect(flop.street).toBe('flop');
    expect(flop.enemyStake).toBeGreaterThanOrEqual(flop.stake);
  }
  const fold=opening('accountant',b=>!b.decision!.calls20);
  const win=play(fold,'raise20');
  expect(win.enemyNerve).toBe(fold.enemyNerve-fold.enemyStake);
  expect(win.nerve).toBe(100);
  expect(win.last).toMatchObject({reason:'fold',winner:'player',damage:fold.enemyStake});
});

it('prices the bluff from Read and Poker Face, consumes one cigar and never rerolls a failed bluff',()=>{
  expect(enforcers.map(id=>bluffChance(startBattle('read',id,100,0,empty)))).toEqual([.35,.27,.2,.13,.05]);
  const hero=startBattle('face','mudslide',94,.25,stocked);
  const rested=play(hero,'spritzer');
  expect(rested.nerve).toBe(100);
  const puff=play(rested,'cigar');
  expect(bluffChance(puff)).toBe(.85);
  expect(puff.decision).toEqual(hero.decision);
  expect(actions(puff)).not.toContain('cigar');
  expect(play(puff,'bluff').cigar).toBe(false);
  const b=opening('accountant',b=>!b.decision!.calls20&&!play(b,'bluff').last);
  expect(play(b,'bluff')).toMatchObject({street:'flop',stake:b.enemyStake+20,enemyNerve:b.enemyNerve});
  const forced=opening('pinstripe',b=>b.decision!.calls20&&!!play(b,'bluff').last);
  expect(play(forced,'bluff').last).toMatchObject({reason:'fold',winner:'player'});
});

it('runs out a matched short stack and reserves a spritzer before an otherwise impossible ante',()=>{
  const start=startBattle('last sip','knuckles',0,0,stocked);
  expect(start.hole).toEqual([]);
  expect(actions(start)).toEqual(['spritzer','fold']);
  expect(play(start,'fold').outcome).toBe('loss');
  const fresh=play(start,'spritzer');
  expect(fresh.nerve).toBe(20);
  expect(fresh.items.spritzer).toBe(0);
  expect(actions(fresh)).not.toContain('raise20');
  expect(actions(fresh)).not.toContain('bluff');
  const out=startBattle('short','knuckles',1,0,empty);
  expect(out).toMatchObject({outcome:'loss',last:{reason:'exhausted',damage:0}});
  expect(actions(out)).toEqual([]);
  const run=startBattle('short','mudslide',2,0,empty);
  expect(run.board).toHaveLength(5);
  expect(run.last).toMatchObject({reason:'showdown',pot:4});
  expect(run.last!.damage).toBe(run.last!.winner==='tie'?0:4+run.last!.bonus);
});

it('reserves one physical spare for Lefty and exposes neither a second palm nor a free accusation',()=>{
  const b=opening('lefty',b=>!!b.palm);
  expect(b.decision!.tell).toBe(true);
  const honest=startBattle(b.seed,'mudslide',100,0,stocked);
  expect(b.hole).toEqual(honest.hole);
  expect(honest.enemy).toContain(b.palm!.discarded);
  expect(b.enemy).not.toContain(b.palm!.discarded);
  const caught=play(b,'callIt');
  expect(caught).toMatchObject({nerve:100,enemyNerve:90,last:{damage:20,reason:'caught',winner:'player'}});
  expect(play(caught,'next').palm).toEqual(b.palm);
  const feint=opening('lefty',b=>!b.palm&&!!b.decision?.tell);
  const miss=play(feint,'callIt');
  expect(miss.nerve).toBe(90);
  expect(miss.decision).toEqual(feint.decision);
  expect(playBattle(miss,'callIt')).toBeUndefined();
  let run=b,other=honest;
  while(!run.last)run=passive(run);
  while(!other.last)other=passive(other);
  expect(run.board).toEqual(other.board);
  expect(run.enemy).toEqual(b.enemy);
  expect(new Set([...run.hole,...run.board,...run.enemy,run.palm!.discarded]).size).toBe(10);
});

it('awards a best-five pot once, cancels only a harmful bonus and splits exact ties',()=>{
  expect(cfg.bonus).toEqual([0,0,5,10,15,20,30,50,80]);
  const high=[11,12],low=[1,2],board=[8,9,10,13,26];
  expect(showdown(high,low,board,24,true)).toMatchObject({
    playerHand:'Straight flush',winner:'player',bonus:80,damage:104,cancelled:false});
  expect(showdown(low,high,board,24,true)).toMatchObject({
    enemyHand:'Straight flush',winner:'foe',bonus:80,damage:24,cancelled:true});
  expect(showdown([13,27],[14,28],[8,9,10,11,12],44,true)).toMatchObject({
    winner:'tie',bonus:0,damage:0,cancelled:false});
});

it('arms the lucky yuzu until a bonus is due, then applies just the matched pot',()=>{
  function reachRiver(b:Battle){
    while(!b.last)b=passive(b);
    return b;
  }
  const b=opening('mudslide',b=>{
    const result=reachRiver(b).last!;
    return result.winner==='foe'&&result.bonus>0;
  });
  const armed=play(b,'yuzu'),protectedHand=reachRiver(armed),plain=reachRiver(b);
  expect(armed.items.yuzu).toBe(0);
  expect(actions(armed)).not.toContain('yuzu');
  expect(protectedHand.yuzu).toBe(false);
  expect(protectedHand.board).toEqual(plain.board);
  expect(protectedHand.last).toMatchObject({damage:plain.last!.pot,cancelled:true,bonus:plain.last!.bonus});
  expect(protectedHand.nerve).toBe(Math.max(0,100-plain.last!.pot));
  const carry=play(play(armed,'fold'),'next');
  expect(carry.yuzu).toBe(true);
  expect(carry.items.yuzu).toBe(0);
});

it('preserves Nerve, uses fresh hands, awards a single increment per win and caps Poker Face',()=>{
  for(const face of [0,.25]){
    let b=startBattle('regular','mudslide',100,face,stocked);
    // Exercise a complete fight using ordinary decisions until the first win.
    for(let seed=0;seed<100;seed++){
      b=startBattle('regular'+seed,'mudslide',100,face,stocked);
      for(let i=0;i<300&&!b.outcome;i++)b=b.last?play(b,'next'):passive(b);
      if(b.outcome==='win')break;
    }
    expect(b.outcome).toBe('win');
    expect(b.pokerFace).toBe(face===0?.05:.25);
    expect(actions(b)).toEqual([]);
    expect(playBattle(b,'next')).toBeUndefined();
  }
});
