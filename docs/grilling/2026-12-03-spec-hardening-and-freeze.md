# Grilling record: spec hardening, formal verification and freeze

Held on 2026-12-03 with `$mattpocock-skills:grill-with-docs` in T3 Code (Antigravity, Gemini 4 Neon), on why design bugs (ADR-0006, ADR-0009, ADR-0010, ADR-0011) and follow-up tickets (#76 spawning #82 to #86) kept popping up before any implementation was finished, and how to stop both loops structurally. Cite its questions as "spec hardening, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the architectural decisions are in [ADR-0012](../adr/0012-tla-model-and-safety-only-checker.md).

**The problem.** Two loops were driving spec and ticket churn:
1. Protocol and race bugs were found reactively, one at a time, by reading prose — all variations of timers standing in for causality or intermediate states silently dropping messages.
2. Expanding `safetycheck/` into `propertycheck/` (#76, PR #87) to encode English "unless" clauses and synthetic late-timing checks spawned five follow-up tickets (#82 to #86) while zero implementations were finished.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Verify the three state machines (M1, M2, M3) and the hardware model mechanically across all interleavings, rather than continuing to find protocol/race bugs one by one by reading prose. | ADR-0012 |
| Q2 | Scale the shared checker back to safety properties only; leave bounded responses (P4, P5, P6, P8) and P11 to `tracecheck`'s `within` bounds in the expected logs. | reverses span controller's wait, Q5 and Q11–Q19 |
| Q3 | Raise the triage bar for follow-up tickets: open or accept one only for a broken safety or liveness property, a failing test, or an ambiguity that blocks an implementation; close cosmetic or speculative follow-ups as `wontfix`. | `docs/agents/triage-labels.md`, `AGENTS.md` |
| Q4 | Batch ADR-0011 and any findings from the formal check into one consolidated spec and expected-log pass, then freeze `SPEC.md` and `scenarios/` while Rust, Java and Ada are built (reopening only for a real bug that breaks an implementation or a safety property). | `AGENTS.md` |
| Q5 | Use **TLA+ (TLC)** rather than a custom Python state-space explorer: every bug in ADR-0006, 0009, 0010 and 0011 was an untimed concurrency/FIFO/liveness bug, and TLC checks safety invariants, deadlock-freedom and temporal liveness under weak fairness out of the box with minimal counterexamples. | ADR-0012 |
| Q6 | Close PR #87 (#76) and #82 to #86 as `wontfix` rather than reworking them. Because PR #87 is unmerged, `safetycheck/` on `main` is already safety-only (zero rework). | closes PR #87, #76, #82–#86 |
| Q7 | Eliminate both failure modes structurally with three design rules: (1) **no timer for causality** — never use a timeout to assume a sensor or peer event has arrived, and model-check every state-machine change in TLA+ before touching `SPEC.md` or `scenarios/`; (2) **pure safety boundary** — `safetycheck/` checks only whole-log safety invariants, with no "unless" excuse engine or synthetic late-timing harness; (3) **single source of truth** — `SPEC.md` is the only spec for tickets (never copy wording from `docs/grilling/`), and expected-log headers describe only the scenario, never repeating what external tools check. | `AGENTS.md`, ADR-0012 |
| Q8 | Put the TLA+ model in `model/` (`model/LiftBridge.tla` and `model/LiftBridge.cfg`) and run TLC both locally and in GitHub Actions CI on every PR (caching `tla2tools.jar`). | ADR-0012 |
| Q9 | Replace free-form English prose in `SPEC.md`, section 2.2, with structured EARS-style clauses during `#88`: `ALWAYS <invariant>` for safety; `WHEN <trigger> [WHILE <precondition>] -> WITHIN <bound>: <response> [UNLESS <excuse>]` for bounded response; structured `IF/THEN/NEVER` for P11. | `#88` |
| Q10 | Execute in one clean order before freezing: (1) close PR #87, #76 and #82–#86; (2) write and pass the TLA+ model and pre-freeze audits on the post-ADR-0011 design; (3) run `#88` → `#89` → `#90` → `#91` (shrunk to `safetycheck/` only); (4) freeze `SPEC.md` and `scenarios/` and resume Rust, Java and Ada. | `#88`–`#91` |
| Q11 | Structure `SPEC.md`, section 2.4's Assumptions table during `#88` with explicit columns (`ID \| Scope (safety / liveness / initial) \| Contract \| Checked in`), promote hardware single-thread FIFO ordering into explicit `AS` items, and enforce that **no `safety` assumption may be a timing bound**. | `#88`, ADR-0012 |
| Q12 | Keep `scenarios/*.txt` and `*.expected.txt` as the formal hand-written oracle files (never generated from TLA+); tighten `TEST.md`, section 2, into a concise structured index (`ID \| File \| Purpose \| Verifies`) during `#88`. | `#88` |
| Q13 | Keep Constraints (`C1`–`C7`) and Exclusions (`X1`–`X11`) as crisp 1-line statements (just cross-referencing failure exclusions like `X10`/`X11` where relevant). | `#88` |
| Q14 | Avoid state-machine drift without building a custom generator: skip adding a separate Markdown transition table and keep only two representations — `model/LiftBridge.tla` (formal, model-checked) and the Mermaid diagrams in `SPEC.md` (human), plus a compact State Variables table. | `#88`, ADR-0012 |
| Q15 | Require a pre-freeze gate before `#88`: (1) TLC passes with zero safety violations, zero deadlocks outside `Fault`, all liveness properties under weak fairness, and 100% action coverage (`T1`–`T35`); (2) a one-time sensor/actuator failure-mode audit (late, silent, or out-of-order → handled by `Fault`, guaranteed by a non-timing `safety` assumption, or excluded in `X`). | TLA+ gate ticket |
| Q16 | Show internal transitions (`T1`, `T2`, `T31`, `T22`, `T23`, `T30`) directly inside their Mermaid state boxes (`State : ID event / action`) in Figures 4–6 during `#88`, so the diagrams are 100% self-contained with zero "not drawn" transitions. | `#88` |
| Q17 | Add a third check to the pre-freeze gate: a one-time **hazard-by-actuator property audit** (every actuator checked for hazardous states → covered by a `P` property or `X` exclusion). Add **P14** (`Out(Road, Light(Green))` occurs only while the barriers are confirmed up, closing D13's gap) to TLA+, `SPEC.md` (`#88`), and `safetycheck/` (`#91`). | TLA+ gate ticket, `#88`, `#91` |
| Q18 | Simplicity audit: after ADR-0009, ADR-0010 and ADR-0011, the only remaining optional feature is `BOAT_GIVE_UP` (which handles boats turning back/stalling and provides the S3 race scenario). Keep `BOAT_GIVE_UP`, accept the post-ADR-0011 design as minimal, and do not redesign further. | — |

## For the tickets

- **Close (`wontfix`):** PR #87, `#76`, `#82`, `#83`, `#84`, `#85`, `#86`.
- **New ticket (TLA+ pre-freeze gate):** `model/LiftBridge.tla` + `model/LiftBridge.cfg` (post-ADR-0011 design + P14), TLC in GitHub Actions CI, plus the sensor/actuator failure-mode audit and hazard-by-actuator property audit. Blocks `#88`.
- **Update `#88`:** blocked by the TLA+ gate; add P14, structured EARS clauses in section 2.2, structured Assumptions table (with FIFO `AS` items) in section 2.4, internal transitions inside Figures 4–6, compact `TEST.md` section 2 index, and any findings from the TLA+ gate.
- **Update `#89`:** stays `safetycheck/` (no `propertycheck` rename); drops P7 before `#90`.
- **Update `#90`:** blocked by `#88` and `#89`; strip checker-scope summaries from expected-log headers (Q7) and include P13/P14 where relevant.
- **Update `#91`:** shrunk to `safetycheck/` adding P13 and P14 only (no `propertycheck` rename, no P6, no late-timing harness); unblocked from `#76`, blocked only by `#90`.
