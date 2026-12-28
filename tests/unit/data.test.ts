import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import games from '../../data/games.json' with { type: 'json' };
import cast from '../../data/cast.json' with { type: 'json' };
import jobs from '../../data/jobs.json' with { type: 'json' };
import heat from '../../data/heat.json' with { type: 'json' };
import debt from '../../data/debt.json' with { type: 'json' };
import flags from '../../data/flags.json' with { type: 'json' };

it('gives each record a unique id within its registry', () => {
  for (const records of [games.games, cast.cast, jobs.jobs, flags.flags]) {
    expect(new Set(records.map(record => record.id)).size).toBe(records.length);
  }
});

it('enables the posted floor games and sets valid limits and edges', () => {
  const offered = games.games.map(game => game.flag);
  expect(new Set(offered).size).toBe(26);
  const enabled = flags.flags.filter(flag => flag.enabled).map(flag => flag.id).sort();
  const labor=['griddle-stack','bento-by-bike','mop-sweep','stem-trim',
    'parcel-post','sock-hop','shelf-shuffle','seedling-squad'];
  expect(jobs.jobs.map(job=>job.id)).toEqual(labor);
  expect(jobs.jobs.every(job=>job.status==='playable')).toBe(true);
  expect(enabled).toEqual([...offered,'audio','floor','resort-cast','cash-out','heat','debt','battle','vip','labor',...labor].sort());
  for (const { limits, targetEdge } of games.games) {
    expect(limits.min).toBeGreaterThan(0);
    expect(limits.max).toBeGreaterThanOrEqual(limits.min);
    if (targetEdge !== null) {
      expect(targetEdge).toBeGreaterThanOrEqual(0);
      expect(targetEdge).toBeLessThanOrEqual(0.3);
    }
  }
});

it('increases Heat thresholds and decreases wages from S to D', () => {
  const { noticed, watched, backedOff, surround } = heat.thresholds;
  expect(noticed < watched && watched < backedOff && backedOff < surround).toBe(true);
  const { S, A, B, C, D } = jobs.wages;
  expect(S > A && A > B && B > C && C > D && D > 0).toBe(true);
});

it('keeps the public Heat thresholds and signal values in sync with the active rules', () => {
  const section = readFileSync('README.md', 'utf8').split('\n## Heat spec\n')[1]?.split('\n## Debt spec\n')[0];
  const reference = section?.match(/```json\n([\s\S]+?)\n```/)?.[1];
  expect(reference).toBeDefined();
  expect(heat).toEqual(JSON.parse(reference!));
});

it('keeps the debt contract in sync with the specification', () => {
  const section = readFileSync('README.md', 'utf8').split('\n## Debt spec\n')[1];
  const reference = section?.match(/```json\n([\s\S]+?)\n```/)?.[1];
  expect(reference).toBeDefined();
  expect(debt).toEqual(JSON.parse(reference!));
});
