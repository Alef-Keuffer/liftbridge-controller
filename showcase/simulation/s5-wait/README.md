# S5: waiting for SpanClear

The page steps through S5 from `In(Road, BarriersDown)` (T5) through
`In(Road, SpanClear)` (T6) and the road's `Release` to `Out(Span, Motor(Raise))`
(T14). At each line the scene, P1's three conditions, the active transition,
the log line and the matched line of the independent expected log stay in
sync, with chips for the line's ids and D11 and A1. Step, Back, Reset, Play
and ← → Home End move between the five lines; the address keeps the step in
the full player's form.

Inspect source pauses and opens the expected line; Close or Escape returns to
the same line. Continue in full player opens `site/player.html` at the same
event of the same implementation. The implementation picker keeps the
matched expected line.

Below, one row per implementation gives the captured times, the code
lines that take T5, T6, T14 and D11 (from `site/runs/ids.json`) and the capture's
own tracecheck and safetycheck results. The last section measures the car's
stay and the boat's wait from the shown capture and explains why AS4 lifts
P4's bound while P1 still applies.

`s5-wait-core.js` holds the page's logic; its tests and the offline browser
test are in `../s5-wait.browser.test.js`, beside this folder, because the
browser glob `showcase/*/*browser.test.js` does not reach sub-folders. Run
`node --test showcase/simulation/s5-wait.browser.test.js`.
