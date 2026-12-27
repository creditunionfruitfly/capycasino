# 0004 · Allow an hour for the expanded browser suite

27 December 2026 · M4-2

## Evidence

The [west concourse check](https://github.com/creditunionfruitfly/capycasino/actions/runs/52077349135)
took 39 minutes for a 90-case matrix. The browser step alone took 34.9
minutes. The [workshop audio run](https://github.com/creditunionfruitfly/capycasino/actions/runs/52078855848)
passed 41 minutes before the remaining labor and cashier tests were added.
The new matrix has 108 cases across Desktop and Phone, including cases with
platform exclusions. The runner renders WebGL in software.

## Decision

Give the complete pull-request check, Pages build, live smoke and milestone
snapshot jobs 60 minutes apiece. The previous limits were 45 minutes for
the first three and 30 minutes for the snapshot. Allowing for the longer
matrix and variation in software rendering leaves room to upload evidence
when a test fails.

The 15-minute Pages deploy limit stays in place. Every test, required
status, retry rule, artifact, tag trigger and failure condition stays in
place. Keep the same tier budgets, math rounds and milestone allocation.
Investigate repeated slow runs using the step timings and Playwright
traces before increasing any limit again.
