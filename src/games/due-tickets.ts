import catalog from '../../data/floor-programs.json' with {type:'json'};
import type {StationLedger,WagerCommand} from './station-ledger.ts';
import type {TableProfile} from './station-types.ts';

// The scene tick can retry until the existing serialized wager transaction commits.
export function nextDueTicket(wagers:StationLedger,ticks:number):{command:WagerCommand;profile:TableProfile}|undefined {
  for (const [station,state] of Object.entries(wagers)) {
    if(station.startsWith('npc-'))continue;
    const r=state.round;
    if(!r||r.grossCents!==undefined||!r.actions.includes('Redeem')||typeof r.privateState.dueTick!=='number'||r.privateState.dueTick>ticks)continue;
    const profile=catalog.profiles[r.profileId as keyof typeof catalog.profiles];
    if(!profile || !['keno','sportsbook-and-racebook'].includes(profile.gameId))continue;
    return {command:{station,profileId:r.profileId,sequence:state.sequence,step:r.step,action:'Redeem',bet:r.bet,stakeCents:r.stakeCents},
      profile:{...profile,id:r.profileId}};
  }
}
