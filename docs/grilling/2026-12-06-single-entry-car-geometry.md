# Grilling record: cars come from one direction only

Held on 2026-12-06 in T3 Code (Cursor, Grok 4.7) as **oracles**, before the spec freeze (`#88`). Cite its questions as "single-entry car geometry, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the pre-freeze rules are in [ADR-0012](../adr/0012-tla-model-and-safety-only-checker.md).

**The problem.** [Physical and fault model, Q1](2026-12-05-physical-and-fault-model-assumptions.md) tried to reconcile two sentences. **Barriers** and `C4` put the gates at both ends of the span, moving as one pair. `A1`, `S5` and `S16` let a car already on the span drive off while those gates are down, and `X7` excludes breaking through them. The recorded fix was entry-side half-barriers at both ends: each entry lane blocked, each exit lane open, still one command and one confirmation.

That fix does not fit the protocol. The road has one `Light` command and one road light ([GLOSSARY.md](../../GLOSSARY.md), **Road light**; `C5`). Half-barriers at both ends need two entries, and the one light cannot say what the far entry does, or which lane at that end is the exit. The controller, `M1` and `model/LiftBridge.tla` (PR #94) have never had a second light, a second barrier, or a lane.

Boats are already one direction (`C7`, `D7`, [ADR-0004](../adr/0004-boats-from-one-direction.md)). Cars should be the same.

This replaces physical and fault model Q1. Q2–Q4 of that record stand, including the note that ties `C5`, `T3`/`T32`, `AS1` and `X10`.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Cars come from one direction only, the way boats do. One entry end. The road light, the one barrier, and the start of the span sensor's zone sit on one line there ([ADR-0009](../adr/0009-span-sensor-starts-at-road-light.md)). The far end is only where a car already on the span leaves: no light, no barrier, no second sensor. A car on the span drives off that end while the barrier is down, so leaving is not breaking through (`A1`, `S5`, `S16`, `X7`). | `#88`; replaces physical and fault model Q1. [ADR-0013](../adr/0013-cars-from-one-direction.md) |
| Q2 | **Barriers** stays the headword, and it means that one gate. Drop "both ends", "logical pair", "half-barriers" and "exit lane". Do not add a glossary headword for the far end. `C4` becomes: one barrier at the entry end; one command moves it; one confirmation says it has arrived. The one-direction rule is its own line, `C8`, mirroring `C7`, plus `D21` and `X13` (cars from the other direction), mirroring `D7` and `X8`. Messages stay `Barriers(Down)`, `Barriers(Up)`, `BarriersDown` and `BarriersUp`. | `#88`. Rejected: renaming the messages to a singular **Barrier**, which would rewrite `M1`, the expected logs and the TLA+ model for a wording change |
| Q3 | `X7` and `X10` keep their claims. `X7` is a car forcing the entry barrier; it is not the car leaving the span. `X10` is still the car that passed the road light just before red and is under that barrier as it starts down (`A3`, ADR-0009). One entry does not remove that case. | `#88`; the `C5` / `T3`/`T32` / `AS1` / `X10` note from physical and fault model Q4 stays |
| Q4 | `S16`'s car that leaves during `Closing` still leaves. `Closing` is the entry barrier going down behind cars already on the span; they drive off the far end. `T2` can still note `SpanClear` in `Closing`, and `T4` still fires when `BarriersDown` finds the span clear. The overlapping cars and the car waiting at the red light are the same one entry. No new scenario and no change to `#96`. | `#88`, `#96` unchanged |
| Q5 | `M1` and PR #94's `model/LiftBridge.tla` stay as they are. `M1` already sends one `Light` and one `Barriers` command. The model has one `hwRoadLight` and one `hwBarriers`. `CarEnter` requires green; `CarLeave` only requires `spanCars > 0`, including while the barrier is lowering or down. `Inv_Phys_P1` still requires the barrier down and `spanCars = 0` before the span leaves down, which is `A1`. Half-barriers were never in the model. No TLC run: no transition changes. | `#88`; PR #94 unchanged. If the ADR-0012 design-decision row is numbered, it takes the id after `D21` |

## For the tickets

- **Update `#88`:** replace the checklist lines that require entry-side half-barriers. `GLOSSARY.md` **Barriers** and **Road light** as in Q1–Q2; `C4` one barrier at the entry; add `C8`, `D21` and `X13`; leave `X7` and `X10` as they are; do not describe `S16` as two entries.
- **No change to `#96` or PR #94 (`model/LiftBridge.tla`).** `M1`'s transitions stay.
