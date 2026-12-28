import rules from '../../data/battle.json' with {type:'json'};

export type Enforcer=keyof typeof rules.gesture;
export const enforcers=Object.keys(rules.gesture) as Enforcer[];
export interface BattleItems { spritzer:number; cigar:number; yuzu:number }
export type BattleAction='check'|'call'|'raise10'|'raise20'|'bluff'|'fold'|'callIt'|keyof BattleItems|'next';
export type Street='preflop'|'flop'|'turn'|'river';
export type Move='check'|'raise10'|'raise20';
export interface BattleResult {
  reason:'showdown'|'fold'|'caught'|'falseCall'|'exhausted';
  winner:'player'|'foe'|'tie';
  pot:number;
  /** Damage includes the bonus unless cancelled. Nerve stops at zero. */
  damage:number;
  bonus:number;
  cancelled:boolean;
  playerHand?:string;
  enemyHand?:string;
}
interface Status {
  foe:Enforcer;
  nerve:number;
  enemyNerve:number;
  pokerFace:number;
  items:BattleItems;
  hand:number;
  street:Street;
  stake:number;
  enemyStake:number;
  cigar:boolean;
  yuzu:boolean;
  falseCall:boolean;
  last?:BattleResult;
  outcome?:'win'|'loss';
}
export interface Decision {
  move:Move;
  tell:boolean;
  calls10:boolean;
  calls20:boolean;
}
/** Save the actual announced decision. An item, pause or reload must never
 * roll another tell, draw, raise or response to a player's raise. */
export interface Battle extends Status {
  seed:string;
  initial:{nerve:number; pokerFace:number; items:BattleItems};
  history:BattleAction[];
  hole:number[];
  enemy:number[];
  board:number[];
  palm?:{hand:number; street:Street; discarded:number};
  decision?:Decision;
}
/** Only this projection belongs on a public screen. Hidden cards, a real
 * palm and all response intentions stay in the engine. */
export interface BattleView extends Status {
  actions:BattleAction[];
  hole:string[];
  board:string[];
  enemy:string[];
  pot:number;
  toCall:number;
  bluffChance:number;
  tell:boolean;
  tellText:string;
  move:Move;
  strength?:number;
  prompt:string;
  handName:string;
  foeName:string;
  maxEnemyNerve:number;
  exhausted:boolean;
}
