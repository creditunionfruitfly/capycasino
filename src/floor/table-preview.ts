import type { Station } from './resort-seating.ts';

type Readout = [label: string, detail: string];
interface Preview { title: string; left: Readout; right: Readout; decisions: string[]; showBet?: boolean }

const blackjack: Preview = {
  title:'Blackjack', left:['Your hand · 16','10♠ 6♥'], right:['Dealer · 9 showing','9♦ ▧'], decisions:['Hit','Stand'],
};
const baccarat: Preview = {
  title:'Baccarat', left:['Last player · 6','2♣ 4♥'], right:['Last banker · 7','3♠ 4♦'], decisions:['Player','Banker'],
};
const paiGow: Preview = {
  title:'Pai Gow Poker', left:['Your high / low','Kings / Ace high'], right:['Dealer','Face down'], decisions:['House way','Set hands'],
};

const tables: Preview[] = [
  blackjack, baccarat, paiGow,
  {...blackjack,title:'Free Soak Blackjack'}, {...blackjack,title:'Yuzu 21',left:['Your hand · 16','J♠ 6♥']},
  {...baccarat,title:'Lily Pad Baccarat'},
  {title:'Roulette',showBet:true,left:['Your bet','Choose a bet'],right:['Last pocket','17 · Black'],decisions:['Red','Black']},
  {title:'Sic Bo',showBet:true,left:['Your bet','Choose a bet'],right:['Last roll · 9','2 · 3 · 4'],decisions:['Small','Big']},
  {title:'Poker',left:['Your hand','A♣ J♦'],right:['Flop','K♥ 7♠ 2♣'],decisions:['Check','Bet']},
  {title:'Tri-Paw Poker',left:['Your hand','K♥ 8♣ 4♠'],right:['Dealer','Face down'],decisions:['Play','Fold']},
  {title:"Hot Spring Hold'em",left:['Your hand','Q♦ 9♠'],right:['Flop','A♣ 6♦ 2♥'],decisions:['Check','Raise']},
  {title:'Let It Soak',left:['Your hand','J♣ J♦ 4♥'],right:['Community','Face down'],decisions:['Let ride','Pull back']},
  {title:'Pantanal Stud',left:['Your hand','8♣ 8♥'],right:['Community','Face down'],decisions:['Raise','Fold']},
  {...paiGow,title:'Open Pai Gow',right:['Dealer high / low','Pair of aces / Tens']},
  {title:'Capy War',left:['Your card','9♣'],right:['Dealer · Tie','9♥'],decisions:['War','Surrender']},
];
const byLabel = new Map(tables.map(game => [game.title.toUpperCase(),game]));
const electronic: Preview = {...baccarat,title:'Electronic Baccarat'};

export function previewFor(station: Pick<Station,'kind'|'label'>) {
  if (station.kind === 'terminal' && station.label === 'Electronic Tables') return electronic;
  return station.kind === 'table' ? byLabel.get(station.label.toUpperCase()) : undefined;
}

const chips = [5,25,100,500,1000,5000,25000];
const suits: Record<string,string> = {'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'};
const ranks: Record<string,string> = {A:'Ace',K:'King',Q:'Queen',J:'Jack'};

function readout([label,detail]: Readout) {
  const field = document.createElement('div'), caption = document.createElement('small'), value = document.createElement('strong');
  caption.textContent = label;
  if (/[♠♥♦♣]/u.test(detail)) {
    for (const token of detail.split(' ')) {
      const card = document.createElement('span'), suit = suits[token.slice(-1)], rank = token.slice(0,-1);
      card.className = 'preview-card';
      card.dataset.suit = suit ?? 'hidden';
      card.setAttribute('role','img');
      card.setAttribute('aria-label',suit ? (ranks[rank] ?? rank)+' of '+suit : 'Face-down card');
      card.textContent = token;
      value.append(card);
    }
  } else value.textContent = detail;
  field.append(caption,value);
  return field;
}

export function bindTablePreview() {
  const panel = document.getElementById('table-preview')!, title = panel.querySelector('h2')!;
  const fields = document.getElementById('preview-fields')!, decisions = document.getElementById('preview-decisions')!;
  const chip = panel.querySelector('select')!, wager = panel.querySelector('output')!;
  const add = document.getElementById('preview-add')!, clear = document.querySelector<HTMLButtonElement>('#preview-clear')!;
  let game: Preview | undefined, stake = 0;
  for (const amount of chips) chip.add(new Option(amount.toLocaleString('en-US'),String(amount)));
  function setWager(amount: number) {
    stake = amount;
    wager.value = 'CB$ '+amount.toLocaleString('en-US');
    clear.disabled = amount === 0;
  }
  function choose(label: string) {
    if (game?.showBet) fields.querySelector('strong')!.textContent = label;
    for (const button of decisions.querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.textContent === label));
    }
  }
  add.onclick = () => setWager(stake + Number(chip.value));
  clear.onclick = () => setWager(0);
  return {
    seat(station?: Station) {
      game = station && previewFor(station);
      panel.hidden = !game;
      chip.selectedIndex = 0;
      setWager(0);
      title.textContent = game?.title ?? '';
      if (!game) {
        fields.replaceChildren();
        decisions.replaceChildren();
        return;
      }
      fields.replaceChildren(readout(game.left),readout(game.right));
      decisions.replaceChildren(...game.decisions.map(label => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('aria-pressed','false');
        if (label === 'Hit' || label === 'Stand') button.setAttribute('aria-keyshortcuts',label[0]!);
        button.onclick = () => choose(label);
        return button;
      }));
    },
    shortcut(event: KeyboardEvent) {
      if (!game || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
      const number = Number(event.key);
      if (Number.isInteger(number) && number >= 1 && number <= chips.length) chip.selectedIndex = number-1;
      else {
        const action = {h:'Hit',s:'Stand'}[event.key.toLowerCase()];
        if (!action || !game.decisions.includes(action)) return false;
        choose(action);
      }
      return true;
    },
  };
}
