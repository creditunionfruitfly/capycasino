import repertoire from '../../data/cast-repertoire.json' with { type: 'json' };
import type { Post } from './staff-schedule.ts';

export const games: Record<string,{mode:string; role:string; actions:string[]}> = repertoire.games;
export const roles: Record<string,string[]> = repertoire.roles;
/** The caller supplies only choreography after its backend has decided a result. */
export interface CastCue { station: string; game: string; action: string; tick: number; actor?:string; target?:[number,number,number] }
export function acceptsCue(cue: CastCue, post: Pick<Post,'id'|'gameIds'>) {
  return Number.isSafeInteger(cue.tick) && cue.tick>=0 && cue.station===post.id && post.gameIds.includes(cue.game) &&
    !!games[cue.game]?.actions.includes(cue.action);
}

/** Seek the same presentation clip for a live game cue or a rehearsal replay. */
export function sampleCue(cue:CastCue,post:Post,pose:{actor:string;station?:string;action:string;time:number},tick:number,duration:number) {
  if(!acceptsCue(cue,post) || pose.station!==cue.station || (cue.actor && cue.actor!==pose.actor))return false;
  const elapsed=(tick-cue.tick)/30;
  if(elapsed<0||elapsed>=duration)return false;
  pose.action=cue.action;pose.time=elapsed;return true;
}
