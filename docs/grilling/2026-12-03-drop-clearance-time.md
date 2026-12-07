# Grilling record: dropping the clearance time

Held on 2026-12-03 with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5), on the owner's proposal to drop AS7 by moving the span sensor to the road light, so that no space is left between the barriers and the span. Cite its questions as "clearance time, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the decision that is hard to reverse is in [ADR-0009](../adr/0009-span-sensor-starts-at-road-light.md).

**The problem.** The road light turns red, and the barriers go down only after the clearance time, `CLEARANCE_TIME` = 3 s, so that a car that passed the light just before the red has reached the span sensor (AS7, A3, P10, D13; initial decisions, Q22). The wait costs a state (`Clearing`), a transition (T21), a property (P10) and 3 s of every boat's wait (`BOAT_WAIT_LIMIT`).

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The road light, the barriers and the start of the span sensor's zone sit on one line at the span's edge. A car that passes the light is on the span, and seen there at once. **Span** and **Clear** keep their meaning. | glossary: **Road light** |
| Q2 | AS7 is dropped with no assumption in its place. The road hardware is one thread with one queue to the road controller, so a car seen at the line before the barriers are down is reported (`SpanOccupied`) before `BarriersDown`, and the road gives the span back only after `BarriersDown`. Boat give-up, Q9, kept the channel clearance time because the river's give-up `Timeout` is its own timer, with no order with the channel sensor; the road instead waits for a message from the same thread as its car sensor. One clause in SPEC.md, section 3.1, and in A3 says so. | ADR-0009 |
| Q3 | The barriers go down at once after the red. They may start down while a car that crossed the line just before the red is under them; real barriers stop on an obstruction, which is left out of the model. Rejected: barriers down only once the span is clear (the race only shrinks to a message's time), and a shorter wait before the barriers only. | X10 |
| Q4 | Removed: `CLEARANCE_TIME`; the glossary's **Clearance time**; P10; the road's `Clearing` state and T21, so T3 becomes `Revoke / Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)`; the closing half of D13 (the light turns green only once the barriers are up stays); AS1's second sentence; `CAR_REACH` and the scenario item `car_reach`; the P10 check in `safetycheck/`. `BOAT_WAIT_LIMIT` = `max(BARRIER_TIME, CROSSING_TIME) + SPAN_TIME` = 30 s, and `NEXT_BOAT_LIMIT` = 85 s; P4's worst case loses its clearance step. | glossary |
| Q5 | P10, T21, AS7 and S6 are marked "withdrawn (ADR-0009)" in their tables, never reused or renumbered, so older records still resolve. | |
| Q6 | A3 is rewritten: a car that passes the road light just before it turns red is on the span at once and seen there; the road gives the span back once it has left (A1). It carries Q2's clause. S6 is withdrawn: its race is less than half a second wide, which no scenario may depend on (AGENTS.md), and a car still on the span is already S5. | |
| Q7 | New exclusion X10: the barriers striking a car (real barriers stop on an obstruction). | |
| Q8 | Record the decision in an ADR. | ADR-0009 |

## For the tickets

- SPEC.md: the removals of Q4; the withdrawn ids of Q5; A3 and section 3.1 (Q2, Q6); X10; P4, `BOAT_WAIT_LIMIT`, `NEXT_BOAT_LIMIT`; M1 (Figure 4) and its text without `Clearing` and T21; Figure 3 without the clearance timer; D13 and D19's mention of it.
- TEST.md: S6 withdrawn; S1 and S12's text; `CAR_REACH` and `car_reach`; the timing table; S1's transitions list without T21.
- Scenarios (oracle sessions, reviewed by another member): every expected log loses the road's `StartTimer(3000)` and its `Timeout`, and `Barriers(Down)` follows `Light(Red)`; times shift by 3 s; `s6_clearance.*` is deleted.
- `safetycheck/`: the P10 check and `CLEARANCE_TIME` removed, with their tests.
