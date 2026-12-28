import { economyOptions, simulateEconomy } from './economy-sim.ts';

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  console.log('npm run sim:economy -- [--seed TEXT] [--runs N | --count N]   (default black-ledger, 2100 total runs)');
} else {
  try {
    console.log(JSON.stringify(simulateEconomy(economyOptions(args)), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
