# House-edge harness

Run `npm run math` for one million seeded rounds or `npm run math:nightly` for twenty million. `MATH_ROUNDS` overrides the default and must be a positive safe integer. Tests use a dedicated RNG fork and never draw from scene state.

The first engine covers a unit straight-up wager on any single-zero pocket, 0 through 36. Exact enumeration has one +35 net return and 36 returns of -1: expected player net is `(35 - 36) / 37 = -1/37`. The house edge is `1/37 = 2.702702...%`. This rounds to 2.70%, or `0.027` in `data/games.json`; rounding to two decimal percentage points is checked separately from sampling. No rules or target data change.

Sampling compares mean net return with the exact mean using six standard errors, `6 * sqrt(exactVariance / rounds)`. Each pocket count is also checked against its binomial standard deviation with a six-sigma bound. These are statistical diagnostics with a fixed reproducible seed, not a proof of fairness; exhaustive enumeration provides the payout proof. The sample reports rounds, expected net, sampled net and tolerance. No rendering or runtime imports use the harness.
