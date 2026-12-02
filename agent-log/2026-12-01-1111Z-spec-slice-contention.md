# Specify contention, road priority and clearance

- **Who:** Alef Keuffer, oracles role (spec and scenarios only; no code exists, none was opened)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #9: one boat per opening, the minimum open time of the road, the clearance time, a car that stays on the span, and the river's second `Request` for a boat still waiting (grilling record, Q14, Q21, Q22; boat give-up, Q5, Q6, Q11).
- **Context given:** the issue, GLOSSARY.md, SPEC.md, TEST.md, the scenarios S1 to S4 and their expected logs, both grilling records, ADR-0002 and ADR-0006, `tracecheck/README.md`, the previous agent-log entries, and the airlock's TEST.md section 3.2 (how a run ends). No implementation folder was opened, the airlock's included.
- **Prompt (summary):** `/implement #9`. Two design questions were put to the owner during the session, and the owner chose: (1) the river waits a fixed `NEXT_OPENING_DELAY` after each `Release` before it may ask again, rather than the road deferring a `Revoke`; (2) the road light turns red, and the barriers go down only after the clearance time, rather than both at once.
- **Outcome:** accepted by the review sub-agents after fixes. It is waiting for the oracles' owner to approve it in the pull request. Changes to [SPEC.md](../SPEC.md):
  - New flows A2 (a boat arrives during an opening, or before the river may ask again) and A3 (a car passes the road light just before it turns red). E1 now points to A2 and P8.
  - P4 now applies only while the river is idle. `BOAT_WAIT_LIMIT` is now 33 s, since it includes `CLEARANCE_TIME`.
  - New properties: P8, a bounded response (a boat still waiting when an opening ends gets the next one, within `NEXT_BOAT_LIMIT` = 88 s); P9, safety (the road stays open at least `ROAD_MIN_OPEN` = 30 s); P10, safety (the road gives the span back no sooner than `CLEARANCE_TIME` = 3 s after the red).
  - AS1 amended, and AS7 added (a car that passed the light reaches the span sensor within `CLEARANCE_TIME`).
  - The timer rows of the message table now cover the road.
  - Figures 1 and 3 updated.
  - M1 gains the state `Clearing` and T21; T3 now starts the clearance timer.
  - M2 gains the variable `waiting`, internal transitions T22 and T23, the state `BetweenOpenings`, and the choice T24 or T25. T12 and T20 now start `NEXT_OPENING_DELAY` before they send `Release`.
  - The limitation in section 3.3 is rewritten: the old deadlock is gone, and the remaining limit is that the river's wait is fixed and relies on AS5.
  - D13 amended, D14's rationale rewritten, and D18 added.

  [GLOSSARY.md](../GLOSSARY.md) gains **minimum open time**. In [TEST.md](../TEST.md): a `car_reach` parameter (`CAR_REACH` = 0 ms); a rule for when a run ends (`QUIET_TIME` = 60 s); rows S5 to S11; and the transition id ranges.

  Scenarios:
  - S1 to S4 gain the road's clearance timer, the river's wait between openings, and T23 in place of "ignored". In S3, a boat that saw red now turns back at 80 s, so that it asks for no second opening.
  - New: [S5](../scenarios/s5_car_stays.expected.txt), a car stays (T5, T6); [S6](../scenarios/s6_clearance.expected.txt), a car passing the light as it turns red; [S7](../scenarios/s7_two_boats.expected.txt), two boats (T22, T24); [S8](../scenarios/s8_stays_after_give_up.expected.txt), a boat that stays after a give-up gets the next opening; [S9](../scenarios/s9_arrives_lowering.expected.txt), a boat arrives while the span lowers (the old deadlock); [S10](../scenarios/s10_turns_back_between.expected.txt), a boat turns back between openings; [S11](../scenarios/s11_arrives_reopening.expected.txt), a boat arrives while the road reopens (the other half of the old deadlock), added at the owner's request after the review.

  tracecheck accepts hand-timed logs of S1 to S11 and of each of S3's four alternatives. It rejects an S7 log whose second red comes 14 s after the green, an S6 log whose clearance `Timeout` comes 1 s after the red, and an S8 log with no second `Request`. These scratch files were not committed.

  Nothing was copied from the airlock. The run-end rule follows its TEST.md section 3.2, changed to "the log stays quiet for `QUIET_TIME`", since the river's timer outlives the last car or boat action.
- **Where it was wrong:**
  - S4's `Verifies:` line claimed T11, which S4 does not take.
  - S8 first served a second boat that arrived after the red. No scenario then had the river send a `Request` for a boat that had stayed at the approach through a give-up, so an implementation that reset `waiting` would have passed every test.
  - In S6, the time between the barriers coming down and the car reaching the span was exactly 0.5 s, the minimum TEST.md section 3.4 allows.
  - The M2 state was first named `RoadTurn`, which the prose never used.
  - Some id lists were incomplete (S3, the S6 row).
- **Caught by:** the `mattpocock-skills:code-review` sub-agents, both axes. The spec sub-agent worked out every expected log independently from SPEC.md and TEST.md and found them identical.
- **Harness fix:** none. ADR-0006 still says `ApproachClear` is "logged and ignored" until issue #9; that is history, so it was left unchanged.
