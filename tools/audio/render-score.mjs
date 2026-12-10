// Render the *committed MIDI and SF3* with the same synth core as the game.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [core, ffmpeg='ffmpeg', mode] = process.argv.slice(2);
if (!core) throw Error('Expected spessasynth_core/dist/index.js, ffmpeg executable, optional --verify');
const { BasicMIDI, BasicSoundBank, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } =
  await import(core.startsWith('file:') ? core : pathToFileURL(resolve(core)));
const manifest = JSON.parse(readFileSync('audio/cues.json'));
const items = [...manifest.cues,...manifest.stingers,...manifest.layers,
  ...manifest.layers.flatMap(layer=>Object.values(layer.variants??{}))];
const cues = new Map(items.map(cue=>[cue.midi,cue]));
const banks = new Map();
const rate = 48000;
const scratch = mkdtempSync(join(tmpdir(),'capy-score-'));
const report = {bankSha256:hash(manifest.bank.file),sampleRate:rate,channels:1,renders:{}};
function hash(path) { return createHash('sha256').update(readFileSync(path)).digest('hex'); }
function run(args,input) {
  const result = spawnSync(ffmpeg,['-hide_banner','-nostdin',...args],{input,maxBuffer:32*1024*1024});
  if (result.error || result.status!==0) throw Error(String(result.error??result.stderr));
  return result;
}
function play(cue) {
  const bankFile = cue.bank??manifest.bank.file;
  if (!banks.has(bankFile)) banks.set(bankFile,SoundBankLoader.fromArrayBuffer(Uint8Array.from(readFileSync(bankFile)).buffer));
  const synth = new SpessaSynthProcessor(rate,{eventsEnabled:false});
  synth.soundBankManager.addSoundBank(banks.get(bankFile),'house');
  const seq = new SpessaSynthSequencer(synth);
  seq.skipToFirstNoteOn = false;
  seq.loadNewSongList([BasicMIDI.fromArrayBuffer(Uint8Array.from(readFileSync(cue.midi)).buffer)]);
  seq.loopCount = 0;
  seq.play();
  const length = Math.round(rate*cue.seconds), output = new Float32Array(length);
  const left = new Float32Array(128), right = new Float32Array(128);
  let voices=0, square=0;
  for (let offset=0;offset<length;offset+=128) {
    const block = Math.min(128,length-offset);
    left.fill(0); right.fill(0);
    seq.processTick(); synth.process(left,right,0,block);
    voices = Math.max(voices,synth.voiceCount);
    for (let i=0;i<block;i++) {
      const pos=offset+i;
      output[pos]=(left[i]+right[i])*.5 * Math.min(1,pos/(rate*.002),(length-pos)/(rate*.009));
      square+=output[pos]**2;
    }
  }
  if (!Number.isFinite(square) || Math.sqrt(square/length)<.000005 || voices>manifest.voiceCaps.lowPhone)
    throw Error(cue.id+': invalid PCM or voice count '+voices);
  return {pcm:Buffer.from(output.buffer),voices};
}
const raw=['-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0'];
function level(pcm,cue) {
  const summary = String(run([...raw,'-af','ebur128=peak=true','-f','null','-'],pcm).stderr).split('Summary:').at(-1);
  const integrated = Number(summary.match(/I:\s+([-\d.]+) LUFS/)?.[1]);
  const peak = Number(summary.match(/Peak:\s+([-\d.]+) dBFS/)?.[1]);
  if (!Number.isFinite(peak) || !Number.isFinite(integrated)) throw Error(cue.id+': inaudible measurement '+summary);
  const soft = cue.id==='net_loss'||cue.id==='surround_hum';
  const layer = /^(heat_25|heat_75|debt_red)/.test(cue.id);
  const target = soft?-35:layer?-28:-21;
  return Math.min(target-integrated,(soft?-18:layer?-8:-2)-peak);
}
function inspect(path,seconds) {
  // Measure decoded samples so the check covers encoder padding, duration and actual signal.
  const data=run(['-v','error','-i',path,'-ar','12000','-ac','1','-f','f32le','pipe:1']).stdout;
  const pcm = new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
  let square=0,peak=0;
  for (const value of pcm) { square+=value*value; peak=Math.max(peak,Math.abs(value)); }
  const rms=Math.sqrt(square/pcm.length);
  if (!Number.isFinite(rms) || rms<.00020 || peak>1 || Math.abs(pcm.length/12000-seconds)>.075)
    throw Error(path+': decoded RMS '+rms+', peak '+peak+', seconds '+pcm.length/12000);
  return +rms.toFixed(6);
}
try {
  await BasicSoundBank.ready;
  for (const [midi,cue] of cues) {
    const {pcm,voices}=play(cue), gain=level(pcm,cue);
    const outputs=Object.values(cue.fallback).map(p=>join(mode==='--verify'||cue.id==='lounge_m0'?scratch:'public/assets/audio/music',basename(p)));
    run(['-y','-v','error',...raw,'-filter_complex','volume='+gain.toFixed(3)+'dB,asplit=2[opus][aac]',
      '-map','[opus]','-c:a','libopus','-b:a','48k','-vbr','on',outputs[0],
      '-map','[aac]','-c:a','aac','-b:a','48k','-movflags','+faststart',outputs[1]],pcm);
    const rms=outputs.map(path=>inspect(path,cue.seconds));
    if (mode==='--verify') {
      for (const file of Object.values(cue.fallback)) inspect('public/assets/'+file,cue.seconds);
    }
    if (cue.id!=='lounge_m0') report.renders[midi]={voices,seconds:cue.seconds,rms,
      sha256:[hash(midi),...outputs.map(hash)]};
    console.log(basename(midi)+': '+cue.seconds.toFixed(2)+'s / '+voices+' synth voices / RMS '+rms);
  }
  if (mode!=='--verify') writeFileSync('audio/score-render.json',JSON.stringify(report,null,2)+'\n');
  console.log('Rendered and decoded '+cues.size+' MIDI performances in both codecs.');
} finally {
  rmSync(scratch,{recursive:true,force:true});
}
