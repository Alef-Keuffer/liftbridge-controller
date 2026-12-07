# Verify the protocol in TLA+, keep `safetycheck/` safety-only, and freeze the spec

Protocol and race bugs in ADR-0006, ADR-0009, ADR-0010 and ADR-0011 were found reactively, one at a time, by reading prose. Every one was an untimed concurrency or ordering flaw: using a timeout to assume a sensor or peer event had arrived, or silently dropping a message in an intermediate state. Meanwhile, expanding `safetycheck/` into `propertycheck/` (#76, PR #87) to check bounded-response properties with English "unless" clauses and synthetic late-timing heuristics spawned five follow-up tickets (#82 to #86) while zero implementations were finished.

We adopt three structural rules and one pre-freeze gate:

1. **Formal verification in TLA+ (`model/`):** The three state machines (M1, M2, M3) and the hardware model (FIFO queues, nondeterministic timers, cars and boats) are specified in `model/LiftBridge.tla` and checked by TLC locally and in GitHub Actions CI on every pull request. TLC verifies all safety invariants (`P1` to `P3`, `P9`-structure, `P12`, `P13`, `P14`), deadlock-freedom outside `Fault`, liveness under weak fairness, and 100% transition coverage (`T1` to `T35`). No state-machine change enters `SPEC.md` or `scenarios/` until TLC passes.
2. **No timer for causality; no timing assumption for safety:** Never use a timeout to assume a sensor or peer message has arrived; rely on single-thread FIFO ordering or explicit confirmation. Assumptions in `SPEC.md`, section 2.4, are tagged `safety`, `liveness` or `initial`, and no `safety` assumption may be a timing bound.
3. **Pure safety boundary for `safetycheck/`:** Reversing the `propertycheck/` expansion (span controller's wait, Q5 and Q11 to Q19), `safetycheck/` remains safety-only (`P1` to `P3`, `P9`, `P12`, `P13`, `P14`), with no "unless" excuse engine and no synthetic late-timing harness. Bounded responses (`P4` to `P6`, `P8`) and `P11` are verified by `tracecheck`'s `within` bounds in the expected logs. PR #87, `#76` and `#82` to `#86` are closed as `wontfix`.
4. **Two representations, then freeze:** `model/LiftBridge.tla` is the formal specification and Figures 4 to 6 in `SPEC.md` (with internal transitions drawn inside state boxes) are the human view, with no redundant third transition table and no generator script. Once the TLA+ pre-freeze gate and the consolidated ADR-0011 pass (`#88` to `#91`) land, `SPEC.md` and `scenarios/` are frozen for implementation and reopen only for a real bug that breaks an implementation or a safety property.

## Considered options

- **Custom Python state-space explorer instead of TLA+:** Rejected. It has zero external dependencies, but requires writing and maintaining a custom temporal-liveness and fairness checker; TLC provides safety, deadlock-freedom, weak-fairness liveness, action coverage and minimal counterexamples out of the box, and Java is already available.
- **Keep `propertycheck/` (#76) and nail down every "unless" clause in Python:** Rejected. It creates a second informal-to-formal translation of bounded-response rules on top of `tracecheck`, which already verifies per-scenario bounds cleanly.
- **Generate Mermaid diagrams and TLA+ from a JSON/YAML table:** Rejected. Building a custom generator for a specification that is about to be frozen adds machinery with little payback.

Decided in the [grilling record of 2026-12-03 on spec hardening, formal verification and freeze](../grilling/2026-12-03-spec-hardening-and-freeze.md).
