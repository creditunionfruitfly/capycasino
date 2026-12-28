import {expect,it} from 'vitest';
import script from '../../data/enforcers.json' with {type:'json'};
import {frontPage} from '../../src/debt/gazette.ts';
import {freshRun} from '../../src/core/player-run.ts';
import {openBook} from '../../src/debt/ledger.ts';
import {enforcers} from '../../src/battle/types.ts';
import {pit} from '../../src/heat/watch.ts';

it('prints the actual last collector and all five figures with a different punch line for each edition',()=>{
  const g=freshRun('late news');
  g.name='Hazel';
  g.ledger={...openBook(),hands:17,biggest:125050,owed:20000000};
  expect(frontPage(g)).toBeUndefined();
  pit(g).timeOuts=2;
  const quotes=new Set<string>();
  for(const foe of enforcers){
    g.ledger.lastOpponent=foe;
    const print=frontPage(g)!;
    expect(print.headline).toBe('HAZEL SLEEPS WITH THE KOI');
    expect(Object.fromEntries(print.facts)).toMatchObject({
      'Hands played':'17','Biggest win':'CB$ 1,250.50','Time outs served':'2',
      'Debt owed':'CB$ 200,000.00','Final enforcer':print.name,
    });
    const dialogue=script.enforcers[foe];
    expect(new Set(dialogue.approach).size).toEqual(3);
    expect(print.report).toBe(dialogue.headline);
    quotes.add(print.quote);
  }
  expect(quotes.size).toBe(5);
});
