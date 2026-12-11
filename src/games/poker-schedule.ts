import room from '../../data/poker-room.json' with {type:'json'};

interface Schedule {periodTicks:number;offsetTicks:number}
const schedule:Partial<Record<string,Schedule>>=room.tournamentSchedule;
export const pokerEventKey=(profileId:string)=>'pokerEvent/'+profileId;

/** The next unclaimed advertised start at or after this active-play tick. Event numbering starts at one. */
export function nextPokerEvent(profileId:string,tick:number,lastEvent=0) {
  if(!Number.isSafeInteger(lastEvent)||lastEvent<0||lastEvent===Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(tick)||tick<0)throw Error('Invalid poker event clock.');
  const cadence=schedule[profileId];
  if(!cadence)return profileId==='sit-and-go'?{number:lastEvent+1,tick}:undefined;
  const {periodTicks,offsetTicks}=cadence;
  if(!Number.isSafeInteger(periodTicks)||periodTicks<=0||!Number.isSafeInteger(offsetTicks)||offsetTicks<0||offsetTicks>=periodTicks)
    throw Error('Invalid advertised tournament schedule.');
  const index=Math.max(lastEvent,Math.ceil((tick-offsetTicks)/periodTicks),0);
  const start=offsetTicks+index*periodTicks;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(index+1))throw Error('Tournament schedule exceeds the supported clock.');
  return {number:index+1,tick:start};
}
export function pokerStartLabel(tick:number) {
  const minute=Math.floor(tick/(30*60));
  return 'Day '+(Math.floor(minute/1440)+1)+' '+String(Math.floor(minute/60)%24).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
}
