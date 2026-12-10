// Validate the M0 cue, bank, audition renders and owner recording inventory.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

type Cue = { id: string; status: string; midi?: string; bars?: number; meter?: number[]; peakVoices?: number; fallback?: { opus: string; aac: string } };
type Sound = { id: string; files: string[]; expectedTakes: number; loop: boolean; loopStart: number | null; loopEnd: number | null; status: string; prompt: string; caption: string; events: string[] };
const problems: string[] = [];
const cues = JSON.parse(readFileSync('audio/cues.json', 'utf8')) as {
  schemaVersion: number; bank: { file: string; maxBytes: number }; voiceCaps: Record<string, number>; cues: Cue[]; layers: { id: string; status: string }[]; stingers: { id: string; status: string }[];
};
const manifest = JSON.parse(readFileSync('audio/sfx/capy/manifest.json', 'utf8')) as { schemaVersion: number; sounds: Sound[] };
function check(ok: boolean, message: string): void { if (!ok) problems.push(message); }

const render = JSON.parse(readFileSync('audio/lounge-render.json', 'utf8')) as { sha256: Record<string, string> };
for (const [path, expected] of Object.entries(render.sha256)) {
  check(createHash('sha256').update(readFileSync(path)).digest('hex') === expected, `${path}: source/render hash mismatch; rerender and record artifacts`);
}
check(cues.schemaVersion === 1 && manifest.schemaVersion === 1, 'unknown audio schema version');
check(cues.voiceCaps.desktop === 64 && cues.voiceCaps.phone === 32 && cues.voiceCaps.lowPhone === 24, 'tier voice caps differ from README');
check(cues.layers.map((layer) => layer.id).join(',') === 'heat_25,heat_50,heat_75,surround,debt_red', 'Heat/debt layers missing');
check(cues.stingers.some((s) => s.id === 'net_loss') && cues.stingers.some((s) => s.id === 'jackpot'), 'net-result stingers missing');
for (const item of [...cues.layers, ...cues.stingers]) check(item.status === 'planned', `${item.id}: unfinished part must be marked planned`);

const bank = readFileSync(cues.bank.file);
check(cues.bank.file.startsWith('public/assets/'), 'bank must be covered by CI runtime LFS pull');
check(bank.length <= 12_000_000 && bank.length <= cues.bank.maxBytes, 'SF3 exceeds 12 MB');
check(bank.toString('ascii', 0, 4) === 'RIFF' && bank.toString('ascii', 8, 12) === 'sfbk' && bank.includes(Buffer.from('OggS')), 'bank is not an Ogg-compressed SF3');
check(existsSync(`${cues.bank.file}.prov.yaml`), 'SF3 provenance missing');

function vlq(bytes: Buffer, cursor: { at: number }): number {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    const byte = bytes[cursor.at++];
    if (byte === undefined) throw new Error('truncated MIDI variable length quantity');
    value = (value << 7) | (byte & 0x7f);
    if (!(byte & 0x80)) return value;
  }
  throw new Error('MIDI variable length quantity too long');
}

function inspectMidi(path: string): { tracks: number; markers: Map<string, number>; endTick: number; peak: number; ppq: number } {
  const bytes = readFileSync(path);
  if (bytes.toString('ascii', 0, 4) !== 'MThd' || bytes.readUInt32BE(4) !== 6 || bytes.readUInt16BE(8) !== 1) throw new Error('expected type 1 MIDI');
  const tracks = bytes.readUInt16BE(10);
  const ppq = bytes.readUInt16BE(12);
  const markers = new Map<string, number>();
  const noteChanges: { tick: number; delta: number }[] = [];
  let endTick = 0;
  let offset = 14;
  const channels = new Set<number>();
  for (let track = 0; track < tracks; track++) {
    if (bytes.toString('ascii', offset, offset + 4) !== 'MTrk') throw new Error(`track ${track} missing`);
    const end = offset + 8 + bytes.readUInt32BE(offset + 4);
    const cursor = { at: offset + 8 };
    let tick = 0;
    let status = 0;
    while (cursor.at < end) {
      tick += vlq(bytes, cursor);
      let first = bytes[cursor.at++];
      if (first === undefined) throw new Error('truncated MIDI event');
      if (first < 0x80) { cursor.at--; first = status; }
      else if (first < 0xf0) status = first;
      if (first === 0xff) {
        const kind = bytes[cursor.at++];
        const size = vlq(bytes, cursor);
        if (kind === 0x06) markers.set(bytes.toString('ascii', cursor.at, cursor.at + size), tick);
        cursor.at += size;
      } else if (first === 0xf0 || first === 0xf7) cursor.at += vlq(bytes, cursor);
      else {
        const kind = first & 0xf0;
        channels.add(first & 0x0f);
        const pitch = bytes[cursor.at++];
        if (kind !== 0xc0 && kind !== 0xd0) {
          const velocity = bytes[cursor.at++];
          if (kind === 0x90 && velocity !== 0) noteChanges.push({ tick, delta: 1 });
          if (kind === 0x80 || (kind === 0x90 && velocity === 0)) noteChanges.push({ tick, delta: -1 });
        }
        if (pitch === undefined) throw new Error('truncated MIDI channel event');
      }
    }
    if (cursor.at !== end) throw new Error(`track ${track} length mismatch`);
    endTick = Math.max(endTick, tick);
    offset = end;
  }
  if (offset !== bytes.length) throw new Error('trailing MIDI data');
  if (channels.size > 16) throw new Error('more than 16 MIDI channels');
  noteChanges.sort((a, b) => a.tick - b.tick || a.delta - b.delta);
  let active = 0;
  let peak = 0;
  for (const change of noteChanges) { active += change.delta; peak = Math.max(peak, active); if (active < 0) throw new Error('unpaired note off'); }
  if (active !== 0) throw new Error('unpaired note on');
  return { tracks, markers, endTick, peak, ppq };
}

for (const cue of cues.cues) {
  if (cue.status !== 'ready') continue;
  try {
    if (!cue.midi) throw new Error('ready cue has no MIDI');
    check(cue.midi.startsWith('public/assets/'), `${cue.id}: MIDI must be covered by CI runtime LFS pull`);
    if (!cue.fallback) throw new Error('ready cue has no fallback renders');
    for (const [format, file] of Object.entries(cue.fallback)) {
      const path = `public/assets/${file}`;
      const bytes = readFileSync(path);
      check(!bytes.toString('ascii', 0, 80).includes('git-lfs.github.com/spec'), `${path}: unresolved LFS pointer`);
      check(format === 'opus' ? bytes.readUInt32BE(0) === 0x1a45dfa3 : bytes.toString('ascii', 4, 8) === 'ftyp', `${path}: invalid ${format} render`);
      check(existsSync(`${path}.prov.yaml`), `${path}: provenance missing`);
    }
    const midi = inspectMidi(cue.midi);
    const length = (cue.bars ?? 0) * (cue.meter?.[0] ?? 0) * midi.ppq;
    check(midi.tracks >= 2 && midi.markers.get('LOOP_START') === 0 && midi.markers.get('LOOP_END') === length && midi.endTick === length, `${cue.id}: loop must span exact bars`);
    check(midi.peak === cue.peakVoices && midi.peak <= Math.min(...Object.values(cues.voiceCaps)), `${cue.id}: peak polyphony ${midi.peak} exceeds declared/low phone cap`);
    check(existsSync(`${cue.midi}.prov.yaml`), `${cue.id}: MIDI provenance missing`);
    console.log(`${cue.id}: type 1, ${midi.tracks} tracks, ${cue.bars} bars, peak ${midi.peak} voices`);
  } catch (error) { problems.push(`${cue.id}: ${(error as Error).message}`); }
}

const expected = new Set<string>();
for (const sound of manifest.sounds) {
  check(sound.files.length === sound.expectedTakes && sound.expectedTakes >= 1, `${sound.id}: take count mismatch`);
  check(sound.status === 'pending' || sound.status === 'ready', `${sound.id}: invalid status`);
  check(Boolean(sound.prompt && sound.caption && sound.events.length), `${sound.id}: prompt, event or caption missing`);
  for (const file of sound.files) {
    check(/^sfx_capy_[a-z0-9_]+_\d\d\.(wav|mp3)$/.test(file) && (sound.loop ? /\.(mp3|wav)$/.test(file) : file.endsWith('.wav')), `${file}: invalid filename or format`);
    check(!expected.has(file), `${file}: duplicate`);
    expected.add(file);
  }
  if (sound.status === 'ready') check(sound.loop ? sound.loopStart !== null && sound.loopEnd !== null : true, `${sound.id}: loop points missing`);
}
check(manifest.sounds.length === 35 && expected.size === 77, 'owner inventory must contain 35 prompts and 77 takes');
const delivered = readdirSync('audio/sfx/capy/src').filter((name) => !name.startsWith('.') && !name.endsWith('.prov.yaml'));
for (const file of delivered) {
  check(expected.has(file), `${file}: unrecognized owner recording`);
  check(statSync(`audio/sfx/capy/src/${file}`).isFile(), `${file}: expected a file`);
  check(existsSync(`audio/sfx/capy/src/${file}.prov.yaml`), `${file}: recording provenance missing`);
}
const missing = [...expected].filter((file) => !delivered.includes(file));
console.log(`Owner recordings: ${delivered.length}/77 delivered; ${missing.length} pending (warning until M7).`);
if (problems.length) { console.error(problems.map((item) => `- ${item}`).join('\n')); process.exitCode = 1; }
else console.log(`Audio check passed. SF3 ${bank.length} bytes; authored fallback renders ready for flag-gated listen audition.`);
