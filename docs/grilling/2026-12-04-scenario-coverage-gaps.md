# Grilling record: scenario coverage gaps before the spec freeze

Held on 2026-12-04 with `$grill-with-docs` in T3 Code (Antigravity, Gemini 4 Neon), on the scenario-suite blind spots raised during review of PR #94 (`#92`, TLA+ pre-freeze gate). Cite its questions as "scenario coverage, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the pre-freeze rules are in [ADR-0012](../adr/0012-tla-model-and-safety-only-checker.md).

**The problem.** Even within the post-ADR-0011 scope verified by `model/LiftBridge.tla` in PR #94, the scenario suite (`S1`–`S15`) left five notable blind spots:

1. `T35` (`Passing -> Confirming: ChannelClear [not confirmed]`) is never exercised by any scenario (even `S3` has `boat_pass = 10 s` vs. ~0 ms `SignalRed` confirmation); `#88` noted `T19`'s race-only coverage against `TEST.md` Criterion 1, but omitted `T35`.
2. Road traffic is barely tested (only `S1`, `S5` and `S12` have a car, always one car at `t = 0`): zero scenarios test a car arriving at a red road light and crossing during `MinOpen`, two or more simultaneous cars on the span (verifying the road hardware's occupancy counter rather than a buggy boolean), or a car leaving the span during `Closing` (`T2` in `Closing` → `T4`).
3. Zero scenarios test two or more boats waiting at the approach simultaneously: in `S7`, `S9`, `S10`, `S11`, `S13` and `S15`, boat 2 arrives only after boat 1 has left the approach, so a buggy boolean approach sensor emitting `ApproachClear` early would pass every scenario.
4. Zero scenarios test a late confirmation after `Fault` (`P11`, `D14`) or any message arriving at the span controller after `Out(Span, Alarm)` (`P12`): `S12`–`S15` use `stuck` only, and `S14`/`S15` send nothing to the span controller after its alarm.
5. Zero scenarios combine cars, multiple boats and repeated openings together (the assignment brief lists stress scenarios in Week 3).

PR #94 itself is unaffected (`model/LiftBridge.tla` already covers `T19`, `T35`, `T36`, two simultaneous cars/boats and late confirmations in `Fault`).

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Fold these coverage fixes into the pre-freeze pass now (while `#88`–`#91` are still open), rather than deferring new scenarios to Week 3 post-freeze or leaving `S1`–`S15` as-is. This honors ADR-0012 by freezing `SPEC.md`, `TEST.md` and `scenarios/` once with no known sensor or fault blind spots. | `#88`, `#96`, `#91` |
| Q2 | Keep the fake river hardware instant on `SignalRed` (no artificial `signal_delay` scenario parameter). Widen `TEST.md` Criterion 1 to state explicitly that sub-message race transitions (`T19` and `T35`) are covered by TLC (`model/LiftBridge.tla`) plus mandatory deterministic unit tests on each implementation's pure decision functions (`D5`), alongside Criterion 4's design-conformance review. | `#88` |
| Q3 | Cover all four remaining behavioral blind spots in `scenarios/` using existing scenario-file syntax only (`car`, `boat`, `turns back`, `barrier_travel`, `span_travel`): road traffic and road hardware car counter, simultaneous boats at the approach, late confirmations after `Fault`, and a combined stress scenario. | `#96` |
| Q4 | Keep `S1`–`S15` unchanged in scope (applying only `#90`'s ADR-0011 updates to them) and add all new coverage additively as `S16`–`S20`, preserving `stuck = barriers 1/2` and `stuck = span 1/2` as-is. | `#90`, `#96` |
| Q5 | Package the new coverage into five additive scenarios (`S16`–`S20`), with ≥ 2 s margins between independent events: `S16` (`s16_road_traffic`: two overlapping cars on the span, car 2 leaving during `Closing` → `T4`, car 3 waiting at a red road light and crossing in `MinOpen`); `S17` (`s17_two_boats_approach`: two boats waiting at the approach before boat 1 passes); `S18` (`s18_late_barriers_confirm`: `barrier_travel = 8000` > `BARRIER_TIME`, late `BarriersDown` logged and ignored after `Out(Road, Alarm)`); `S19` (`s19_late_span_confirm`: `span_travel = 25000` > `SPAN_TIME`, late `Raised` logged and ignored after `Out(Span, Alarm)`); `S20` (`s20_combined_stress`: combined 3-opening scenario with overlapping cars, a car waiting at red, a car delaying `Closing` into `WaitingClear`, simultaneous boats at the approach, a boat turning back and repeated openings). | `#88`, `#96` |
| Q6 | Stop at `S18` + `S19` for post-fault coverage: `S19` already delivers a post-fault message (`In(Span, Raised)`) to the span controller in `Fault`, `S15` already tests a kept `Request` going unanswered in `Fault`, and TLC + decision-function tests cover `Fault` ignoring every message — no extra third fault scenario is needed just for a post-fault `Request`. | `#96` |
| Q7 | Make `S20` a deterministic, gapless combined scenario (wide ≥ 2 s margins, runs once, no `...` gaps or `or` alternatives), so `safetycheck`'s gapless expected-log self-test verifies it and `scenariocheck` needs no changes (`S3` remains the 10-run race scenario). | `#96` |
| Q8 | Mandate deterministic decision-function unit tests in `TEST.md` Criterion 1 specifically for `T19` and `T35` across Rust, Java and Ada, while encouraging (not mandating) broader M1–M3 decision-function unit tests. | `#88` |
| Q9 | Update `#88` for the `TEST.md` changes (Criterion 1 `T19`/`T35` + decision-function unit tests, `S16`–`S20` in section 2's index, and explicitly allowing `barrier_travel > BARRIER_TIME` / `span_travel > SPAN_TIME` in section 3.1 for late confirmations); keep `#90` focused on the ADR-0011 rewrite of `S1`–`S15`; track authoring `S16`–`S20` in a dedicated pre-freeze oracle ticket (`#96`, blocked by `#88` and `#89`, blocking `#91` and the spec freeze). No new ADR is needed. | `#88`, `#90`, `#91`, `#96` |

## For the tickets

- **Update `#88`:** add `T19`/`T35` TLC + mandatory decision-function unit-test wording to `TEST.md` Criterion 1; list `S16`–`S20` in `TEST.md` section 2's structured index; note in `TEST.md` section 3.1 that scenario files may set `barrier_travel > BARRIER_TIME` or `span_travel > SPAN_TIME` to test late confirmation (`P11`, `D14`).
- **Keep `#90` focused:** rewrite `S1`–`S15` (deleting `S4`) for ADR-0011 without mixing in new scenarios.
- **New oracle ticket (`#96`):** author `S16`–`S20` (`.txt` and gapless post-ADR-0011 `.expected.txt` files), blocked by `#88` and `#89`, and blocking `#91` before the spec freeze.
- **Update `#91`:** blocked by `#90` and `#96` so `safetycheck`'s tests validate all 19 active gapless expected logs (`S1`–`S20`, excluding withdrawn `S4` and `S6`).
