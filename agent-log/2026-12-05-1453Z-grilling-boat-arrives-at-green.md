# Grilling on a boat arriving while the boat signal is green (S21)

- **Who:** Alef, oracles
- **Tools:** T3 Code (Claude Code, Opus 5.5); `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** Decide how to resolve TEST.md's event-based `Pass` rule for a boat that arrives while the boat signal is already green, raised in the PR #94 (`#92`) review
- **Context given:** `GLOSSARY.md`, `SPEC.md`, `TEST.md`, `scenarios/*.txt`, `docs/grilling/2026-12-04-scenario-coverage-gaps.md`, PR #94 (`model/LiftBridge.tla`), issues `#88`, `#91`, `#96`
- **Prompt (summary):** The PR #94 review found that TEST.md says a boat passes "when the boat signal turns green", so a literal test driver keeps a boat that arrives during the green waiting until the give-up time. What should we do?
- **Outcome:** Accepted. Recorded Q1–Q8 in [docs/grilling/2026-12-05-boat-arrives-at-green.md](../docs/grilling/2026-12-05-boat-arrives-at-green.md). The agent checked that `BoatPass` in PR #94's model is guarded only by the signal's state and has no fairness, and that no existing scenario has a boat arriving during a green. Updated `#88` (state-based `Pass` rule, `boat_enter` measured from the later of the green and the boat becoming first, `S21` in the index), `#96` (author `S21`, fix `S20`'s turn-back) and `#91` (`S1`–`S21`). No change to SPEC.md, the model or the glossary, and no ADR.
