import catalog from '../../data/floor-programs.json' with {type:'json'};
import sessions from '../../data/floor-sessions.json' with {type:'json'};
import {dealerGames} from './dealer-games.ts';
import {linkedTableAdapter} from './shared-table.ts';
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
export function rawAdapterFor(p:TableProfile):GameAdapter|undefined {
  const game=p.gameId;
  if(game.startsWith('roulette-')||game==='big-six'||game==='sic-bo')return wheelAdapter;
  if(game==='craps'||game==='crapless-craps')return crapsAdapter;
  if(game==='poker-room')return pokerRoomAdapter;
  if(game==='keno'||game==='sportsbook-and-racebook')return ticketAdapter;
  if(dealerGames[game])return dealerGames[game];
  if(['video-slots-and-steppers','must-hit-by-progressive','persistence-slot','video-poker'].includes(game))return machineAdapter;
}
const sharedSources:Record<string,string>={
  'stadium-roulette':'table-2.3_6.1','euro-roulette':'table-2.3_6.1','american-roulette':'table-2.3_6.1',
  'stadium-baccarat':'table-9.6_3.55','mini-baccarat':'table-9.6_3.55','midi-baccarat':'table-9.6_3.55','ez-baccarat':'table-9.6_3.55',
};
const linked=new Map<string,GameAdapter>();
export function sourceFor(profile:TableProfile){return sharedSources[profile.id??''];}
function sourceProfile(id:string,source:string,tick:number,locked?:string) {
  const choices=stationPrograms({id:source,label:''});
  const scheduled=choices[Math.floor(tick/catalog.rotationTicks)%choices.length]!;
  return resolveProfile(locked??(id.startsWith('stadium-')?scheduled:id))!;
}

/** The posted terminal limits stay local. Payouts and wheel/deck rules come from the shared draw. */
export function stadiumRules(p:ResolvedProfile,ticks:number,wagers:StationLedger,station:string) {
  const source=sourceFor(p);
  if(!source||!p.id.startsWith('stadium-'))return p;
  const round=wagers[station]?.round;
  const pending=round?.profileId===p.id && round.grossCents===undefined?round:undefined;
  const tick=pending?Number(pending.privateState.dueTick)-sessions.linkedDrawTicks:ticks-ticks%sessions.linkedDrawTicks;
  const active=wagers['floor-meters']?.memory['live-table/'+source];
  let locked:string|undefined;
  if(pending){
    const recorded=pending.privateState.sourceProfileId;
    // Earlier tickets carry the source title on the saved public slip.
    locked=typeof recorded==='string'?recorded:stationPrograms({id:source,label:''}).find(id=>
      pending.pieces.some(piece=>piece.kind==='ticket'&&piece.label.startsWith(resolveProfile(id)!.title+' · draw ')));
  }
  if(!locked && active && typeof active==='object' && !Array.isArray(active) &&
    active.dueTick===tick+sessions.linkedDrawTicks && typeof active.profileId==='string')locked=active.profileId;
  return sourceProfile(p.id,source,tick,locked);
}
export function adapterFor(p:TableProfile) {
  const id=p.id??'',source=sourceFor(p);
  if(!source)return rawAdapterFor(p);
  let adapter=linked.get(id);
  if(!adapter){
    adapter=linkedTableAdapter(source,(tick,locked)=>{
      const profile=sourceProfile(id,source,tick,locked);
      return {profile,adapter:rawAdapterFor(profile)!};
    });
    linked.set(id,adapter);
  }
  return adapter;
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
  const active=wagers['floor-meters']?.memory['live-table/'+station.id];
  if(typeof active==='object'&&active && !Array.isArray(active) && typeof active.dueTick==='number' &&
    active.dueTick>ticks && typeof active.profileId==='string')return resolveProfile(active.profileId);
  const options=stationPrograms(station);
  const selected=requested && options.includes(requested)?requested:options[Math.floor(ticks/catalog.rotationTicks)%options.length];
  return selected?resolveProfile(selected):undefined;
}
