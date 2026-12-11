import { describe, expect, it } from 'vitest';
import {createRng} from '../../src/core/rng.ts';
import {lineAwards,machineTitles,reelWindow,spinReels,updateMeters} from '../../src/games/reels.ts';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import rules from '../../data/machine-rules.json' with {type:'json'};
import {sampleRounds} from '../../tools/math/roulette.ts';

describe('machine returns including shared funding',()=>{
  for (const [id,title] of Object.entries(machineTitles)) {
    it(id,()=>{
      const reels=title.strips.length;
      const lines=reels===3?[[1,1,1]]:rules.paylines;
      const independent=(index:number)=>{
        const [first,second,third]=title.strips.slice(index,index+3);
        let total=0;
        for(const a of first!) for(const b of second!) for(const c of third!) {
          if(a===b && b===c)total+=title.triplePays[a]!;
        }
        return total/(first!.length*second!.length*third!.length);
      };
      const base=independent(0)+(reels===3?0:independent(reels-3));
      const {meters}=rules;
      let extras=title.grandContributionBps/10000 + meters.grandResetCents*title.grandTicketsPerCent/meters.grandTicketRange;
      if(id==='yuzu-collector')extras+=meters.collector.bonusCents/(meters.collector.fruitCostCents*meters.collector.trigger);
      if(id==='lily-pad-link') for(const band of [meters.minor,meters.major]){
        const mean=(band.maxIncrement+band.minIncrement)/2;
        extras+=band.contributionBps/10000*(1+band.resetCents/mean);
      }
      const exact=base*(1+title.freeSpins/title.strips[0]!.length)+extras;
      const program=catalog.profiles[id as keyof typeof machineTitles];
      expect(exact).toBeCloseTo(program.targetRtp,12);
      // Every route has identical expectation by circular-shift invariance. Sample a
      // rotating line per round to exercise every strip and both groups at nightly volume.
      const rng=createRng('paid-spin-v1:'+id);
      const rounds=sampleRounds(),stops=new Int32Array(reels);
      let sum=0,squares=0;
      for(let trial=0;trial<rounds;trial++){
        const line=lines[trial%lines.length]!;
        for(let r=0;r<reels;r++) {
          const strip=title.strips[r]!;
          stops[r]=strip[(rng.int(0,strip.length-1)+line[r]!+strip.length-1)%strip.length]!;
        }
        const end=reels-1;
        let pay=stops[0]===stops[1] && stops[1]===stops[2]?title.triplePays[stops[0]!]!:0;
        if(reels>3 && stops[end]===stops[end-1] && stops[end-1]===stops[end-2])pay+=title.triplePays[stops[end]!]!;
        sum+=pay;squares+=pay*pay;
      }
      const mean=sum/rounds;
      expect(Math.abs(mean-base)).toBeLessThan(7*Math.sqrt((squares/rounds-mean*mean)/rounds)+1/rounds);
      for(let k=0;k<12;k++){
        const stops=spinReels(title,rng), windows=stops.map((stop,r)=>reelWindow(title.strips[r]!,stop));
        const expected=lines.reduce((sum,line,i)=>{
          const values=line.slice(0,reels).map((row,r)=>windows[r]![row]!);
          const group=(xs:number[])=>xs.every(s=>s===xs[0])?title.triplePays[xs[0]!]!:0;
          return sum+(group(values.slice(0,3))+(reels>3?group(values.slice(-3)):0))*(Math.floor(53/lines.length)+Number(i<53%lines.length));
        },0);
        expect(lineAwards(title,windows,53).reduce((a,w)=>a+w.cents,0)).toBe(expected);
      }
    },120_000);
  }
  it('preserves meter residue at simultaneous must-hit boundaries and on a collection',()=>{
    const rng=createRng(16);
    const shared={minor:149999,minorThreshold:150000,major:1499999,majorThreshold:1500000};
    const result=updateMeters('lily-pad-link',machineTitles['lily-pad-link'],400,rng,{},shared);
    expect(result.award).toBe(2750000);
    expect(shared.minor).toBe(3);expect(shared.major).toBe(1);
    const memory={fruit:14};
    expect(updateMeters('yuzu-collector',machineTitles['yuzu-collector'],2500,rng,memory,{}).award).toBe(1500);
    expect(memory.fruit).toBe(0);
  });
});
