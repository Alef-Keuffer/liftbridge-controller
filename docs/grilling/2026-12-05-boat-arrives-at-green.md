# Grilling record: a boat arriving while the boat signal is green

Held on 2026-12-05 with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5), on a case raised in the PR #94 review (`#92`, TLA+ pre-freeze gate). Cite its questions as "arrives at green, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the pre-freeze rules are in [ADR-0012](../adr/0012-tla-model-and-safety-only-checker.md).

**The problem.** In TEST.md, section 3.1, a boat sends `Pass` only on an event: "When the boat signal turns green, the first boat waiting sends `Pass` `boat_enter` later". A boat that reaches an empty approach while the signal is already green never gets that event. For example, boat 1 turns back during the span's rise, the signal turns green, and boat 2 arrives during the green. A literal test driver keeps boat 2 at the approach until the give-up time. The car rule is already written on the state ("a car that reaches the road light while it sees green sends `Enter`"), and so are M2 and the model. T22 notes the arrival in `Entering`, and T11 fires on whichever boat enters the channel. In PR #94's `model/LiftBridge.tla`, `BoatPass` is guarded only by `approachBoats > 0 /\ hwBoatSignal = "Green"`. The model has no fairness on `BoatPass`: it allows the pass but does not force it, so both outcomes are checked safe. No scenario in `S1`–`S15` has a boat arriving during a green, so the change touches no expected log. SPEC.md, the model and the glossary are unchanged.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Write the boat's rule in TEST.md, section 3.1, on the signal's state, as the car's rule is: while the boat signal is green, the first boat waiting that has no `Pass` planned plans one, unless it has seen `Red` or turned back. This also covers a boat that becomes first during the green because the boat before it turned back. | `#88` |
| Q2 | `boat_enter` is measured from the later of two moments: the boat signal turning green, and the boat becoming first waiting. Arrival counts as becoming first when no other boat waits. The `boat_enter` comment and the `BOAT_ENTER` row of TEST.md say so. The default case is unchanged. | `#88` |
| Q3 | The wording goes into `#88`, the pre-freeze TEST.md pass. It is an ambiguity that blocks a test driver, so it passes the follow-up bar. No new ticket and no ADR: it is easy to reverse, and there was no real trade-off. | `#88` |
| Q4 | Add a scenario, `S21` (`s21_arrives_at_green`), so the three test drivers cannot read the rule differently without a test catching it. It covers T22 in `Entering` followed by T11 for a boat that was not waiting when the signal turned green. No scenario covers that today. | `#96` |
| Q5 | `S21` is `boat 1 at 0 turns back at 10000` and `boat 2 at 25000`, with default times. The signal turns green at about 19 s, boat 2 sends `Pass` at 30 s, the give-up time would end at 39 s, and boat 2 leaves the channel at 40 s. The margins are 6 s from the green to the arrival, 9 s from `Pass` to the give-up time, and 15 s from the turn-back to the green. It is deterministic and gapless, and runs once. A turn-back is the only way to have a green with an empty approach, since a give-up leaves the signal red, and a boat that reaches an empty approach at a green and goes through is the ordinary real case. | `#96` |
| Q6 | The second case of Q1, where boat 1 turns back after its `Pass` is planned while boat 2 already waits, needs a scenario too. No other test covers it: `S17` has boat 1 passing, and `S20` did not fix when its turn-back happens. Q8 puts it in `S20`. | `#96` |
| Q7 | `#88` lists `S21` in TEST.md's section 2 index (J2, A2, P2, P5; T22, T11), and `#96` writes its scenario file and expected log, as in scenario coverage Q9. `#91` then checks 20 active gapless expected logs: `S1`–`S21`, without the withdrawn `S4` and `S6`. | `#88`, `#91`, `#96` |
| Q8 | `S20`'s turn-back is fixed: in one opening, boat 1 and boat 2 both wait when the signal turns green at `g`. With `boat_enter = 8000`, boat 1 turns back at `g + 4 s`, 4 s before its planned `Pass`. Boat 2 becomes first, sends `Pass` at `g + 12 s`, 8 s before the give-up time, and T11 follows. Every margin is at least 2 s. No separate `S22`. | `#96` |

## For the tickets

- **Update `#88`:** make the boat's `Pass` rule in TEST.md, section 3.1, state-based (Q1); measure `boat_enter` from the later of the green and the boat becoming first, in section 3.1, the `boat_enter` comment and the `BOAT_ENTER` row (Q2); list `S21` in section 2's index (Q7).
- **Update `#96`:** author `S21` (`s21_arrives_at_green`, Q4, Q5), and fix `S20`'s turn-back as in Q8.
- **Update `#91`:** the checker's tests read `S1`–`S21`, without the withdrawn `S4` and `S6`.
