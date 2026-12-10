import economy from '../../data/economy.json' with { type: 'json' };
import debt from '../../data/debt.json' with { type: 'json' };
import games from '../../data/games.json' with { type: 'json' };
import jobs from '../../data/jobs.json' with { type: 'json' };

export function economySummary() {
  return {
    startingBalance: economy.startingBalance,
    spotAmount: debt.spot.amount,
    games: games.games.length,
    jobs: jobs.jobs.length,
    wages: jobs.wages,
  };
}
