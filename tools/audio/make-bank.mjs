// Synthesize the original house band. Every recording starts as an empty Float32Array.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const core = process.argv[2];
const { BasicSoundBank, BasicInstrument, BasicPreset, BasicSample } =
  await import(core.startsWith('file:') ? core : pathToFileURL(resolve(core)));
const rate = 24000, tau = 2 * Math.PI;
const bank = new BasicSoundBank('sf2');
Object.assign(bank.soundBankInfo, { name: 'The Yuzu House Band', engineer: 'Capy Casino Composer',
  copyright: 'Original Capy Casino recordings and instrument designs', creationDate: new Date('2026-12-10T00:00:00Z') });

// Relative partial amplitudes, onset (s), damping (/s), vibrato depth, release (s).
const colors = [
  [0,'Felt grand',[1,.66,.33,.19,.11,.07,.04,.025],.005,1.25,0,.22],
  [4,'Velvet tines',[1,.24,.04,.36,.02,.045],.006,.95,.0007,.30],
  [10,'Bell tree',[1,.12,.35,.05,.11],.002,2.0,.0002,.32],
  [11,'Motor vibes',[1,.03,.40,.02,.11,.03],.005,.85,.0003,.33],
  [12,'Bamboo bars',[1,.05,.21,.04,.08],.002,4.2,0,.12],
  [16,'Service organ',[1,.55,.03,.32,.015,.025],.015,.09,0,.06],
  [24,'Cedar nylon',[1,.77,.32,.09,.16,.07,.04],.006,1.65,0,.14],
  [32,'Upright bass',[1,.82,.48,.16,.09,.06,.045],.012,1.95,.0003,.12],
  [48,'Veiled strings',[.8,.62,.46,.30,.22,.15,.12,.075,.06],.18,.12,.003,.35],
  [56,'Cup flugelhorn',[1,.53,.20,.11,.06,.022],.070,.20,.003,.12],
  [57,'Slide trombone',[1,.83,.43,.18,.13,.08,.045],.085,.23,.0035,.15],
  [59,'Velour mute',[.57,.74,1,.58,.27,.14,.07,.08,.04],.035,.25,.0022,.09],
  [61,'Shout section',[.82,1,.47,.55,.36,.23,.14,.095,.06],.030,.25,.002,.09],
  [66,'Tenor reed',[.86,.34,.82,.33,.40,.16,.13,.045],.065,.22,.0036,.19],
  [67,'Baritone reed',[.70,.93,.70,.44,.59,.23,.22,.11,.09],.058,.23,.003,.16],
  [73,'Garden flute',[1,.23,.07,.02,.012],.057,.14,.0028,.18],
  [96,'Room ballast',[1,.07,.30,.02,.11,.02,.07],.05,.02,0,.08]
];
const kit = [
  [36,'Club kick',73,.23,0], [37,'Wood cut',1280,.053,.20], [38,'Brush tap',180,.16,.88],
  [39,'Palm clap',920,.14,.95], [42,'Closed hat',6200,.085,.92], [44,'Pedal hat',4600,.11,.91],
  [46,'Wire sweep',3400,.28,.96], [54,'Brass jingles',2700,.19,.28], [60,'High bongo',410,.18,.13],
  [61,'Low bongo',285,.23,.08], [62,'Muted conga',310,.095,.14], [63,'Open conga',238,.23,.10],
  [65,'High timbale',315,.21,.28], [69,'Gourd shaker',5200,.095,.95], [75,'Bamboo block',780,.095,.08],
  [76,'Finger snap',1550,.075,.63], [80,'Falling coin',3800,.14,.06], [81,'Small bell',1890,.55,.02],
  [82,'Garden water',1900,.70,.97], [83,'Canopy bird',2250,.25,.025],
];
function noiseSource(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
}
function record(seconds, sample) {
  const pcm = Float32Array.from({length: Math.round(rate * seconds)}, (_, i) => sample(i / rate));
  let peak = .001;
  for (const value of pcm) peak = Math.max(peak, Math.abs(value));
  for (let i=0; i<pcm.length; i++) pcm[i] *= .86 / peak * Math.min(1,(pcm.length-i)/(rate*.02));
  const result = spawnSync(process.argv[3], ['-v','error','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0',
    '-c:a','libvorbis','-q:a','5','-fflags','+bitexact','-flags:a','+bitexact','-f','ogg','pipe:1'], {input: Buffer.from(pcm.buffer)});
  if (result.status !== 0) throw Error(String(result.stderr));
  return {length:pcm.length, data:result.stdout};
}
function zone(ins, label, root, range, release, audio) {
  const sample = new BasicSample(label,rate,root,0,1,0,audio.length-1);
  sample.setRawData(new Uint8Array(audio.data),audio.length);
  bank.addSamples(sample);
  const zone = ins.createZone(sample);
  zone.keyRange = {min:range[0],max:range[1]};
  zone.setGenerator(38,Math.round(1200*Math.log2(release)));
}
function preset(program,name,drums=false) {
  const ins = new BasicInstrument(), preset = new BasicPreset(bank);
  ins.name = name;
  Object.assign(preset,{name,program,isGMGSDrum:drums,bankMSB:0,bankLSB:0});
  preset.createZone(ins); bank.addInstruments(ins); bank.addPresets(preset);
  return ins;
}
for (const [program,name,weights,attack,damping,vibrato,release] of colors) {
  const ins = preset(program,name);
  const roots = program===32 || program===67 ? [36,48,60] : [48,60,72,84];
  for (const [index,root] of roots.entries()) {
    const freq = 440 * 2**((root-69)/12), random = noiseSource(root+program*67);
    const mallet = [10,11,12].includes(program), ensemble = [48,61].includes(program);
    const plucked = [0,4,24,32].includes(program);
    // Struck bars use non-harmonic bending modes. Strings lose high partials first.
    const ratios = mallet ? [1,2.01,3.98,6.71,9.22,12.45] : weights.map((_,i)=>(i+1)*(1+(program===0?.00008:0)*i*i));
    const audio = record(program===96?6:3.2,t=>{
      const phase = tau*freq*t + vibrato*freq/5.1 * (1-Math.exp(-4*t))*Math.sin(tau*5.1*t);
      let value = 0;
      for (let h=0;h<weights.length;h++) {
        const r = ratios[h];
        if (r*freq>rate*.45) continue;
        let partial = Math.sin(phase*r);
        if (ensemble || program===0) partial = .65*partial+.35*Math.sin(phase*r*(ensemble?1.003:1.0008));
        value += weights[h]*partial*Math.exp(-t*damping*(1+h*(mallet?.9:plucked?.45:.055)));
      }
      const onset = 1-Math.exp(-t*3/attack);
      const air = random()*(plucked?.065:.02)*Math.exp(-t*(plucked?60:8));
      return (value + air)*onset*(program===11?.87+.13*Math.cos(tau*4.7*t):1);
    });
    zone(ins,name+' '+root,root,[index?root-5:0,index===roots.length-1?127:root+6],release,audio);
  }
}
const drums = preset(0,'House percussion',true);
for (const [key,name,freq,time,noisiness] of kit) {
  const random=noiseSource(key), metallic=[42,44,54,80,81].includes(key);
  let prev=0, smooth=0;
  const audio = record(time,t=>{
    const white=random(), high=white-prev; prev=white;
    smooth=.78*smooth+.22*white;
    const p=tau*freq*(t+.012*(1-Math.exp(-t*44)));
    let tone=Math.sin(p)+.33*Math.sin(p*(metallic?2.71:1.54))+.19*Math.sin(p*(metallic?4.23:2.12));
    let noise = key===38 || key===39 ? .65*white+smooth : high*.72;
    if (key===83) tone=Math.sin(tau*(freq*t+1850*t*t))*Math.sin(Math.PI*t/time);
    if (key===82) noise=smooth*(.4+.6*Math.sin(t*31)**2)+.2*Math.sin(p*(1+.002*Math.sin(45*t)));
    let env=(1-Math.exp(-t*(key===46||key===82?45:950)))*Math.exp(-5.7*t/time);
    if (key===39) env*=.25+.75*Math.sin(Math.min(t,.032)*360)**2;
    return env*((1-noisiness)*tone+noisiness*noise);
  });
  zone(drums,name,key,[key,key],.08,audio);
}
bank.flush();
const path='public/assets/audio/banks/yuzu-house-band.sf3';
writeFileSync(path,new Uint8Array(bank.writeSF3({writeDefaultModulators:false,writeExtendedLimits:false})));
console.log(bank.presets.length+' presets, '+bank.samples.length+' original samples: '+path);
