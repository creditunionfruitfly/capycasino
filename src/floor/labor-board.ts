import catalog from '../../data/jobs.json' with { type: 'json' };
import { ticksPerMinute } from '../core/player-run.ts';
import { assetUrl } from '../core/assets.ts';

export function bindLaborBoard() {
  const dialog = document.querySelector<HTMLDialogElement>('#labor-board')!;
  const grid = dialog.querySelector<HTMLElement>('#labor-gigs')!;
  const name = dialog.querySelector<HTMLElement>('#labor-name')!;
  const status = dialog.querySelector<HTMLElement>('#labor-status')!;
  const prompt = dialog.querySelector<HTMLElement>('#labor-prompt')!;
  const limit = dialog.querySelector<HTMLElement>('#labor-limit')!;
  const instruction = prompt.textContent;
  let selected: HTMLButtonElement | undefined;
  dialog.querySelector<HTMLButtonElement>('#close-labor')!.onclick = () => dialog.close();

  function createCards() {
    for (const job of catalog.jobs) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      const art = document.createElement('img');
      art.alt = '';
      art.width = 256;
      art.height = 192;
      art.src = assetUrl(job.thumbnail.replace(/^assets\//, ''));
      const label = document.createElement('span');
      label.textContent = job.displayName;
      button.append(art, label);
      button.onclick = () => {
        selected?.setAttribute('aria-pressed', 'false');
        selected = button;
        button.setAttribute('aria-pressed', 'true');
        name.textContent = job.displayName;
        status.hidden = job.status !== 'coming-soon';
        prompt.textContent = job.prompt;
      };
      grid.append(button);
    }
  }

  return { dialog, open(cooldownTicks: number) {
    const { maxConsecutiveGigs, cooldownMinutes } = catalog.workLimit;
    limit.textContent = `After ${maxConsecutiveGigs} shifts, take a ${cooldownMinutes}-minute break in play time.`;
    if (cooldownTicks > 0) limit.textContent += ` ${Math.ceil(cooldownTicks / ticksPerMinute)} min remaining.`;
    if (!grid.childElementCount) createCards();
    selected?.setAttribute('aria-pressed', 'false');
    selected = undefined;
    name.textContent = '';
    status.hidden = true;
    prompt.textContent = instruction;
    dialog.showModal();
    grid.querySelector('button')!.focus();
  } };
}
