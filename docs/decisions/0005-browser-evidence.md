# 0005 · Preserve evidence from the expanded browser suite

28 December 2026 · M3-1 · Updates [0004](0004-browser-suite.md)

## Evidence

The matrix has grown from 108 to 136 browser cases across the two
projects, including platform exclusions. A [combined run](https://github.com/creditunionfruitfly/capycasino/actions/runs/52243623429)
passed the 104 applicable cases in 45.4 minutes of browser time.
The [notebook run](https://github.com/creditunionfruitfly/capycasino/actions/runs/52245769125)
took almost the full hour with just 126 cases. It spent 53.9 minutes in
Playwright. The trace for the first desktop wheel attempt shows a 36.8 s
screenshot and a 33.5 s reload. The restored receipt and saved wager were
read at 154.8 s. The attempt still reached its 180 s limit.
[The revised receipt check](https://github.com/creditunionfruitfly/capycasino/pull/139)
waits for the actual guest save.

The runner stopped the [portrait check](https://github.com/creditunionfruitfly/capycasino/actions/runs/52235152760)
and a later [tableside check](https://github.com/creditunionfruitfly/capycasino/actions/runs/52251490650)
at the one-hour job limit during phone coverage. The latter lost the
traces of failed desktop attempts before Playwright could finish its
report. A cancelled job cannot serve as acceptance evidence.

## Decision

Allow 80 minutes each for the required CI job, Pages build, live smoke
and milestone snapshot. Scaling the earlier 60 minutes by 136/108 gives
about 76 minutes. Reserve the remainder for the report and screenshots.
The limit bounds a slow run. Successful runs still finish immediately.

Keep the 15-minute Pages deploy limit, the existing workflow triggers,
both browser projects, retries and every failure gate. Keep the same
math samples, performance thresholds, Phone budgets and weekly shares.
Review step timings and traces again if jobs approach this limit.
