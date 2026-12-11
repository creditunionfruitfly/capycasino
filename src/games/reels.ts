import rules from '../../data/machine-rules.json' with {type:'json'};
import type { Rng } from '../core/rng.ts';
import type { GameAdapter, JsonObject, Piece } from './station-types.ts';

export const machineTitles = rules.titles;
export type Title = typeof machineTitles[keyof typeof machineTitles];
const {meters, paylines} = rules;

// Rejection keeps very rare jackpot thresholds exact on the RNG's 32-bit grid.
function below(rng:Rng, bound:number) {
  const range = 0x100000000, limit = range - range % bound;
  let raw:number;
  do { raw = Math.floor(rng.next()*range); } while (raw >= limit);
  return raw % bound;
}

export function spinReels(title:Title, rng:Rng) {
  return title.strips.map(strip => below(rng,strip.length));
}
export function reelWindow(strip:number[], stop:number) {
  return [strip[(stop+strip.length-1)%strip.length]!,strip[stop]!,strip[(stop+1)%strip.length]!];
}

export function lineAwards(title:Title, windows:number[][], stake:number) {
  const count = windows.length===3 ? 1 : paylines.length;
  const wins:{line:number; cents:number}[] = [];
  for (let line=0; line<count; line++) {
    const route = paylines[line]!;
    const unit = Math.floor(stake/count)+Number(line < stake%count);
    let pay = 0;
    // A five-reel title shares its middle reel between the two groups.
    for (const start of count===1 ? [0] : [0,windows.length-3]) {
      const symbol = windows[start]![route[start]!]!;
      if (symbol === windows[start+1]![route[start+1]!] && symbol === windows[start+2]![route[start+2]!]) {
        pay += title.triplePays[symbol]!*unit;
      }
    }
    if (pay) wins.push({line:line+1,cents:pay});
  }
  return wins;
}

function numberAt(state:JsonObject, key:string, initial=0) {
  const value = state[key] ?? initial;
  if (typeof value!=='number' || !Number.isSafeInteger(value) || value<0) throw Error('Invalid saved meter '+key);
  return value;
}
function message(label:string, value:string):Piece { return {kind:'message',label,value}; }
const cash=(cents:number) => 'CB$ '+(cents/100).toFixed(2);

// Carry fractions of a cent between wagers. Bet size and tab boundaries cannot discard them.
function contribution(shared:JsonObject, key:string, stake:number, bps:number) {
  const fraction = key+'Fraction';
  const units = numberAt(shared,fraction) + stake*bps;
  shared[fraction] = units%10000;
  return Math.floor(units/10000);
}

export function updateMeters(id:string,title:Title,stake:number,rng:Rng,memory:JsonObject,shared:JsonObject) {
  const pieces:Piece[]=[];
  let award=0;
  let grand=numberAt(shared,'grandCents',meters.grandResetCents)+contribution(shared,'grand',stake,title.grandContributionBps);
  if (below(rng,meters.grandTicketRange) < stake*title.grandTicketsPerCent) {
    pieces.push(message('Grand Capybara jackpot',cash(grand)));
    award+=grand; grand=meters.grandResetCents;
  }
  shared.grandCents=grand;
  pieces.push(message('Grand Capybara meter',cash(grand)));
  if (id==='lily-pad-link') {
    for (const key of ['minor','major'] as const) {
      const config=meters[key], pick=()=>config.minIncrement+below(rng,config.maxIncrement-config.minIncrement+1);
      const thresholdKey=key+'Threshold';
      let threshold=shared[thresholdKey]===undefined ? pick() : numberAt(shared,thresholdKey);
      let increment=numberAt(shared,key)+contribution(shared,key,stake,config.contributionBps);
      if (increment>=threshold) {
        const hit=config.resetCents+threshold;
        award+=hit; pieces.push(message('Lily '+key+' jackpot',cash(hit)));
        increment-=threshold; threshold=pick();
      }
      shared[key]=increment; shared[thresholdKey]=threshold;
      pieces.push(message('Lily '+key+' meter',cash(config.resetCents+increment)));
    }
  }
  if (id==='yuzu-collector') {
    const fruit=meters.collector;
    const collected=Math.floor(stake/fruit.fruitCostCents)+Number(below(rng,fruit.fruitCostCents)<stake%fruit.fruitCostCents);
    const total=numberAt(memory,'fruit')+collected;
    memory.fruit=total%fruit.trigger;
    const bonus=Math.floor(total/fruit.trigger)*fruit.bonusCents;
    award+=bonus;
    if (bonus) pieces.push(message('Yuzu harvest',cash(bonus)));
    pieces.push(message('Orchard',collected+' collected · '+memory.fruit+' / '+fruit.trigger));
  }
  return {award,pieces};
}

export const reelAdapter:GameAdapter = {
  start(profile,_bet,stake,rng,station) {
    const id=profile.id ?? '', title=machineTitles[id as keyof typeof machineTitles];
    if (!title) throw Error('Unknown reel title');
    const pieces:Piece[]=[];
    let spins=1, gross=0;
    for (let spin=0; spin<spins; spin++) {
      const stops=spinReels(title,rng), windows=title.strips.map((strip,i)=>reelWindow(strip,stops[i]!));
      if (spin===0 && stops[0]===0) spins+=title.freeSpins;
      if (spin>0) pieces.push(message('Free spin',spin+' of '+(spins-1)));
      for (const [i,window] of windows.entries()) {
        const names=window.map(s=>title.symbols[s]!);
        pieces.push({kind:'reel',label:'Reel '+(i+1),value:names[1]!,values:[...names,String(stops[i])]});
      }
      for (const win of lineAwards(title,windows,stake)) {
        pieces.push(message('Line '+win.line,cash(win.cents)));
        gross+=win.cents;
      }
    }
    const state={...station.memory}, shared={...station.shared};
    const meters=updateMeters(id,title,stake,rng,state,shared);
    return {pieces:[...pieces,...meters.pieces],grossCents:gross+meters.award,state,shared};
  },
};
