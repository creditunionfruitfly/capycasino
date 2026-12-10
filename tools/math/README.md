# House-edge harness

M0-4 adds exact enumeration and seeded Monte Carlo checks under `tests/math/`. Start with the single-zero wheel and compare expected net loss per unit wagered with the rounded target in `data/games.json`. Document the rounding and sampling tolerances separately. The default sample is one million rounds per game. Set `MATH_ROUNDS` to change it. The nightly workflow requests twenty million. Until M0-4 the math scripts accept an empty suite.
