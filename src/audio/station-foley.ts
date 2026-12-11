import contacts from '../../audio/station-contacts.json' with { type: 'json' };
import score from '../../audio/cues.json' with { type: 'json' };

export type StationContact = keyof typeof contacts.clips;
export function isStationContact(value: string): value is StationContact {
  return Object.hasOwn(contacts.clips, value);
}
export function contactCaption(name: StationContact) { return contacts.clips[name].caption; }

/** Offset and duration are in seconds so hardware resampling preserves each contact boundary. */
export function contactClip(name: StationContact) {
  const { startFrame, frames } = contacts.clips[name];
  return { path: contacts.path, offset: startFrame / contacts.sampleRate, duration: frames / contacts.sampleRate };
}

const stingers = new Map(score.stingers.map(cue => [cue.id, cue]));
export function settlementCue(stakeCents: number, grossCents: number, jackpot = false) {
  if (!Number.isSafeInteger(stakeCents) || stakeCents <= 0 || !Number.isSafeInteger(grossCents) || grossCents < 0) return;
  const net = grossCents - stakeCents;
  if (net < 0) return stingers.get('net_loss');
  if (net === 0) return stingers.get('break_even');
  if (jackpot || net > stakeCents * 50) return stingers.get('jackpot');
  return stingers.get(net > stakeCents * 5 ? 'win_medium' : 'win_small');
}
export function settlementCaption(stakeCents: number, grossCents: number, jackpot = false) {
  return settlementCue(stakeCents, grossCents, jackpot)?.caption ?? '';
}
