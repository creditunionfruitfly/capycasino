import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Station } from '../../src/floor/resort-seating.ts';
import { previewFor } from '../../src/floor/table-preview.ts';

it('maps every authored table to its public example and excludes cabinets and booths', () => {
  const asset = new URL('../../public/assets/art/resort/layout.json',import.meta.url);
  const {stations} = JSON.parse(readFileSync(asset,'utf8')) as {stations: Station[]};
  for (const station of stations) {
    const example = previewFor(station);
    if (station.kind === 'table') expect(example?.title.toUpperCase()).toBe(station.label.toUpperCase());
    else if (station.kind === 'terminal') expect(example?.title).toBe('Electronic Baccarat');
    else expect(example).toBeUndefined();
  }
  for (const label of ['Free Soak Blackjack','Yuzu 21','Lily Pad Baccarat']) {
    expect(previewFor({kind:'table',label})?.title).toBe(label);
  }
});
