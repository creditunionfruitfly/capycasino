import {expect,it} from 'vitest';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import layout from '../../public/assets/art/resort/layout.json' with {type:'json'};
import {profileForStation,stationPrograms} from '../../src/games/floor-catalog.ts';
import {standingStations} from '../../src/floor/standing-stations.ts';
import {directoryMatches} from '../../src/floor/game-directory.ts';
import {programEntries} from '../../src/floor/station-play.ts';
import type {Station} from '../../src/floor/resort-seating.ts';
import {seatPaths,type Point} from '../../src/floor/seat-path.ts';
import type {Layout} from '../../src/floor/navigation.ts';
import type {StationLedger} from '../../src/games/station-ledger.ts';

it('maps every profile to an existing chair, terminal, booth or reachable standing rail',()=>{
  const all=[...layout.stations,...standingStations],ids=new Set(all.flatMap(stationPrograms));
  expect([...ids].sort()).toEqual(Object.keys(catalog.profiles).sort());
  const floor={...layout,colliders:[...layout.colliders,...layout.castColliders]} as unknown as Layout;
  const paths=seatPaths(floor);
  for(const s of standingStations)for(const seat of s.seats)expect(paths.route(layout.spawn as Point,seat.exit)).toBeTruthy();
});
it('finds every directory title and family including accented names, abbreviations and locations',()=>{
  const stations=[...layout.stations,...standingStations] as Station[];
  const entries=programEntries(stations,{},0,()=>true,layout.spawn as Point);
  const find=(query:string)=>directoryMatches(entries,query).map(e=>e.profile.id);
  expect(find('')).toHaveLength(Object.keys(catalog.profiles).length);
  for (const {profile} of entries) {
    expect(find(profile.title)).toContain(profile.id);
    expect(find(profile.gameId)).toContain(profile.id);
  }
  expect(find('  Prive  ')).toEqual(['salon-prive']);
  expect(find('HORSE')).toEqual(['horse']);
  expect(find('holdem')).toEqual(['hot-spring-holdem','holdem']);
  expect(find('west wing poker')).toHaveLength(3);
  expect(find('east wing poker')).toEqual([]);
  expect(find('VIP blackjack')).toHaveLength(2);
});
it('pins a decision to its versioned table while vacant tables rotate normally',()=>{
  const table={id:'table-2.3_6.1',label:'Roulette'},scheduled=catalog.rotationTicks;
  const wagers:StationLedger={[table.id]:{sequence:1,memory:{},round:{id:1,profileId:'euro-roulette',profileVersion:1,step:0,
    stakeCents:500,bet:'Red',actions:['Reveal'],privateState:{},pieces:[]}}};
  expect(profileForStation(table,scheduled,{},undefined)?.id).toBe('american-roulette');
  expect(profileForStation(table,scheduled,wagers,'american-roulette')?.id).toBe('euro-roulette');
});
