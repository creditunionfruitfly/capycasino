import features from '../../data/flags.json' with { type: 'json' };
import { vipAllowed } from '../debt/vip.ts';
import { cashOutCue } from '../audio/resort-audio.ts';
import { PlayClock } from '../core/clock.ts';
import { cashOutTotals, pendingWagers } from '../core/player-run.ts';
import { resolveProfile } from '../games/floor-catalog.ts';
import type { RunSession } from '../main.ts';
import type { Station } from './resort-seating.ts';
import type { Point } from './seat-path.ts';

export type Cashier = {id: 'main' | 'vip'; label: string; position: Point; target: Station['target']};
const originalCounters: Cashier[] = [
  { id: 'main', label: 'Cashier Cage', position: [-11.8,22.85], target: [-11.8,1.45,25.28] },
  { id: 'vip', label: 'VIP Cashier', position: [-7.9,-22.9], target: [-6.3,1.45,-24.91] },
];

/** Share the aisle routes and pointer hit test with games, without adding a seat or wager. */
export function cashierStations(query: URLSearchParams, visit: (label: string, id: Cashier['id']) => void, counters = originalCounters): Station[] {
  if (!query.get('flags')?.split(',').includes('cash-out') &&
    !features.flags.some(f => f.id === 'cash-out' && f.enabled)) return [];
  return counters.map(({ id, label, position, target }) => {
    const [x,,z] = target, [u,v] = position;
    const yaw = Math.atan2(x-u,z-v);
    const wide = Math.abs(x-u) < Math.abs(z-v);
    const w = wide ? 1.65 : .8, h = wide ? .8 : 1.65;
    return { id: 'cashier-'+id, kind: 'counter', label, target, visit: () => visit(label,id),
      bounds: [(x+u)/2-w,.6,(z+v)/2-h,(x+u)/2+w,2.4,(z+v)/2+h],
      seats: [{ position, exit: position, yaw }] };
  });
}

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const dollars = new Intl.NumberFormat('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const money = (cents: number) => 'CB$ ' + dollars.format(cents/100);
const duration = (seconds: number) => (seconds >= 60 ? Math.floor(seconds/60)+'m ' : '') + seconds%60+'s';

function nextStep({ actions, dueTick }: ReturnType<typeof pendingWagers>[number], ticks: number) {
  if (dueTick !== undefined) {
    const seconds = Math.ceil((dueTick-ticks) / PlayClock.hz);
    if (seconds <= 0) return 'The result is ready. Check the receipt.';
    return 'Result in '+duration(seconds)+' of play.';
  }
  if (actions.includes('Cash out')) return 'Cash out your stack at the table first.';
  if (actions.includes('Roll')) return 'Roll until all working bets settle.';
  if (actions.includes('Next hand')) return 'Play the next tournament hand.';
  if (actions.includes('Draw') && actions.some(action => /^(Hold|Release) \d+$/.test(action)))
    return 'Check the held cards, then choose Draw.';
  return 'Finish your hand · '+actions.slice(0,3).join(' / ');
}

export function bindCage(session: RunSession, go: (station: string, profile: string) => boolean,
  title: () => void, register: () => void, resume: () => void, signOff?: (signal: AbortSignal) => string,
  repay?: (site:'cashier-vip'|'cashier-main', refresh:()=>void)=>void) {
  const dialog = element<HTMLDialogElement>('cashier'), error = element('cashier-error');
  const back = element<HTMLButtonElement>('cashier-back'), confirm = element<HTMLButtonElement>('cashier-confirm');
  const again = element<HTMLButtonElement>('gazette-new'), list = element('cashier-pending');
  let saving = false, closing: AbortController | undefined;
  const pay = document.createElement('button');
  pay.id='cashier-pay'; pay.type='button';pay.textContent='Repay debt'; pay.hidden=true;
  element('cashier-error').before(pay);
  function show(desk = 'Resort edition', id:Cashier['id']='main') {
    if(id==='vip' && session.rope && !vipAllowed(session.current.data)){dialog.close();return;}
    closing?.abort();
    const { cashOut, name, seed, ticks, balanceCents, bestScoreCents, runNumber, wagers } = session.current.data;
    const totals = cashOut ?? cashOutTotals(balanceCents, session.current.data.ledger?.owed);
    const pending = pendingWagers(wagers);
    dialog.classList.toggle('gazette', !!cashOut);
    dialog.setAttribute('aria-describedby', pending.length ? 'cashier-note' : 'cashier-note cashier-account');
    element('cashier-desk').textContent = desk;
    element('cashier-edition').textContent = 'Run № '+runNumber;
    element('cashier-title').textContent = cashOut ? 'Capy Gazette' : pending.length ? 'Open wagers' : 'Cash out?';
    element('cashier-note').textContent = cashOut ? name+' cashed out after '+duration(Math.ceil(ticks/PlayClock.hz))+' of play.'
      : pending.length ? 'Finish these wagers before you cash out. Play time pauses here.'
      : 'This ends your run and saves your score on this device. CB$ has no cash value.';
    element('cashier-account').hidden = !!pending.length;
    element('cashier-balance').textContent = money(totals.balanceCents);
    element('cashier-debt').textContent = money(totals.debtCents);
    element('cashier-score').textContent = money(totals.scoreCents);
    element('cashier-record').hidden = bestScoreCents === null;
    element('cashier-best').textContent = bestScoreCents === null ? '' : money(bestScoreCents);
    element('cashier-seed').hidden = again.hidden = !cashOut;
    element('cashier-seed').querySelector('bdi')!.textContent = seed;
    pay.hidden = !repay || !!cashOut || !totals.debtCents;
    pay.onclick = () => { if (!saving && !pay.hidden) repay?.(`cashier-${id}`,()=>show(desk,id)); };
    list.hidden = !pending.length;
    list.replaceChildren(...pending.map(wager => {
      const item = document.createElement('li'), button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Return to '+(resolveProfile(wager.profileId)?.title ?? wager.station);
      button.onclick = () => {
        if (go(wager.station, wager.profileId)) dialog.close();
        else error.textContent = 'No clear path to this station. Try the Directory from another aisle.';
      };
      item.append(button, nextStep(wager, ticks));
      return item;
    }));
    error.textContent = '';
    back.textContent = cashOut ? 'Return to title' : 'Cancel';
    confirm.hidden = !!cashOut || !!pending.length;
    confirm.onclick = async () => {
      if (saving || cashOut || pending.length) return;
      saving = confirm.disabled = back.disabled = true;
      const saved = await session.cashOut(balanceCents);
      saving = confirm.disabled = back.disabled = false;
      if (saved) {
        title(); show();
        // A Gazette opened from a save is a reprint. Only a new edition sounds.
        closing = new AbortController();
        const caption = document.createElement('span');
        caption.setAttribute('role', 'status');
        element('cashier-note').append(caption);
        caption.textContent = ' ' + (signOff?.(closing.signal) ?? cashOutCue.caption);
      } else {
        show(desk,id);
        error.textContent = element('save-notice').textContent || 'The balance changed. Review the totals and try again.';
      }
    };
    if (!dialog.open) dialog.showModal();
    (cashOut ? again : back).focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }
  again.onclick = () => { dialog.close(); register(); };
  back.onclick = () => dialog.close();
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  dialog.onclose = () => { closing?.abort(); resume(); };
  return { show, dialog };
}
