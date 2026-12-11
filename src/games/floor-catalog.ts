import catalog from '../../data/floor-programs.json' with {type:'json'};
import {machineAdapter} from './machines.ts';
import {pokerRoomAdapter} from './poker-room.ts';
import {ticketAdapter} from './tickets.ts';
import {crapsAdapter,crapsBets} from './floor-craps.ts';
import {wheelAdapter,diceWheelBets} from './floor-wheels.ts';
import type {StationLedger} from './station-ledger.ts';
import type {GameAdapter,TableProfile} from './station-types.ts';
export interface ResolvedProfile extends TableProfile {
  id:string;version:number;rules:string;

  entryCents?:number;
}
const profiles=new Map<string,ResolvedProfile>();
for(const [id,table] of Object.entries(catalog.profiles)){
  const p:ResolvedProfile={...table,id,version:catalog.version};
  p.bets=['craps','crapless-craps'].includes(p.gameId)?crapsBets(p):diceWheelBets(p);
  profiles.set(id,p);
}
export const resolveProfile=(id:string)=>profiles.get(id);
export function adapterFor(p:TableProfile):GameAdapter|undefined {
  const game=p.gameId;
  if(game.startsWith('roulette-')||game==='big-six'||game==='sic-bo')return wheelAdapter;
  if(game==='craps'||game==='crapless-craps')return crapsAdapter;
  if(game==='poker-room')return pokerRoomAdapter;
  if(game==='keno'||game==='sportsbook-and-racebook')return ticketAdapter;
  if(['video-slots-and-steppers','must-hit-by-progressive','persistence-slot','video-poker'].includes(game))return machineAdapter;
}
type StationKey={id:string;label:string};
const stations:Record<string,string[]>=catalog.stations,banks:Record<string,string[]>=catalog.banks;
export function stationPrograms(station:StationKey):string[] {
  if(stations[station.id])return stations[station.id]!;
  const bank=banks[station.label],i=Number(station.id.split('-').at(-1));
  return bank && Number.isInteger(i)?[bank[i%bank.length]!]:[];
}
export function profileForStation(station:StationKey,ticks:number,wagers:StationLedger,requested?:string) {
  const round=wagers[station.id]?.round;
  if(round && round.grossCents===undefined)return resolveProfile(round.profileId);
  const options=stationPrograms(station);
  const selected=requested && options.includes(requested)?requested:options[Math.floor(ticks/catalog.rotationTicks)%options.length];
  return selected?resolveProfile(selected):undefined;
}
