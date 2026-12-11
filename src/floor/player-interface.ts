import { limitName, lossLimit, type PlayerRun } from '../core/player-run.ts';
import { createRng } from '../core/rng.ts';
import heat from '../../data/heat.json' with { type: 'json' };

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const money = new Intl.NumberFormat('en-US');

export function bindPlayerHud() {
  const name = element('player-name'), balance = element('player-balance');
  const eye = element('heat-eye'), value = element('heat-value'), meter = element<HTMLMeterElement>('heat-meter');
  const losses = element('loss-count'), tray = element('ashtray');
  let lastBalance: number, lastHeat: number, lastRemaining: number;
  return (run: PlayerRun) => {
    const data = run.data;
    if (name.textContent !== data.name) name.textContent = data.name;
    if (data.balanceCents !== lastBalance) {
      balance.textContent = `CB$ ${money.format(data.balanceCents / 100)}`;
      lastBalance = data.balanceCents;
    }
    if (data.heat !== lastHeat) {
      const levels = heat.thresholds;
      const stage = [levels.noticed, levels.watched, levels.backedOff, levels.surround].filter(n => data.heat >= n).length;
      eye.dataset.stage = String(stage);
      value.textContent = `Heat ${data.heat}`;
      meter.value = data.heat;
      lastHeat = data.heat;
    }
    const left = run.lossesRemaining;
    if (left !== lastRemaining) {
      losses.textContent = `${left} of ${lossLimit} poker losses left`;
      for (const [i, stub] of Array.from(tray.children).entries()) stub.classList.toggle('spent', i < data.consecutiveLosses);
      lastRemaining = left;
    }
  };
}

export function bindWelcome() {
  const dialog = element<HTMLDialogElement>('welcome'), form = element<HTMLFormElement>('guest-form');
  const field = element<HTMLInputElement>('guest-name'), submit = form.querySelector('button[type=submit]') as HTMLButtonElement;
  function limitInput() {
    const limited = limitName(field.value);
    if (field.value !== limited) field.value = limited;
    field.setCustomValidity('');
  }
  field.oninput = event => { if (!(event as InputEvent).isComposing) limitInput(); };
  field.addEventListener('compositionend',limitInput);
  return (candidate: PlayerRun, note: string, save: () => Promise<boolean>, enter: () => void, back: () => void) => {
    const roll = createRng(candidate.data.seed).fork('guest-register');
    const names = ['Clover','Maple','Basil','Juniper','Pepper','Fig','Pippin','Miso','Yuzu','Nutmeg','Clementine','Waffles'];
    element('run-seed').textContent = candidate.data.seed;
    element('replace-note').hidden = !note;
    element('replace-note').textContent = note;
    field.value = ''; field.setCustomValidity('');
    element('roll-name').onclick = () => {
      field.value = roll.pick(names.filter(name => name !== field.value));
      field.setCustomValidity(''); field.focus(); field.select();
    };
    let saving = false;
    const cancel = () => { if (!saving) { dialog.close(); back(); } };
    dialog.oncancel = event => { event.preventDefault(); cancel(); };
    element('cancel-name').onclick = cancel;
    form.onsubmit = async event => {
      event.preventDefault();
      if (saving) return;
      if (!candidate.setName(field.value)) {
        field.setCustomValidity('Enter a name or choose Random name.'); field.reportValidity(); return;
      }
      saving = true;
      submit.disabled = true;
      try {
        if(!await save()){
          element('replace-note').textContent='This run could not be saved. Retry, or return and reload.';
          element('replace-note').hidden=false;return;
        }
      } finally { submit.disabled = false; saving=false; }
      dialog.close(); enter();
    };
    dialog.showModal(); field.focus();
  };
}
