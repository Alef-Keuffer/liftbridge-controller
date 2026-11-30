# Grilling record: the boat give-up

Held on 2026-11-30 with `/grill-with-docs` in Claude Code (Opus 5.5), after the first draft of issue #8 (commit `1432fe9`), because "a boat loses its turn" was unclear. It continues [the initial decisions](2026-11-26-initial-decisions.md) (Q1 to Q26), so its questions are numbered from Q4 of this session, as asked; cite them as "boat give-up, Q4". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the decision that is hard to reverse is in [ADR-0006](../adr/0006-approach-sensor-reports-occupancy.md).

**The problem.** In the first draft the approach sensor reported `BoatWaiting` once, when a boat arrived. A boat whose opening ended at the give-up time and that stayed at the approach was never served again. A boat that left and came back was served if it came back after the road had reopened; if it came back while the span was lowering or the road reopening, the river waited for ever (the deadlock in SPEC.md, section 3.3, which a boat arriving just after a normal opening also hits). The span has no boat sensor: the channel sensor, read by the river controller, keeps the span from lowering on a boat (P2, D12).

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q4 | The approach sensor reports occupancy, like the span's car sensor: `BoatWaiting` is renamed `ApproachOccupied`, and `ApproachClear` is added. **Clear** also covers the approach. | [ADR-0006](../adr/0006-approach-sensor-reports-occupancy.md); glossary |
| Q5 | A boat still at the approach when an opening ends at the give-up time gets the next opening, like a boat that arrived during an opening (initial decisions, Q21). | glossary: **Give-up time** |
| Q6 | Split: issue #8 adds the sensor's messages only. Issue #9 adds the river's second `Request` for a boat still waiting, sent only after the road has been open its minimum time (Q21), which also removes the deadlock. | |
| Q7 | S2's boat turns back: `boat 1 at 0 turns back at 10000`, a new scenario item. The boat is seen, leaves the approach before the boat signal turns green, and the opening ends at the give-up time. There is no message to cancel a `Request`. | replaces `boat_enter = 40000` |
| Q8 | An opening may end with no boat passing, when the give-up time ends first. | glossary: **Opening** |
| Q9 | The channel clearance time stays: `CHANNEL_CLEARANCE` = 5 s after a give-up's red, with P7, AS6 and S4. Putting the channel sensor at the boat signal would shrink the gap to the time a message takes between threads, not remove it. | |
| Q10 | The approach ends at the boat signal. A boat passing it leaves the approach before it enters the channel: the river hardware, one thread with one queue, sends `ApproachClear` before `ChannelOccupied`. In S3, `ApproachClear` also races with the give-up `Timeout`, so its expected log lists that order too. The race changes no decision: `ApproachClear` is ignored in #8, and in #9 it only sets a variable read once the opening has ended. | |
| Q11 | No `waiting` variable in #8: nothing would read it. `ApproachClear` is ignored in every state and logged (D14). Issue #9 adds the variable with the transition that reads it. | |
| Q12 | Record the occupancy sensor in an ADR. | ADR-0006 |

## For the tickets

Rework of issue #8 (its commit `1432fe9` already holds E1, P6, P7, AS6, T18 to T20, D15, D16 and S1 to S4):

- SPEC.md: the message table, Figure 2, Figure 3, M2 (T9 on `ApproachOccupied`), P4 and E1 use `ApproachOccupied` and add `ApproachClear`; E1 says a boat still waiting gets the next opening, from #9; the limitation paragraph names #9 for the second `Request`.
- TEST.md: the `turns back at` item; S2 rewritten as a boat that turns back; a boat passing the signal leaves the approach.
- Scenarios: `ApproachOccupied` in S1 to S4; `In(River, ApproachClear)` where a boat passes the signal or turns back; S3 gains the order where the `Timeout` comes between `ApproachClear` and `ChannelOccupied`.

Added to issue #9: the river's `waiting` variable, kept from `ApproachOccupied` and `ApproachClear` in every state, and the second `Request` for a boat still waiting once the road has been open its minimum time.
