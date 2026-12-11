import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import data from '../../data/resort-staff.json' with { type:'json' };
import specs from '../../data/games.json' with { type:'json' };
import type { Layout } from '../../src/floor/navigation.ts';
import { staffSchedule } from '../../src/floor/staff-schedule.ts';
import { acceptsCue, games, roles } from '../../src/floor/cast-cues.ts';

describe('staff clock',()=>{
  const sample=staffSchedule(data,'roster test');
  it('keeps each post covered and changes exactly one incumbent each five active minutes',()=>{
    let previous=sample(0).filter(p=>p.station);
    for (let shift=1;shift<=100;shift++) {
      for (const t of [-5,-2,0,2,5,26,295]) {
        const all=sample((shift*300+t)*30);
        expect(new Set(all.map(p=>p.actor)).size).toBe(all.length);
        expect(all.filter(p=>p.station)).toHaveLength(data.stations.length);
      }
      const current=sample(shift*9000).filter(p=>p.station);
      expect(current.filter((p,i)=>p.actor!==previous[i]?.actor)).toHaveLength(1);
      previous=current;
    }
  });
  it('keeps all four craps posts and their relief physically separated throughout each exchange',()=>{
    const layout=JSON.parse(readFileSync(new URL('../../public/assets/art/resort/layout.json',import.meta.url),'utf8')) as Layout;
    const sample=staffSchedule(data,'roster test',layout);
    const crew=data.stations.filter(p=>p.id.startsWith('craps-'));
    const actors=crew.flatMap(p=>[p.actor,p.relief]);
    const checked=new Set<string>();
    for(let shift=1;shift<=100;shift++){
      const marked=sample(shift*9000-1).find(p=>p.station?.startsWith('craps-') && p.action==='clear-hands');
      if(!marked||checked.has(marked.station!))continue;
      checked.add(marked.station!);
      for(let offset=-900;offset<=900;offset+=3){
        const poses=sample(shift*9000+offset).filter(p=>actors.includes(p.actor));
        expect(poses.filter(p=>p.station)).toHaveLength(4);
        for (const [i,p] of poses.entries()) for(const other of poses.slice(i+1)){
          expect(Math.hypot(p.position[0]-other.position[0],p.position[1]-other.position[1])).toBeGreaterThan(.65);
        }
      }
    }
    expect(checked.size).toBe(4);
  });
  it('brings relief from the corridor and walks the previous worker back after the handoff',()=>{
    const incumbent=sample(0).filter(p=>p.station);
    const support=/^(staff|relief)-/;
    for(let shift=1;shift<20;shift++){
      const tick=shift*9000, current=sample(tick).filter(p=>p.station);
      const replaced=current.findIndex((p,i)=>p.actor!==incumbent[i]!.actor);
      const index=data.stations.findIndex(post=>post.id===current[replaced]!.station);
      const before=sample(tick-180).find(p=>p.actor===current[replaced]!.actor);
      if(support.test(current[replaced]!.actor)) {
        expect(before?.action).toBe('brisk-walk');
        expect(before!.position).not.toEqual(data.stations[index]!.approach);
      }
      if(support.test(incumbent[replaced]!.actor)){
        const after=sample(tick+180).find(p=>p.actor===incumbent[replaced]!.actor);
        expect(after?.action).toBe('brisk-walk');expect(after!.station).toBeUndefined();
      }
      incumbent.splice(0,incumbent.length,...current);
    }
  });
  it('walks both bosses through the shift change and sends Tansy to the other post with cover',()=>{
    const sample=staffSchedule({...data,bossShiftSeconds:600},'boss shift');
    for(const id of ['mrs-tusk','mr-marlowe']){
      let last=sample(560*30).find(p=>p.actor===id)!;
      for(let t=560*30+1;t<640*30;t+=4){
        const current=sample(t).find(p=>p.actor===id)!;
        expect(Math.hypot(current.position[0]-last.position[0],current.position[1]-last.position[1])).toBeLessThan(.15);
        last=current;
      }
    }
    const tansy=(seconds:number)=>sample(seconds*30).find(p=>p.actor==='tansy')!;
    expect(tansy(1198).station).toBe('big-six');
    expect(tansy(1210).action).toBe('brisk-walk');
    expect(tansy(1510).station).toBe('keno-booth');
  });
  it('reconstructs the cast, including both sides of a handoff, from the seed and saved tick',()=>{
    expect(staffSchedule(data,'roster test')(9002)).toEqual(sample(9002));
    expect(staffSchedule(data,'another guest')(9002)).not.toEqual(sample(9002));
  });
  it('lets the shark leave and arrive on foot between full twenty-minute visits',()=>{
    const shark=(s:number)=>sample(s*30).find(p=>p.actor==='the-big-cheese')!;
    expect(shark(1199).position).toEqual(data.cheeseRoute[0]!.position);
    expect(shark(1201).action).toBe('swagger');
    const end=data.cheeseRoute.at(-1)!.position;
    expect(shark(1300).position).toEqual(end); expect(shark(2399).position).toEqual(end);
    expect(shark(2600).position).toEqual(data.cheeseRoute[0]!.position);
  });
  it('resolves every scheduled appearance and rehearsal clip against the shipped GLBs',()=>{
    const root=new URL('../../public/assets/art/cast/',import.meta.url);
    const manifest=JSON.parse(readFileSync(new URL('manifest.json',root),'utf8'));
    const clipNames=(file:string):Set<string>=>{
      const glb=readFileSync(new URL(file,root));
      const json=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
      return new Set(json.animations.map((a:{name:string})=>a.name));
    };
    const clips=clipNames(manifest.motion),bird=clipNames(manifest.bird);
    const ids=[...data.stations.flatMap(s=>[s.actor,s.relief]),...data.residents.map(r=>'appearance' in r?r.appearance:r.actor)];
    for(const id of ids){if(id && id!=='bird') expect(manifest.appearances[id].lods).toHaveLength(3);}
    for(const [role,actions] of Object.entries(roles)) for(const action of actions){
      if(role==='bird')expect(bird.has('bird.garden.action.'+action)).toBe(true);
      else expect(clips.has(manifest.clips[role+'/'+action].name)).toBe(true);
    }
  });
  it('provides a station-bound presentation vocabulary for every supported game',()=>{
    expect(Object.keys(games).sort()).toEqual(specs.games.map(g=>g.id).sort());
    for (const [game,spec] of Object.entries(games)) {
      for (const action of spec.actions) expect(roles[spec.role]).toContain(action);
      const post=data.stations.find(s=>s.gameIds.includes(game));
      if (spec.mode==='electronic') expect(post).toBeUndefined();
      else {
        expect(post).toBeDefined();
        expect(acceptsCue({station:post!.id,game,action:spec.actions[0]!,tick:15},post!)).toBe(true);
        expect(acceptsCue({station:'another',game,action:'shoe-deal',tick:15},post!)).toBe(false);
      }
    }
  });
});
