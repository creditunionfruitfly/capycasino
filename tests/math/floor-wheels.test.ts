import {expect,it} from 'vitest';
import {sicGross,rouletteGross,diceWheelBets,moneySegments} from '../../src/games/floor-wheels.ts';
import {crapsAdapter} from '../../src/games/floor-craps.ts';
import {resolveProfile} from '../../src/games/floor-catalog.ts';
import {createRng} from '../../src/core/rng.ts';

it('enumerates all posted roulette spots, with only the American basket and la partage changing their expected return',()=>{
  for(const [id,slots] of [['euro-roulette',37],['vip-roulette',37],['american-roulette',38]] as const){
    const p=resolveProfile(id)!;
    for(const wager of diceWheelBets(p)) {
      const sum=Array.from({length:slots},(_,i)=>rouletteGross(p.gameId,wager,100,i)).reduce((a,b)=>a+b);
      expect(sum).toBe(wager==='Basket'?3500:id==='vip-roulette'&&p.bets.indexOf(wager)<6?3650:3600);
    }
  }
});
it('counts all 216 Sic Bo rolls and all 54 wheel stops independently',()=>{
  const names=resolveProfile('sic-bo')!.bets,gross=new Map(names.map(b=>[b,0]));
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)
    for(const bet of names)gross.set(bet,gross.get(bet)!+sicGross(bet,[a,b,c]));
  expect(gross.get('Small')).toBe(210);expect(gross.get('Big')).toBe(210);
  expect(gross.get('Any triple')).toBe(150);
  expect(gross.get('Specific triple 6')).toBe(151);expect(gross.get('Double 2')).toBe(144);
  expect(gross.get('Two-die combination 2/3')).toBe(180);
  expect(gross.get('Single number 1')).toBe(199);expect(gross.get('Total 4')).toBe(153);
  expect(moneySegments).toHaveLength(54);
  expect(resolveProfile('money-wheel')!.bets.map(label=>moneySegments.filter(s=>s===label).length)).toEqual([24,15,7,4,2,1,1]);
});
it('settles a point and reserved true odds from actual die faces, with no additional draw on restoration',()=>{
  const p=resolveProfile('craps')!,state={sequence:0,memory:{}};
  function roll(a:number,b:number){const rng=createRng('die'),draws=[a,b];return {...rng,int:()=>draws.shift()!};}
  const first=crapsAdapter.start(p,'Pass',500,roll(3,3),state);
  expect(first.actions).toContain('Add odds and roll');
  const round={id:1,step:0,profileId:p.id,stakeCents:500,bet:'Pass',pieces:first.pieces,actions:first.actions!,privateState:first.privateState!};
  const finish=crapsAdapter.act!(p,round,'Add odds and roll',roll(2,4),{...state,memory:first.state!});
  expect(finish.extraStakeCents).toBe(500);expect(finish.grossCents).toBe(2100);
  expect(crapsAdapter.start(p,'Don’t pass',500,roll(6,6),state).grossCents).toBe(500);
  expect(crapsAdapter.start(resolveProfile('crapless')!,'Pass',500,roll(6,5),state).privateState!.point).toBe(11);
});

it('proves line returns independently and samples every standard and crapless point through the settlement table',()=>{
  const n=Number(process.env.MATH_ROUNDS??1_000_000);
  const dice=Array.from({length:36},(_,i)=>[1+Math.floor(i/6),1+i%6]);
  const forced=(a:number,b:number)=>({...createRng('forced'),int:(()=>{let count=0;return ()=>count++?b:a;})()});
  for(const [id,bet,target] of [['craps','Pass',.014141414],['craps','Don’t pass',.013636364],['crapless','Pass',.053824]] as const){
    const p=resolveProfile(id)!,state={sequence:0,memory:{}};
    const start=dice.map(([a,b])=>crapsAdapter.start(p,bet,100,forced(a!,b!),state));
    const transitions=new Map<number,(number|undefined)[]>();
    let exact=0;
    const first=start.map(r=>{
      if(r.grossCents!==undefined){exact+=r.grossCents/100;return -1-r.grossCents/100;}
      const point=Number(r.privateState!.point);
      if(!transitions.has(point)){
        const round={id:1,step:0,profileId:id,stakeCents:100,bet,pieces:r.pieces,actions:r.actions!,privateState:r.privateState!};
        transitions.set(point,dice.map(([a,b])=>crapsAdapter.act!(p,round,'Roll',forced(a!,b!),{...state,memory:r.state!}).grossCents));
      }
      const exits=transitions.get(point)!.filter(v=>v!==undefined);
      exact+=exits.reduce((s,v)=>s+v,0)/(100*exits.length);
      return point;
    });
    exact/=36;expect(1-exact).toBeCloseTo(target,5);
    const rng=createRng('line-reference:'+id+bet);
    let sum=0,sum2=0;
    for(let i=0;i<n;i++){
      const v=first[rng.int(0,35)]!;
      let amount:number|undefined;
      if(v<0)amount=-1-v;
      else {const at=transitions.get(v)!;do{amount=at[rng.int(0,35)];}while(amount===undefined);amount/=100;}
      sum+=amount;sum2+=amount*amount;
    }
    const mean=sum/n;
    expect(Math.abs(mean-exact)).toBeLessThan(4*Math.sqrt((sum2/n-mean*mean)/n));
  }
},120_000);
