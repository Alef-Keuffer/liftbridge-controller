# Grilling on pre-freeze scenario coverage gaps (S16 to S20 and T19/T35)

- **Who:** Alef, oracles
- **Tools:** T3 Code (Antigravity, Gemini 4 Neon); `mattpocock-skills:grilling` (invoked as `$grill-with-docs`)
- **Goal:** Decide how to address the scenario-suite blind spots (`T35`, road traffic, simultaneous waiting boats, late confirmations after `Fault`, combined stress scenario) surfaced during PR #94 (`#92`) review before the ADR-0012 spec freeze
- **Context given:** `GLOSSARY.md`, `SPEC.md`, `TEST.md`, `ADR-0011`, `ADR-0012`, `docs/grilling/2026-12-03-spec-hardening-and-freeze.md`, `scenarios/*.txt`, `safetycheck/`, `scenariocheck/`, PR #94 (`model/LiftBridge.tla`), issues `#88`–`#92`
- **Prompt (summary):** Grill how to handle the scenario coverage blind spots raised in the PR #94 review comment (`T35` vs Criterion 1, road traffic, simultaneous boats at the approach, late confirmations and post-fault messages to the span controller, and combined stress scenarios).
- **Outcome:** Accepted. Recorded Q1–Q9 in [docs/grilling/2026-12-04-scenario-coverage-gaps.md](../docs/grilling/2026-12-04-scenario-coverage-gaps.md). Confirmed PR #94 is unaffected; updated `#88` to widen `TEST.md` Criterion 1 for `T19` and `T35` (TLC + mandatory decision-function unit tests, `D5`), index `S16`–`S20`, and allow `barrier_travel > BARRIER_TIME` / `span_travel > SPAN_TIME` (`P11`, `D14`); filed pre-freeze oracle ticket `#96` for authoring `S16`–`S20` (blocked by `#88` and `#89`); updated `#91` to depend on `#96` as well as `#90`.
