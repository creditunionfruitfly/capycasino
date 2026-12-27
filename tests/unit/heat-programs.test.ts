import {expect,it} from 'vitest';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {freshRun,type SaveData} from '../../src/core/player-run.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {bookBoard,marketFor} from '../../src/games/ticket-board.ts';
import {reportNotes} from '../../src/heat/help.ts';
import {reels,takeSeat,warningReply,watchedWager,type Seat} from '../../src/heat/play.ts';
import {migrateSave} from '../../src/save/store.ts';

function runProgram(id:string,heat:number){
  const profile=resolveProfile(id)!,adapter=adapterFor(profile)!;
  const station=Object.entries(catalog.stations).find(([,ids])=>ids.includes(id))?.[0]??'bank-guest-0';
  const seat:Seat={profile,station,table:station.startsWith('table-')||station==='craps-rail',played:false};
  const seed='heat-coverage:'+id;
  let g:SaveData={...freshRun(seed),name:'Sage',ticks:1,heat};
  takeSeat(g,seat,0);
  const bet=profile.bets[0]!;
  const selection:string[]=[];
  if(profile.gameId==='keno')selection.push('17','42');
  if(profile.gameId==='sportsbook-and-racebook'){
    const market=bookBoard(seed,marketFor(id),g.ticks).markets[0]!;
    selection.push(market.name,market.quote);
  }
  const play=(action?:string)=>{
    const r=g.wagers[station]?.round;
    const cmd={station,profileId:id,sequence:r?.id??0,step:r?.step??0,action,
      bet,stakeCents:profile.minCents,selection};
    const result=watchedWager(g,cmd,profile,adapter,()=>undefined,seat);
    seat.played=true;
    g=migrateSave(JSON.parse(JSON.stringify(g)))!;
    expect(g,id).toBeDefined();
    return result;
  };
  if(heat===75 && reels(profile)){
    expect(g.pit?.warning,id).toBe('host');
    expect(warningReply(g,seat,'leave')).toBe(true);
    expect(()=>play(),id).toThrow(/Primrose/);
    expect(g.wagers).toEqual({});
    return;
  }
  if(heat===75 && profile.gameId!=='poker-room'){
    expect(g.pit?.warning,id).toBe('backoff');
    expect(warningReply(g,seat,'flat'),id).toBe(true);
  }
  let r=play();
  for(let n=0;r.grossCents===undefined;n++){
    expect(n,id).toBeLessThan(2000);
    g.ticks=Math.max(g.ticks,Number(r.privateState.dueTick??0));
    const priority=['No insurance','Cash out','Stand','House way','Draw','Surrender','Fold','Reveal','Redeem','Roll'];
    r=play(priority.find(a=>r.actions.includes(a))??r.actions[0]!);
  }
  expect(g.balanceCents,id).toBe(freshRun(seed).balanceCents-r.stakeCents+r.grossCents);
  if(profile.gameId==='poker-room')expect(g.heat,id).toBe(heat);
  return {balance:g.balanceCents,cards:r.pieces,paid:r.grossCents,stake:r.stakeCents};
}

it('runs every real program through the Heat ledger, preserves the deal on a fresh shoe and enforces the host or agreed stake',()=>{
  for(const id of Object.keys(catalog.profiles)){
    const opening=runProgram(id,0);
    expect(runProgram(id,50),id).toEqual(opening);
    const backedOff=runProgram(id,75);
    if(!reels(resolveProfile(id)!))expect(backedOff,id).toEqual(opening);
  }
});

it('describes only relevant table options, without reading a private draw or giving away the count',()=>{
  const help=(id:string)=>reportNotes({station:'test',profile:resolveProfile(id)!,table:true,played:false})
    .map(([,label])=>label).join(' ');
  expect(help('pantanal-stud')).toMatch(/Read flash.*progressive/);
  expect(help('open-pai-gow')).not.toContain('Read flash');
  expect(help('salon-prive')).toContain('leaf');
  expect(help('mini-baccarat')).not.toContain('leaf');
  expect(help('yuzu-collector')).toContain('80%');
  expect(help('lily-pad-link')).toContain('5%');
  expect(help('keno')).not.toMatch(/count|flash|shoe/);
  expect(help('holdem')).toContain('exempt');
});
