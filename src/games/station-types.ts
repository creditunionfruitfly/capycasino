import type { Rng } from '../core/rng.ts';
import type { CardPolicy } from '../heat/shoes.ts';

export type Json = string | number | boolean | null | JsonObject | Json[];
export interface JsonObject { [key: string]: Json }
export interface TableProfile {
  id?: string;
  version?: number;
  gameId: string;
  sideBets?:Record<string,{minCents:number;maxCents:number;stepCents:number}>;
  title: string;
  minCents: number;
  maxCents: number;
  stepCents: number;
  bets: string[];
  decisions: string[];
}
export interface Piece {
  kind: 'card'|'die'|'pocket'|'wheel'|'reel'|'ball'|'ticket'|'chips'|'message';
  label: string;
  value: string;
  values?: string[];
}
export interface SpotStake {
  bet: string;
  stakeCents: number;
}
export interface GameStep {
  pieces: Piece[];
  grossCents?: number;
  extraStakeCents?: number;
  actions?: string[];
  privateState?: JsonObject;
  state?: JsonObject;
  shared?: JsonObject;
}
export interface StationRound {
  id: number;
  profileId: string;
  profileVersion?: number;
  bet: string;
  stakeCents: number;
  spots?: SpotStake[];
  step: number;
  pieces: Piece[];
  actions: string[];
  privateState: JsonObject;
  grossCents?: number;
}
export interface StationState {
  cardPolicy?: CardPolicy;
  tick?: number;
  runSeed?: string;
  selection?: string[];
  spots?: SpotStake[];
  sideBets?: Record<string, number>;
  sequence: number;
  memory: JsonObject;
  shared?: JsonObject;
  round?: StationRound;
}
export interface GameAdapter {
  spotBets?(profile:TableProfile, station:StationState): readonly string[];
  start(profile:TableProfile, bet:string, stakeCents:number, rng:Rng, state:StationState):GameStep;
  act?(profile:TableProfile, round:StationRound, action:string, rng:Rng, state:StationState):GameStep;
}

export type PublicRound = Omit<StationRound,'privateState'>;
/** Build a detached presentation payload. Shoe order and pending receipts stay with the ledger. */
export function visibleRound(r:PublicRound):PublicRound {
  const {id,profileId,profileVersion,bet,stakeCents,step,grossCents}=r;
  return {id,profileId,profileVersion,bet,stakeCents,step,grossCents,
    ...(r.spots?{spots:r.spots.map(spot=>({...spot}))}:{}),
    pieces:r.pieces.map(p=>({...p,...(p.values?{values:[...p.values]}:{})})),actions:[...r.actions]};
}
