// Offline renderer: node tools/audio/render-lounge.mjs <spessasynth_core module URL> <ffmpeg binary>
// Tool versions used for M0: spessasynth_core 4.4.16, ffmpeg-static 5.3.0.
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const { BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer, audioToWav } = await import(process.argv[2]);
const cues = JSON.parse(await readFile('audio/cues.json', 'utf8'));
const arrayBuffer = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const midi = BasicMIDI.fromArrayBuffer(arrayBuffer(await readFile(cues.cues[0].midi)));
const bank = SoundBankLoader.fromArrayBuffer(arrayBuffer(await readFile(cues.bank.file)));
const rate = 48000;
const synth = new SpessaSynthProcessor(rate, { eventsEnabled: false });
synth.soundBankManager.addSoundBank(bank, 'main');
await synth.ready;
const sequencer = new SpessaSynthSequencer(synth);
sequencer.loadNewSongList([midi]);
sequencer.play();
// Exactly eight bars at 96 BPM, preserving authored MIDI note timing.
const samples = rate * 15;
const left = new Float32Array(samples);
const right = new Float32Array(samples);
for (let offset = 0; offset < samples; offset += 128) {
  sequencer.processTick();
  synth.process(left, right, offset, Math.min(128, samples - offset));
}
const wav = '/tmp/capy-lounge-render.wav';
await writeFile(wav, new Uint8Array(audioToWav([left, right], rate)));
for (const [extension, codec] of [['webm', 'libopus'], ['m4a', 'aac']]) {
  const result = spawnSync(process.argv[3], ['-y', '-i', wav, '-af', 'loudnorm=I=-20:TP=-1:LRA=7,afade=t=out:st=14.98:d=0.02', '-c:a', codec, '-b:a', '96k', `public/assets/audio/music/lounge-eight-bars.${extension}`], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Encoding ${extension} failed`);
}
