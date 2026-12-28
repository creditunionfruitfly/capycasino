import score from '../../audio/cues.json' with { type: 'json' };
import { contactCaption } from './station-foley.ts';
import type { Cue } from './music.ts';

export type DebtMode = 'floor' | 'approach' | 'battle' | 'ending' | 'quiet';
export const duel = score.cues.find(c => c.id === 'poker_battle')!;
export const ending = score.cues.find(c => c.id === 'kill_screen')!;
const layers = score.layers as Array<{ id: string; variants?: Record<string, Cue> }>;
const parts = layers.find(layer => layer.id === 'debt_red')!.variants!;
const arrangements = new WeakMap<Cue, Cue>();

/** Follow the room's changes even when Heat substitutes its minor arrangement.
 * A gain change never invalidates the current loop or its next downbeat. */
export function debtArrangement(base: Cue, lead: Cue) {
  const motif = parts[base.id];
  if (base.trigger !== 'zone' || !motif) return lead;
  const cue = arrangements.get(lead) ?? { ...lead, motif };
  arrangements.set(lead, cue);
  return cue;
}

export function debtLevel(tier: number, progress: number, mode: DebtMode) {
  if (!(tier > 0) || (mode !== 'floor' && mode !== 'approach')) return 0;
  const near = Math.max(0, Math.min(1, progress || 0));
  return .18 + .09 * (Math.min(3, tier) - 1) + .46 * near + (mode === 'approach' ? .15 : 0);
}

const button = (id: string) => score.stingers.find(c => c.id === 'battle_' + id)!;
export const battleStings = { start: button('start'), won: button('won'), lost: button('lost') };
export const battleCards = { card: 'card-pitch', reveal: 'card-flip' } as const;
const captions = { approach: '[enforcer approaching]', item: '[a pocket clasp clicks open]' };
export type DebtSound = keyof typeof captions | keyof typeof battleStings | keyof typeof battleCards;
export function debtCaption(sound: DebtSound | 'ending' | 'battle' | 'floor') {
  if (sound === 'ending') return ending.caption;
  if (sound === 'battle') return duel.caption;
  if (sound === 'floor') return '[a low baritone sax draws closer]';
  if (sound === 'item' || sound === 'approach') return captions[sound];
  if (sound === 'card' || sound === 'reveal') return contactCaption(battleCards[sound]);
  return battleStings[sound].caption;
}
