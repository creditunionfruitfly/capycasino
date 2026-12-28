import {expect,it} from 'vitest';
import {cardGlyph} from '../../src/games/poker-hands.ts';
import {battleView,enforcers,playBattle,startBattle,validBattle,type Battle,type BattleAction} from '../../src/battle/engine.ts';

const stock={spritzer:1,cigar:1,yuzu:1};
const restore=(b:Battle):Battle=>JSON.parse(JSON.stringify(b));
function choose(b:Battle,action:BattleAction){
  const saved=restore(b);
  expect(validBattle(saved)).toBe(true);
  const next=playBattle(saved,action);
  expect(next).toBeDefined();
  expect(next).toEqual(playBattle(b,action));
  return next!;
}

it('resumes all four announcements exactly and reveals only the showdown hand',()=>{
  for(const foe of enforcers){
    let b=startBattle('slow river',foe,100,.15,stock);
    for(const [street,n] of [['preflop',0],['flop',3],['turn',4],['river',5]] as const){
      const view=battleView(b);
      expect(view.street).toBe(street);
      expect(view.board).toHaveLength(n);
      expect(view.hole).toEqual(b.hole.map(cardGlyph));
      expect(view.enemy).toEqual([]);
      expect(view.foeName.length).toBeGreaterThan(0);
      expect(view.tellText.length>0).toBe(view.tell);
      expect(view.prompt).toContain(view.foeName);
      expect(view.pot).toBe(view.stake+view.enemyStake);
      expect(view.actions[0]).toBe(view.toCall?'call':'check');
      expect(view.strength).toBeUndefined();
      expect(battleView(restore(b))).toEqual(view);
      b=choose(b,view.actions[0]!);
    }
    const shown=battleView(b);
    expect(shown.last?.reason).toBe('showdown');
    expect(shown.last?.playerHand).toBe(shown.handName);
    expect(shown.last?.enemyHand).toBeTruthy();
    expect(shown.enemy).toEqual(b.enemy.map(cardGlyph));
    expect(new Set([...shown.hole,...shown.board,...shown.enemy]).size).toBe(9);
    expect(validBattle(restore(b))).toBe(true);
  }
});

it('keeps the optional helper independent of hidden cards, intent and assist toggles',()=>{
  const b=startBattle('rain check','pinstripe',100,0,stock);
  const view=battleView(b,true),other=restore(b);
  other.enemy=[19,20];
  other.decision!.calls10=!other.decision!.calls10;
  expect(battleView(other,true)).toEqual(view);
  expect(view.strength).toBeGreaterThanOrEqual(0);
  expect(view.strength).toBeLessThanOrEqual(1);
  for(const key of ['seed','decision','initial','history','palm'])expect(view).not.toHaveProperty(key);
  view.items.spritzer=0;
  view.hole.length=0;
  expect(validBattle(b)).toBe(true);
  const folded=choose(b,'fold');
  expect(battleView(folded).enemy).toEqual([]);
  expect(battleView(folded).actions).toEqual(['next']);
  const next=choose(folded,'next');
  expect(next.hand).toBe(2);
  expect(next.last).toBeUndefined();
});

it('restores items, the sleeve and the exact opening without another ante or re-roll',()=>{
  let b=startBattle('ledger','lefty',0,.1,stock);
  expect(battleView(b)).toMatchObject({exhausted:true,pot:0,actions:['spritzer','fold']});
  b=choose(b,'spritzer');
  const offer=structuredClone(b.decision);
  b=choose(choose(b,'cigar'),'yuzu');
  expect(b.decision).toEqual(offer);
  expect(b.stake).toBe(2);
  expect(b.items).toEqual({spritzer:0,cigar:0,yuzu:0});
  expect(playBattle(b,'cigar')).toBeUndefined();
  const reply=choose(b,'callIt');
  if(b.palm){
    expect(reply.last).toMatchObject({reason:'caught',damage:20});
  }else{
    expect(reply.nerve).toBe(10);
    expect(reply.falseCall).toBe(true);
    expect(battleView(reply).toCall).toBeLessThanOrEqual(8);
    expect(playBattle(reply,'callIt')).toBeUndefined();
  }
  expect(validBattle(restore(reply))).toBe(true);
});

it('rejects invalid entries, inserted private cards, changed tells, invented results and illegal actions',()=>{
  const b=startBattle('honest','lefty',90,.15,stock);
  const held=choose(b,'cigar');
  for(const edit of [
    {initial:null},{seed:''},{foe:'dealer'},{street:'river'},{hand:2},{hand:NaN},
    {stake:22},{enemyStake:500},{nerve:91},{enemyNerve:111},{pokerFace:.3},
    {items:stock},{board:[b.hole[0]]},{enemy:[...b.hole]},{outcome:'win'},
    {decision:{...held.decision,tell:!held.decision!.tell}},
    {palm:{hand:99,street:'river',discarded:42}},{last:{reason:'caught'}},
    {history:['cigar','cigar']},{history:['next']},{history:['bogus']},{history:null},
    {initial:{...b.initial,items:{...stock,cigar:2}}},
  ])expect(validBattle({...restore(held),...edit}),JSON.stringify(edit)).toBe(false);
  expect(validBattle(null)).toBe(false);
  expect(validBattle([])).toBe(false);
  expect(validBattle({})).toBe(false);
  expect(()=>startBattle('under','mudslide',-1,0,stock)).toThrow(RangeError);
  expect(()=>startBattle('over','lefty',100,.26,stock)).toThrow(RangeError);
  expect(()=>startBattle('extra','accountant',100,.05,{...stock,cigar:2})).toThrow(RangeError);
  // In-place edits cannot reuse a good object’s validation result.
  const saved=restore(held);
  expect(validBattle(saved)).toBe(true);
  saved.enemy[0]=saved.enemy[1]!;
  expect(validBattle(saved)).toBe(false);
  expect(playBattle(saved,'fold')).toBeUndefined();
  const end=startBattle('short','knuckles',0,0,{...stock,spritzer:0});
  expect(validBattle(restore(end))).toBe(true);
  expect(validBattle({...restore(end),history:['next']})).toBe(false);
});
