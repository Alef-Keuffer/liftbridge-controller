# Reviewed the checkers' architecture: one Python step checks every implementation

- **Who:** Alef Keuffer, tooling/process review (not a bridge role)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:improve-codebase-architecture`, `mattpocock-skills:codebase-design` and `mattpocock-skills:grilling`
- **Goal:** Find deepening opportunities in the codebase and decide which to take
- **Context given:** `GLOSSARY.md`, `TEST.md`, `safetycheck/`, `tracecheck/`, `docs/adr/0005-shared-safety-checker.md`, `docs/adr/0007-three-implementations-one-owner-each.md`, the airlock's `rust/tests/airlock_test.rs`, the assignment brief
- **Prompt (summary):** Run `/improve-codebase-architecture`; explore all four candidates of its report in a grilling session; record the confirmed decisions.
- **Outcome:** Accepted. The report (in the OS temp folder, not committed) proposed four candidates: one bridge-state replay in safetycheck (A), a shared folder of safety cases (B), checking lines rather than paths (C), and one shared script judging every implementation's logs (D). Grilled Q1–Q20: A, C and D taken, B dropped; reopened ADR-0005 and dropped the safety check in each language. Recorded [ADR-0008](../docs/adr/0008-one-python-step-checks-every-implementation.md), a line in ADR-0005, and the [grilling record](../docs/grilling/2026-12-03-architecture-review.md). Three tickets to follow (TEST.md and AGENTS.md; A and C; `scenariocheck/`).
- **Where it was wrong:** It first recommended against D, to mirror the airlock, and first argued for A as a shape the languages' own checks would copy; the team chose one central script, and then dropped the languages' checks, which made B moot.
- **Caught by:** the user's answers in the grilling
