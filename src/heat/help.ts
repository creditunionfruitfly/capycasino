import cfg from '../../data/heat.json' with {type:'json'};
import indices from '../../data/heat-indices.json' with {type:'json'};
import {canFlash} from './flash.ts';
import {reels,type Seat} from './play.ts';
import {usesShoe} from './shoes.ts';

type Note=[number,string];
const {betTracksCount:count,indexPlay,wonging:watch,tableHopping:hop,slotScouting:scout,
  swoop,edgeSortRequest,holeCard,luck}=cfg.signals;

/** Only public rules belong here. Nothing in this guide depends on a
 * hidden count, upcoming payment, dealer card or secret jackpot target. */
export function reportNotes(seat?:Seat):Note[]{
  const p=seat?.profile,notes:Note[]=[];
  if(p?.gameId==='poker-room')return [[0,'Poker pots are exempt. A ticket bought elsewhere can still settle here.']];
  if(!p||seat?.table)notes.push([hop.heat,'Visit '+hop.tables+' different house tables in '+hop.minutes+' minutes.']);
  if(!p||usesShoe(p)){
    notes.push([count.heat,'Match your opening stakes to the count over '+count.window+' hands, spreading at least '+count.minSpread+' to 1.']);
    const entry=!p||seat?.table?'Watch '+watch.watchRounds+' rounds within '+watch.radiusM+
      ' m and sit at +'+watch.sitAtTrueCount+' or higher, or leave':'Leave';
    notes.push([watch.heat,entry+' within '+watch.leaveRounds+' rounds of a drop to '+watch.leaveAtTrueCount+' or lower.']);
  }
  if(!p||cfg.blackjackGames.includes(p.gameId))notes.push([indexPlay.heat,'Make a count-based departure, such as taking insurance at +'+indices.insurance.minimum+' or higher.']);
  if(!p||canFlash(p))notes.push([holeCard.heat,'Choose Read flash when a dealer slips, then play on the card. Ignoring it costs nothing.']);
  if(!p||indices.turnedBack.profiles.includes(p.id))notes.push([edgeSortRequest.heat,'Ask to turn a card. The leaf marks a range for the first Player card.']);
  if(!p||reels(p)){
    notes.push([scout.heatPerPass,'Inspect a meter or pass one bank '+scout.passes+' times in '+scout.minutes+' minutes.']);
    if(!p||p.id==='lily-pad-link'||p.id==='yuzu-collector'){
      const target=p?.id==='lily-pad-link'?'within '+swoop.ceilingWithin*100+'% of a ceiling':
        p?.id==='yuzu-collector'?'at least '+swoop.persistenceFull*100+'% full':'near its ceiling or at least '+swoop.persistenceFull*100+'% full';
      notes.push([swoop.heat,'Take a machine '+target+' within '+swoop.secondsAfterLeave+' seconds of another guest leaving.']);
    }
  }else if(p.sideBets?.Progressive)notes.push([scout.heatPerPass,'Inspect the stud progressive.']);
  notes.push([luck.heat,'A return of '+luck.minMultiple+'× your total stake or more draws attention '+luck.chance*100+'% of the time. One roll per paid receipt.']);
  if(p && cfg.plainGames.includes(p.gameId))notes.push([-cfg.cooling.plainGame,'Stay at this game for '+cfg.cooling.plainGameMinutes+' play minutes after betting.']);
  return notes;
}
