import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Walker, type Layout } from '../../src/floor/navigation.ts';
import { seatPaths } from '../../src/floor/seat-path.ts';
import { springStation, type SpringLayout } from '../../src/floor/resort-springs.ts';
import type { Station } from '../../src/floor/resort-seating.ts';
import {standingStations} from '../../src/floor/standing-stations.ts';

it.each([[false,false],[true,false],[true,true]] as const)('reaches every seat exit (cast: %s, auto trot: %s)', (castEnabled,autoTrot) => {
  const asset = new URL('../../public/assets/art/resort/layout.json',import.meta.url);
  const layout = JSON.parse(readFileSync(asset,'utf8')) as Layout & SpringLayout & { stations: Station[] };
  if (castEnabled) {
    layout.colliders.push(...layout.castColliders ?? []);
    layout.stations.push(...(layout.springs ?? []).map(springStation));
  }
  layout.stations.push(...standingStations);
  const aisles = seatPaths(layout);
  for (const station of layout.stations) {
    for (const seat of station.seats) {
      const walker = new Walker(layout);
      const route = aisles.route(layout.spawn,seat.exit);
      expect(route,station.id).toBeDefined();
      for (const waypoint of route!) {
        walker.target = waypoint;
        for (let ticks=0;walker.target && ticks<1500;ticks++) walker.step(0,0,false,1/30,autoTrot);
        expect(Math.hypot(walker.x-waypoint[0],walker.z-waypoint[1]),station.id).toBeLessThan(.011);
      }
      if (station.kind!=='spring') expect(Math.hypot(walker.x-seat.position[0],walker.z-seat.position[1]),station.id).toBeLessThanOrEqual(1.5);
    }
  }
});
