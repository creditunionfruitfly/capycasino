import { createRng } from '../core/rng.ts';
import {keepFlash,readFlash} from '../heat/flash.ts';
import {newShoe, recordCards, shoeRead, type CardPolicy} from '../heat/shoes.ts';
import type { GameAdapter, SpotStake, StationRound, StationState, TableProfile } from './station-types.ts';

export type StationLedger = Record<string, StationState>;
export interface WagerCommand {
  station: string;
  profileId: string;
  sequence: number;
  step: number;
  action?: string;
  selection?: string[];
  spots?: SpotStake[];
  sideBets?: Record<string,number>;
  bet: string;
  stakeCents: number;
}
export const cents = (n:unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const record = (v:unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const strings = (v:unknown): v is string[] => Array.isArray(v) && v.every(s => typeof s === 'string');
const kind = new Set(['card','die','pocket','wheel','reel','ball','ticket','chips','message']);
const stationId = (id:string) => /^[a-z][a-z0-9._-]{0,95}$/.test(id) && !Object.hasOwn(Object.prototype,id);
function validSpots(spots:unknown,total:number):spots is SpotStake[] {
  if(!Array.isArray(spots) || !spots.length)return false;
  const names=new Set<string>();
  let sum=0;
  for(const spot of spots){
    if(!record(spot)||typeof spot.bet!=='string'||!spot.bet||names.has(spot.bet)||!cents(spot.stakeCents)||spot.stakeCents===0)return false;
    names.add(spot.bet);sum+=spot.stakeCents;
  }
  return cents(sum)&&sum===total;
}
function placedSpots(previous:StationRound|undefined, additions:SpotStake[]) {
  const amounts=new Map<string,number>();
  if(previous){
    // Older rolls may have several already-resolved contracts without a saved breakdown.
    const fallback=previous.step>0 && previous.privateState.unit!==previous.stakeCents?'Earlier wagers':previous.bet;
    for(const s of previous.spots??[{bet:fallback,stakeCents:previous.stakeCents}])amounts.set(s.bet,s.stakeCents);
  }
  for(const s of additions)amounts.set(s.bet,(amounts.get(s.bet)??0)+s.stakeCents);
  return Array.from(amounts,([bet,stakeCents])=>({bet,stakeCents}));
}
export function validLedger(value:unknown): value is StationLedger {
  if (!record(value)) return false;
  return Object.entries(value).every(([id,s]) => {
    if (!stationId(id) || !record(s) || !cents(s.sequence) || !record(s.memory)) return false;
    const r=s.round;
    if (!r) return s.sequence === 0 && r === undefined;
    return record(r) && typeof r.profileId === 'string' && typeof r.bet === 'string'
      && cents(r.id) && r.id === s.sequence && r.id > 0 && cents(r.stakeCents) && r.stakeCents > 0
      && (r.spots===undefined || validSpots(r.spots,r.stakeCents))
      && (r.profileVersion === undefined || cents(r.profileVersion) && r.profileVersion > 0) && cents(r.step) && strings(r.actions) && record(r.privateState)
      && (r.grossCents === undefined ? r.actions.length > 0 : cents(r.grossCents) && !r.actions.length)
      && Array.isArray(r.pieces) && r.pieces.every(p => record(p) && kind.has(String(p.kind))
        && typeof p.label === 'string' && typeof p.value === 'string' && (p.values === undefined || strings(p.values)));
  });
}

export function stationRng(seed:string,station:string,id:number,step:number) {
  return createRng(seed).fork('station:'+station).fork('round:'+id).fork('step:'+step);
}

/** All variables used for the draw, reservation and award change in a single save revision. */
export function wagerTransition(seed:string, balanceCents:number, ledger:StationLedger, cmd:WagerCommand,
  profile:TableProfile, adapter:GameAdapter, tick=0, policy?:CardPolicy) {
  if (!stationId(cmd.station) || cmd.station === 'floor-meters') throw Error('Unknown station.');
  if (profile.id && profile.id !== cmd.profileId) throw Error('The posted rules changed.');
  const station: StationState = ledger[cmd.station] ?? {sequence:0,memory:{}};
  const previous = station.round;
  if (cmd.sequence !== station.sequence || cmd.step !== (previous?.step ?? 0)) throw Error('This round has already changed.');
  const decision = cmd.action !== undefined;
  const pending = previous && previous.grossCents === undefined;
  if (decision && (!pending || previous.profileId !== cmd.profileId || (previous.profileVersion ?? 1) !== (profile.version ?? 1) || !previous.actions.includes(cmd.action!) || !adapter.act))
    throw Error('That decision is unavailable.');
  if(!decision && pending)throw Error('Finish the current round first.');
  if(cmd.spots!==undefined){
    const allowed=adapter.spotBets?.(profile,station);
    const continuing=decision && cmd.action==='Roll' && (profile.gameId==='craps'||profile.gameId==='crapless-craps');
    if(!allowed || (decision&&!continuing) || !validSpots(cmd.spots,cmd.stakeCents) || cmd.bet!==cmd.spots[0]!.bet ||
      cmd.stakeCents>profile.maxCents || cmd.spots.some(s=>!allowed.includes(s.bet)||s.stakeCents<profile.minCents||
        s.stakeCents>profile.maxCents||(s.stakeCents-profile.minCents)%profile.stepCents!==0))throw Error('Choose legal spots and stakes.');
  }
  if (!decision && cmd.spots===undefined && (!profile.bets.includes(cmd.bet) || (profile.sideBets && Object.hasOwn(profile.sideBets,cmd.bet)) || !cents(cmd.stakeCents) || cmd.stakeCents < profile.minCents
    || cmd.stakeCents > profile.maxCents || (cmd.stakeCents-profile.minCents)%profile.stepCents !== 0)) throw Error('Choose a legal wager.');
  const id = decision ? previous!.id : station.sequence+1;
  const step = decision ? previous!.step+1 : 0;
  const reserve = decision && !cmd.spots ? 0 : cmd.stakeCents;
  if (reserve > balanceCents) throw Error('Insufficient CB$.');
  const rng = stationRng(seed,cmd.station,id,step);
  // Adapters may update private shoe or meter arrays. Their work stays isolated until the save succeeds.
  const working = structuredClone(station);
  if(policy && !decision && !cmd.station.startsWith('npc-')){
    if(shoeRead(ledger,cmd.station,profile,tick,policy)?.locked)throw Error('Wait for the dealer to finish this hand.');
    working.cardPolicy=policy;
    if(newShoe(profile,working.memory,policy))delete working.memory.shoe;
  }
  if (cmd.sideBets && Object.keys(cmd.sideBets).length) {
    const invalid=Object.entries(cmd.sideBets).some(([name,v])=>{
      const limit=profile.sideBets?.[name];
      return !limit || !Object.hasOwn(profile.sideBets!,name) || name===cmd.bet || !cents(v) || v<limit.minCents ||
        v>limit.maxCents || (v-limit.minCents)%limit.stepCents!==0;
    });
    if (decision || invalid) throw Error('Choose a legal side wager.');
    working.sideBets={...cmd.sideBets};
  }
  working.spots=cmd.spots?.map(s=>({...s}));
  working.tick = tick; working.runSeed = seed; working.selection = cmd.selection?.slice();
  working.shared = structuredClone(ledger['floor-meters']?.memory ?? {});
  const result = decision ? readFlash(profile,working.round!,cmd.action!)??adapter.act!(profile,working.round!,cmd.action!,rng,working)
    : adapter.start(profile,cmd.bet,reserve,rng,working);
  keepFlash(profile,result,rng,!!working.cardPolicy?.careless,previous,cmd.action);
  const extra = result.extraStakeCents ?? 0;
  if (!cents(extra) || reserve + extra > balanceCents) throw Error('Insufficient CB$.');
  const gross = result.grossCents;
  const stake = (decision ? previous!.stakeCents : 0) + reserve + extra;
  if (!cents(stake) || (gross !== undefined && !cents(gross))) throw Error('Invalid return.');
  const next = balanceCents-reserve-extra+(gross ?? 0);
  if (!cents(next)) throw Error('Balance exceeds the supported limit.');
  const round: StationRound = {id,step,profileId:cmd.profileId,profileVersion:profile.version ?? 1,bet:decision?previous!.bet:cmd.bet,stakeCents:stake,
    ...(cmd.spots?{spots:placedSpots(decision?previous:undefined,cmd.spots)}:decision&&previous!.spots?{spots:previous!.spots}:{}),
    pieces:result.pieces,actions:result.actions ?? [],privateState:result.privateState ?? {},
    ...(gross === undefined ? {} : {grossCents:gross})};
  const updated = {sequence:id,memory:result.state ?? working.memory,round};
  recordCards(profile,updated.memory,round.pieces,decision?previous!.pieces:undefined);
  if (!validLedger({[cmd.station]:updated})) throw Error('Invalid game state.');
  const wagers = {...ledger,[cmd.station]:updated};
  if (result.shared) wagers['floor-meters'] = {sequence:0,memory:result.shared};
  return {balanceCents:next,wagers,round};
}
