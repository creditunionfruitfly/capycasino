import { PlayClock } from '../core/clock.ts';
import { createRng } from '../core/rng.ts';
import { seatPaths, type Point } from './seat-path.ts';
import type { Layout, Rect } from './navigation.ts';

export interface Post {
  id: string;
  actor: string;
  relief: string;
  duty: string;
  gameIds: string[];
  position: number[];
  approach: number[];
  yaw: number;
}
interface Resident {
  actor: string;
  appearance?: string;
  position: number[];
  yaw: number;
  action: string;
  route?: number[][];
  height?: number;
}
export interface Roster {
  handoffSeconds: number;
  boothSeconds: number;
  bossShiftSeconds?: number;
  reliefRoom?: number[];
  stations: Post[];
  residents: Resident[];
  specialistCircuit?: {actor:string; posts:string[]; dwellSeconds:number; route?: number[][]};
  cheeseRoute: {position: number[]; yaw?: number; height?: number}[];
}
export interface CastPose {
  actor: string;
  appearance: string;
  position: Point;
  height: number;
  yaw: number;
  action: string;
  time: number;
  station?: string;
  fixture?: string;
}
const ambientActions: Record<string,string[]> = {
  patrol:['arms-crossed','earpiece-touch','stare'], 'in-step-walk':['idle','door-point'],
  'tray-glide':['serve','take-order','tray-spin'], 'read-paper':['read-paper','nod-off','door-point'],
  welcome:['welcome','guide-guest'], count:['count','stamp','slide-rack'],
  'clipboard-tap':['clipboard-tap','stamp-timecard'], 'cigar-puff':['cigar-puff','smoke-ring','bored-yawn'],
  'ash-tap':['ash-tap','cigar-puff','smoke-ring'], hop:['land','hop','hop','fly-off'],
};
const hz = PlayClock.hz;
const point = (p: number[]): Point => [p[0]!,p[1]!];
const distance = (a: number[], b: number[]) => Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);
function move(from: number[], to: number[], fraction: number): Point {
  return [from[0]!+(to[0]!-from[0]!)*fraction,from[1]!+(to[1]!-from[1]!)*fraction];
}
function bearing(from: number[], to: number[]) { return Math.atan2(to[0]!-from[0]!,to[1]!-from[1]!); }

/** Crew routes reserve the standing dealers' working marks in addition to furniture. */
function staffAisles(layout:Layout,roster:Roster,reserved:Point[]=[]) {
  const occupied=[...roster.stations.map(s=>s.position),...reserved].map((position):Rect=>{
    const [x,z]=point(position);return [x-.36,z-.36,x+.36,z+.36];
  });
  return seatPaths({...layout,colliders:[...layout.colliders,...occupied]}).route;
}
/** Sampling a saved tick is sufficient even if the actor has never been streamed. */
export function staffSchedule(roster: Roster, seed: string, layout?:Layout) {
  const aisle=layout ? staffAisles(layout,roster) : undefined;
  const staff = createRng(seed).fork('resort-staff');
  const circuit=roster.specialistCircuit;
  const order = roster.stations.map((post,index) => ({index, rank:staff.fork(post.id).next()}))
    .filter(({index})=>!circuit?.posts.includes(roster.stations[index]!.id))
    .sort((a,b) => a.rank-b.rank).map(item => item.index);
  const phases = new Map<string,number>();
  const phase = (id: string) => {
    if (!phases.has(id)) phases.set(id,staff.fork('gesture:'+id).range(0,90));
    return phases.get(id)!;
  };
  function pose(actor: string, pos: number[], yaw: number, action: string, time: number): CastPose {
    return {actor,appearance:actor,position:point(pos),height:0,yaw,action,time};
  }
  function routeThrough(stops:number[][],route=aisle) {
    return [stops[0]!,...stops.slice(1).flatMap((to,i)=>route?.(point(stops[i]!),point(to))??[to])];
  }
  const patrols=new Map(roster.residents.filter(r=>r.route?.length).map(r=>{
    const stops=[r.position,...r.route!];
    if (distance(stops.at(-1)!,r.position)>.001) stops.push(r.position);
    return [r.actor,routeThrough(stops).slice(0,-1)];
  }));
  function patrol(p: CastPose, route: number[][], seconds: number, walk: string, speed: number, dwell: number) {
    const lengths = route.map((from,i) => distance(from,route[(i+1)%route.length]!)/speed);
    let t = seconds % (lengths.reduce((a,b)=>a+b,0) + route.length*dwell);
    for (const [i,from] of route.entries()) {
      const to = route[(i+1)%route.length]!;
      p.position=point(from); p.yaw=bearing(from,to);
      if (t<dwell) return;
      t-=dwell;
      if (t<lengths[i]!) { p.position=move(from,to,t/lengths[i]!); p.action=walk; p.time=t; return; }
      t-=lengths[i]!;
    }
  }
  const tusk=roster.residents.find(r=>r.actor==='mrs-tusk');
  const marlowe=roster.residents.find(r=>r.actor==='mr-marlowe');
  const bossShift=roster.bossShiftSeconds??1200;
  const meeting=tusk ? [tusk.position[0]!-.68,tusk.position[1]!] : [];
  const toPit=tusk&&marlowe ? routeThrough([marlowe.position,meeting]) : [];
  const toOffice=tusk&&marlowe ? routeThrough([tusk.position,marlowe.position]) : [];
  const duration=(route:number[][])=>route.slice(1).reduce((t,p,i)=>t+distance(route[i]!,p)/.8,0);
  // Supporting staff enter through the office corridor. The optional room
  // mark lets a later floor pack move that doorway without changing rotations.
  const reliefRoom=roster.reliefRoom??(marlowe && [marlowe.position[0]!+.45,marlowe.position[1]!+.17]);
  const gates=roster.stations.map(post=>{
    const len=distance(post.position,post.approach);
    const bx=(post.approach[0]!-post.position[0]!)/len,bz=(post.approach[1]!-post.position[1]!)/len;
    const at=(back:number,lateral:number):Point=>[
      post.position[0]!+back*bx-lateral*bz,post.position[1]!+back*bz+lateral*bx,
    ];
    const exit=at(Math.max(.95,len),0);
    const candidates=[.78,-.78].map(side=>{
      const waiting=at(.14,side),entry=at(Math.max(.95,len),side);
      const others=roster.stations.filter(s=>s!==post);
      const clearance=Math.min(...others.map(s=>Math.min(distance(waiting,s.position),distance(entry,s.position))));
      const accessible=!aisle || !reliefRoom || !!aisle(point(reliefRoom),entry);
      return {waiting,entry,exit,score:clearance+(accessible?1000:0)};
    });
    return candidates.sort((a,b)=>b.score-a.score)[0]!;
  });
  const namedWaiting=gates.flatMap((g,i)=>{
    const id=roster.stations[i]!.actor;
    return /^(staff|relief)-/.test(id)||id===circuit?.actor?[]:[{id,position:g.entry}];
  });
  const reservedRoutes=new Map<string,ReturnType<typeof staffAisles>>();
  function routeFor(id:string) {
    if(!layout)return;
    const key=namedWaiting.some(n=>n.id===id)?id:'';
    if(!reservedRoutes.has(key))reservedRoutes.set(key,staffAisles(layout,roster,namedWaiting.filter(n=>n.id!==key).map(n=>n.position)));
    return reservedRoutes.get(key);
  }
  const reliefRoutes=gates.map((g,i)=>{
    const route=routeFor(roster.stations[i]!.actor);
    const inbound=reliefRoom?routeThrough([reliefRoom,g.entry],route):[g.entry];
    const outbound=reliefRoom?routeThrough([g.exit,reliefRoom],route):[g.exit];
    return {inbound,outbound,arrival:duration(inbound),departure:duration(outbound)};
  });
  const circuitRoutes=circuit ? [0,1].map(i=>{
    const origin=roster.stations.findIndex(s=>s.id===circuit.posts[i]);
    const destination=roster.stations.findIndex(s=>s.id===circuit.posts[1-i]);
    const marks=i===0?circuit.route??[]:[...(circuit.route??[])].reverse();
    return routeThrough([gates[origin]!.exit,...marks,gates[destination]!.entry]);
  }) : [];
  const inbound=duration(toPit),outbound=duration(toOffice);
  function walkRoute(p:CastPose,route:number[][],elapsed:number,action:string) {
    let t=elapsed;
    for(let i=1;i<route.length;i++) {
      const from=route[i-1]!,to=route[i]!,leg=distance(from,to)/.8;
      if(t<leg){
        p.position=move(from,to,t/leg);p.yaw=bearing(from,to);p.action=action;p.time=elapsed;return;
      }
      t-=leg;
    }
    p.position=point(route.at(-1)!);
  }
  function boss(p:CastPose,seconds:number) {
    const period=Math.floor(seconds/bossShift), t=seconds%bossShift;
    if((p.actor==='mrs-tusk')===(period%2===0)){
      if(t<1 && period>0){
        p.position=move(meeting,tusk!.position,t);p.yaw=bearing(meeting,tusk!.position);p.action='patrol';return;
      }
      const route=patrols.get(tusk!.actor)!;
      const lap=duration([...route,route[0]!])+route.length*8;
      const work=bossShift-1;
      // Finish a whole number of laps at the meeting point when the relief arrives.
      const local=Math.max(0,t-1)*Math.floor(work/lap)*lap/work;
      p.action=ambientActions.patrol![Math.floor(seconds/7)%3]!;
      patrol(p,route,local,'patrol',.8,8);
    } else if(t<outbound && period>0) walkRoute(p,toOffice,t,'patrol');
    else if(t>bossShift-inbound) walkRoute(p,toPit,t-bossShift+inbound,'patrol');
    else {p.position=point(marlowe!.position);p.yaw=marlowe!.yaw;p.action='clipboard-note';}
  }
  const booths=roster.cheeseRoute;
  const segments=booths.slice(1).map((k,i)=>distance(booths[i]!.position,k.position)/.8);
  const travel=segments.reduce((a,b)=>a+b,0), leg=roster.boothSeconds+travel;
  function cheese(p: CastPose, seconds: number) {
    if (!booths.length) return;
    const reverse=Math.floor(seconds/leg)%2===1;
    const end=reverse?booths.length-1:0;
    let t=seconds%leg;
    p.position=point(booths[end]!.position); p.height=booths[end]!.height??0; p.yaw=booths[end]!.yaw??p.yaw;
    if (t<roster.boothSeconds) {
      p.action=['booth-sit','count-bills','coin-flip','slow-beckon','envelope-slide'][Math.floor(t/9)%5]!;
      p.time=t%9;
      if(t>roster.boothSeconds-2){p.action='stand-from-stool';p.time=(t-roster.boothSeconds+2)*1.9;}
      else if(t<2 && seconds>=leg){p.action='sit-on-stool';p.time=t*1.9;}
      return;
    }
    t-=roster.boothSeconds;
    for (let n=0;n<segments.length;n++) {
      const i=reverse?end-n:n, j=reverse?i-1:i+1;
      const from=booths[i]!,to=booths[j]!,duration=segments[Math.min(i,j)]!;
      if (t<duration) {
        const f=t/duration;
        p.position=move(from.position,to.position,f); p.yaw=bearing(from.position,to.position);
        p.height=(from.height??0)*(1-f)+(to.height??0)*f; p.action='swagger'; p.time=seconds; return;
      }
      t-=duration;
    }
  }
  return (ticks: number) => {
    const seconds=ticks/hz, shift=Math.floor(seconds/roster.handoffSeconds), elapsed=seconds%roster.handoffSeconds;
    const poses: CastPose[]=[];
    // A specialist departs after four ordinary five-minute slots and takes
    // the next global handoff at the destination. Other posts keep rotating.
    const period=circuit ? Math.round(circuit.dwellSeconds/roster.handoffSeconds)+1 : 1;
    const within=shift%period, leg=Math.floor(shift/period);
    const ordinary=(n:number)=>circuit ? Math.floor(n/period)*(period-2)+Math.min(n%period,period-2) : n;
    const transit=circuit && within===period-1;
    for (const [index,post] of roster.stations.entries()) {
      const circuitIndex=circuit?.posts.indexOf(post.id)??-1;
      let on:string,off:string,previous:boolean,next:boolean;
      if (circuit && circuitIndex>=0) {
        const supporting=post.actor===circuit.actor?post.relief:post.actor;
        const active=leg%2===circuitIndex && !transit;
        on=active?circuit.actor:supporting; off=active?supporting:circuit.actor;
        previous=shift>0 && leg%2===circuitIndex && (within===0 || within===period-1);
        next=(within===period-2 && leg%2===circuitIndex) || (!!transit && leg%2!==circuitIndex);
      } else {
        const rotation=order.indexOf(index), changes=ordinary(shift);
        const swaps=Math.floor((changes+order.length-1-rotation)/order.length);
        [on,off]=swaps%2 ? [post.relief,post.actor] : [post.actor,post.relief];
        previous=shift>0 && ordinary(shift-1)!==changes && (changes-1)%order.length===rotation;
        next=ordinary(shift+1)!==changes && changes%order.length===rotation;
      }
      const clock=seconds+phase(on);
      const ambient=['scan','greet','prepare','scan'];
      const dealer=pose(on,post.position,post.yaw,ambient[Math.floor(clock/6)%ambient.length]!,clock%6);
      dealer.station=post.id;
      const leaving=previous && elapsed<5;
      const arriving=next && elapsed>=roster.handoffSeconds-5;
      const gate=gates[index]!;
      const spare=pose(off,gate.entry,post.yaw,'idle',seconds+phase(off));
      // Both dealers remain identifiable during the exchange. The incoming
      // dealer waits beside the rail while the outgoing dealer clears paws.
      const side=gate.waiting;
      if (arriving) {
        const t=elapsed-roster.handoffSeconds+5;
        spare.position=move(gate.entry,side,Math.min(1,t/3));
        spare.yaw=t<3?bearing(gate.entry,side):post.yaw;
        spare.action=t<3?'walk':'clear-hands'; spare.time=t<3?t:t-3;
        if (t>=3) { dealer.action='clear-hands'; dealer.time=t-3; }
      } else if (leaving) {
        dealer.position=move(side,post.position,Math.min(1,Math.max(0,elapsed-1.2))); dealer.action='step-in'; dealer.time=elapsed;
        spare.position=move(post.position,gate.exit,Math.min(1,elapsed/1.2));
        spare.yaw=bearing(post.position,gate.exit); spare.action='tap-out'; spare.time=elapsed;
        if(elapsed>2 && !/^(staff|relief)-/.test(off) && off!==circuit?.actor) {
          spare.position=move(gate.exit,gate.entry,Math.min(1,(elapsed-2)/2));
        }
      }
      poses.push(dealer);
      const support=/^(staff|relief)-/.test(off), route=reliefRoutes[index]!;
      const approachAt=roster.handoffSeconds-5-route.arrival;
      const inbound=support && next && elapsed>=approachAt && !arriving;
      const outbound=support && previous && elapsed>=5 && elapsed<5+route.departure;
      if(inbound)walkRoute(spare,route.inbound,elapsed-approachAt,'brisk-walk');
      if(outbound)walkRoute(spare,route.outbound,elapsed-5,'brisk-walk');
      if (arriving || leaving || inbound || outbound || (!support && off!==circuit?.actor)) poses.push(spare);
    }
    if (circuit && transit && elapsed>=5 && elapsed<roster.handoffSeconds-5) {
      const to=roster.stations.find(s=>s.id===circuit.posts[1-leg%2])!;
      const route=circuitRoutes[leg%2]!;
      const walking=pose(circuit.actor,to.approach,to.yaw,'idle',elapsed);
      walkRoute(walking,route,elapsed-5,'brisk-walk');
      poses.push(walking);
    }
    for (const r of roster.residents) {
      const id=r.actor, localTime=seconds+phase(id);
      const p=pose(id,r.position,r.yaw,r.action,localTime);
      p.appearance=r.appearance??id; p.height=r.height??0;
      if (id==='the-big-cheese') cheese(p,seconds);
      else if(tusk && marlowe && (r===tusk||r===marlowe)) boss(p,seconds);
      else {
        const sequence=ambientActions[r.action];
        if (sequence) { p.action=sequence[Math.floor(localTime/6)%sequence.length]!; p.time=localTime%6; }
        if (r.route?.length) {
          const walk=r.actor==='lime'?'tray-glide':r.action;
          const route=patrols.get(r.actor)!;
          patrol(p,route,localTime,walk,.8,8);
        }
      }
      poses.push(p);
    }
    return poses;
  };
}
