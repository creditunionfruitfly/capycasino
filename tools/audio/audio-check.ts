// Validate the score catalogue, authored MIDI, rendered performances and synthesized dialogue.
import voices from '../../audio/dialogue.json' with { type: 'json' };
import labor from '../../audio/labor-foley.json' with { type: 'json' };
import contacts from '../../audio/station-contacts.json' with { type: 'json' };
import { settlementCue } from '../../src/audio/station-foley.ts';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

type Cue = {
  id: string; status: string; trigger: string; caption: string; quantization?: string; midi: string; bars: number; meter: number[]; loop: boolean;
  tempoBpm: number; seconds: number; peakVoices: number; fallback: { opus: string; aac: string };
};
type Layer = Cue & { variants?: Record<string, Cue> };
const problems: string[] = [];
const cues = JSON.parse(readFileSync('audio/cues.json', 'utf8')) as {
  schemaVersion: number; bank: { file: string; maxBytes: number }; voiceCaps: Record<string, number>; cues: Cue[]; layers: Layer[]; stingers: Cue[]; zoneCues: Record<string, string>;
};
function check(ok: boolean, message: string): void { if (!ok) problems.push(message); }

const render = JSON.parse(readFileSync('audio/lounge-render.json', 'utf8')) as { sha256: Record<string, string> };
for (const [path, expected] of Object.entries(render.sha256)) {
  check(createHash('sha256').update(readFileSync(path)).digest('hex') === expected, `${path}: source/render hash mismatch; rerender and record artifacts`);
}
check(cues.schemaVersion === 1, 'unknown audio schema version');
check(cues.voiceCaps.desktop === 64 && cues.voiceCaps.phone === 32 && cues.voiceCaps.lowPhone === 24, 'tier voice caps differ from README');
check(cues.layers.map((layer) => layer.id).join(',') === 'heat_25,heat_50,heat_75,surround,debt_red', 'Heat/debt layers missing');
check(cues.stingers.some((s) => s.id === 'net_loss') && cues.stingers.some((s) => s.id === 'jackpot'), 'net-result stingers missing');
const jobs = JSON.parse(readFileSync('data/jobs.json', 'utf8')) as { jobs: { id: string; musicCue: string }[] };
const laborLoops = cues.cues.filter(cue => cue.id.startsWith('job_') && cue.trigger === 'labor' && cue.loop);
check(laborLoops.length === jobs.jobs.length, 'expected one loop for each job');
const assignedLoops = new Set<string>();
for (const { id, musicCue } of jobs.jobs) {
  check(laborLoops.filter(cue => cue.id === musicCue).length === 1, `${id}: musicCue must identify one labor loop`);
  check(!assignedLoops.has(musicCue), `${id}: labor cue ${musicCue} is already assigned`);
  assignedLoops.add(musicCue);
}
const layout = JSON.parse(readFileSync('public/assets/art/resort/layout.json','utf8')) as {zones: {name: string}[]};
const zoneIds = new Set(Object.values(cues.zoneCues));
for (const {name} of layout.zones) check(cues.cues.some(c => c.id === cues.zoneCues[name] && c.trigger === 'zone'), name+' missing location score');
const score = JSON.parse(readFileSync('audio/score-render.json','utf8')) as {
  bankSha256: string; renders: Record<string,{voices: number; seconds: number; rms: number[]; sha256: string[]}>;
};
function hash(path: string) { return createHash('sha256').update(readFileSync(path)).digest('hex'); }
check(hash(cues.bank.file) === score.bankSha256, 'custom SF3 hash differs from the rendered bank');
for (const layer of cues.layers.filter(layer=>layer.id !== 'surround')) {
  for (const zone of zoneIds) check(Boolean(layer.variants?.[zone]), layer.id+' missing arrangement for '+zone);
}
const all = [...cues.cues,...cues.stingers,...cues.layers,...cues.layers.flatMap(layer=>Object.values(layer.variants??{}))];
for (const cue of all) check(cue.status === 'ready', cue.id+' missing authored performance');
const settles = new Set(['net_loss','break_even','win_small','win_medium','jackpot']);
for (const cue of [...cues.layers,...cues.stingers]) {
  const trigger = cue.id === 'cash_out' ? 'cashier' : settles.has(cue.id) ? 'settlement' : 'deferred';
  check(cue.trigger === trigger, cue.id+' has the wrong event trigger');
}
const closing = cues.cues.find(c => c.id === 'cash_out');
const signOff = cues.stingers.find(c => c.id === 'cash_out');
check(closing?.trigger === 'cashier' && !closing.loop && signOff?.quantization === 'beat' && !signOff.loop
  && !!closing.caption && closing.caption === signOff.caption && closing.midi === signOff.midi
  && closing.fallback.opus === signOff.fallback.opus && closing.fallback.aac === signOff.fallback.aac,
  'cash_out needs one captioned, beat-aligned cashier performance in both catalogues');
const chip = readFileSync('public/assets/audio/sfx/chip-clack.wav');
check(chip.toString('ascii',0,4)==='RIFF' && chip.toString('ascii',8,12)==='WAVE' && chip.length<32000 && chip.length>1000,'chip clack preview is missing or exceeds its budget');

for (const sheet of [contacts, labor]) {
  const path = 'public/assets/' + sheet.path;
  const bytes = readFileSync(path);
  check(existsSync(path + '.prov.yaml'), sheet.path + ': missing provenance');
  check(bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,16)==='WAVEfmt ' &&
    bytes.readUInt16LE(20)===1 && bytes.readUInt16LE(22)===1 && bytes.readUInt32LE(24)===sheet.sampleRate &&
    bytes.readUInt16LE(34)===16 && bytes.toString('ascii',36,40)==='data' && bytes.readUInt32LE(40)===bytes.length-44,
    sheet.path + ': expected mono 16-bit PCM at the indexed sample rate');
  let next = 0;
  const sounds = new Set<string>();
  for (const [name, clip] of Object.entries(sheet.clips)) {
    check(clip.startFrame === next && Number.isInteger(clip.frames) && clip.frames > 0 &&
      /^\[.+\]$/.test(clip.caption), name + ': invalid contact cue');
    next += clip.frames;
    const samples = bytes.subarray(44 + 2 * clip.startFrame, 44 + 2 * next);
    let peak = 0, energy = 0;
    for (let i = 0; i + 1 < samples.length; i += 2) {
      const value = samples.readInt16LE(i);
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
    }
    check(peak > 50 && peak < 32000 && samples.length === clip.frames * 2, name + ': silent, clipped or truncated');
    if (sheet === labor) {
      const rms = Math.sqrt(energy / clip.frames);
      check(rms > 700 && rms < 1800 && peak < 14500, name + ': workshop mix out of range');
      sounds.add(createHash('sha256').update(samples).digest('hex'));
    }
  }
  check(44 + 2 * next === bytes.length, sheet.path + ': unindexed audio');
  if (sheet === labor) {
    check(bytes.length < 300000 && sheet.sampleRate === 24000, 'unexpected workshop sheet size or rate');
    check(sounds.size === 22 && new Set(Object.values(labor.clips).map(c => c.caption)).size === 22,
      'expected 22 distinct workshop effects and captions');
    for (const {id} of jobs.jobs) {
      const prefix = id === 'bento-by-bike' ? 'bike-' : id.split('-')[0] + '-';
      check(Object.keys(labor.clips).filter(name => name.startsWith(prefix)).length >= 2, id + ': missing workshop effects');
    }
  }
}
for (const [gross, jackpot, cue] of [
  [0, false, 'net_loss'], [99, true, 'net_loss'], [100, true, 'break_even'], [101, false, 'win_small'],
  [600, false, 'win_small'], [601, false, 'win_medium'], [5100, false, 'win_medium'],
  [5101, false, 'jackpot'], [101, true, 'jackpot'],
] as const) check(settlementCue(100, gross, jackpot)?.id === cue, 'wrong settlement sound for ' + gross + ' cents');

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

function inspectMidi(path: string): { tracks: number; markers: Map<string, number>; endTick: number; peak: number; ppq: number; seconds: number; bpm: number; meter: number[] } {
  const bytes = readFileSync(path);
  if (bytes.toString('ascii', 0, 4) !== 'MThd' || bytes.readUInt32BE(4) !== 6 || bytes.readUInt16BE(8) !== 1) throw new Error('expected type 1 MIDI');
  const tracks = bytes.readUInt16BE(10);
  const ppq = bytes.readUInt16BE(12);
  const markers = new Map<string, number>();
  const noteChanges: { tick: number; delta: number }[] = [];
  const tempos: {tick: number; micros: number}[] = [];
  let meter: number[] = [];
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
        if (kind === 0x51) tempos.push({tick,micros:bytes.readUIntBE(cursor.at,3)});
        if (kind === 0x58) meter = [bytes.readUInt8(cursor.at),2**bytes.readUInt8(cursor.at+1)];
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
  const seconds = tempos.reduce((sum,tempo,i)=>sum+((tempos[i+1]?.tick??endTick)-tempo.tick)*tempo.micros/ppq/1e6,0);
  return { tracks, markers, endTick, peak, ppq, seconds, meter, bpm:60e6/(tempos[0]?.micros??0) };
}

const unique = new Map(all.map(cue => [cue.midi,cue]));
check(Object.keys(score.renders).length === unique.size-1, 'render ledger and playable score differ');
for (const cue of unique.values()) {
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
    const length = cue.bars * cue.meter[0]! * 4 / cue.meter[1]! * midi.ppq;
    const start = cue.loop ? 'LOOP_START' : 'CUE_START';
    const end = cue.loop ? 'LOOP_END' : 'CUE_END';
    check(midi.tracks >= 2 && midi.markers.get(start) === 0 && midi.markers.get(end) === length && midi.endTick === length, cue.id+': MIDI boundaries differ from the score');
    check(Math.abs(midi.seconds-cue.seconds)<.001 && Math.abs(midi.bpm-cue.tempoBpm)<.002 && midi.meter.join()===cue.meter.join(),cue.id+': tempo, duration or meter mismatch');
    if (cue.id==='job_card_shuffler') check(['RIFFLE','STRIP','CUT','BOX'].every(marker=>midi.markers.has(marker)),'missing rhythm actions');
    if (cue.id!=='lounge_m0') {
      const entry=score.renders[cue.midi];
      if (!entry) throw Error('missing render measurements');
      const files=[cue.midi,'public/assets/'+cue.fallback.opus,'public/assets/'+cue.fallback.aac];
      check(files.every((file,i)=>hash(file)===entry.sha256[i]),cue.id+': MIDI or render hash mismatch');
      check(entry.voices>0 && entry.voices<=24 && entry.seconds===cue.seconds && entry.rms.length===2 && entry.rms.every(x=>x>.0002 && x<1),cue.id+': synth or decoding measurement out of bounds');
    }
    check(midi.peak === cue.peakVoices && midi.peak <= Math.min(...Object.values(cues.voiceCaps)), `${cue.id}: peak polyphony ${midi.peak} exceeds declared/low phone cap`);
    check(existsSync(`${cue.midi}.prov.yaml`), `${cue.id}: MIDI provenance missing`);
    console.log(`${cue.id}: type 1, ${midi.tracks} tracks, ${cue.bars} bars, peak ${midi.peak} voices`);
  } catch (error) { problems.push(`${cue.id}: ${(error as Error).message}`); }
}

// Heat 50 replaces the base. Budget the worst-case release tails of all simultaneous overlays.
for (const zone of zoneIds) {
  const tracks = cues.layers.filter(l=>l.variants).map(l=>score.renders[l.variants![zone]!.midi]!.voices);
  const combined = tracks.reduce((a,b)=>a+b,0);
  check(combined<=24,zone+': adaptive arrangement could require '+combined+' voices');
}
const roster = ['mrs-tusk','mr-marlowe','the-big-cheese','mudslide','pinstripe','knuckles','lefty','accountant'];
check(Object.keys(voices.speakers).sort().join() === roster.sort().join(), 'dialogue cast differs from the floor roster');
check(voices.frames.length === 12 && voices.frames.every(n => Number.isSafeInteger(n) && n > 0), 'invalid syllable lengths');
check(new Set(Object.values(voices.speakers).map(v => v.sha256)).size === roster.length, 'duplicate speaker instrument');
for (const [id, voice] of Object.entries(voices.speakers)) {
  const file = 'public/assets/' + voice.path, bytes = readFileSync(file);
  check(hash(file) === voice.sha256 && existsSync(file + '.prov.yaml'), id + ': dialogue hash or provenance missing');
  check(voice.caption.startsWith('[' + voice.name + ': ') && voice.caption.endsWith(']') && voice.speed > .5 && voice.speed < 2,
    id + ': invalid caption or tempo');
  check(bytes.toString('ascii', 8, 16) === 'WAVEfmt ' && bytes.readUInt16LE(20) === 1 &&
    bytes.readUInt16LE(22) === 1 && bytes.readUInt16LE(34) === 16 && bytes.readUInt32LE(24) === voices.sampleRate &&
    bytes.toString('ascii',36,40) === 'data', id + ': invalid mono PCM format');
  let at = 44;
  for (const count of voices.frames) {
    const unit = bytes.subarray(at, at + 2 * count);
    let peak = 0, energy = 0;
    for (let i = 0; i + 1 < unit.length; i += 2) {
      const v = unit.readInt16LE(i) / 32768;
      peak = Math.max(peak, Math.abs(v)); energy += v*v;
    }
    check(unit.length === 2 * count && peak < .7 && Math.sqrt(energy / count) > .035 &&
      unit.readInt16LE(0) === 0 && unit.readInt16LE(unit.length-2) === 0, id + ': silent, truncated or clipped syllable');
    at += 2 * count;
  }
  check(at === bytes.length && bytes.length < 110_000, id + ': unindexed samples or oversized voice sheet');
}
for (const name of ['pie-open','pie-choose','chip']) check(Object.hasOwn(contacts.clips,name), name + ': missing interaction foley');
console.log('Dialogue: ' + roster.length + ' original speakers, ' + voices.frames.length + ' articulations per speaker.');
if (problems.length) { console.error(problems.map((item) => `- ${item}`).join('\n')); process.exitCode = 1; }
else console.log(`Audio check passed. SF3 ${bank.length} bytes; authored fallback renders ready for flag-gated listen audition.`);
