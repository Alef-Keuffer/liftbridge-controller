# Check of the grilling on coverage gaps left after S16–S21

- **Who:** Alef, oracles
- **Tools:** T3 Code (Claude Code, Claude Opus 5.5); skills `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** Check that the [coverage gaps grilling](2026-12-06-1210Z-grilling-coverage-gaps-after-s21.md) was folded into `#88` and `#96` correctly
- **Context given:** `AGENTS.md`, `GLOSSARY.md`, `SPEC.md`, `TEST.md`, [scenario coverage](../docs/grilling/2026-12-04-scenario-coverage-gaps.md), [arrives at green](../docs/grilling/2026-12-05-boat-arrives-at-green.md), issues `#88` and `#96` with their comments. No implementation folder opened.
- **Prompt (summary):** The same prompt as the earlier session: split the four gaps (`T32 -> T5 -> T6`, a non-front boat turning back, `Enter -> Stopped`, the river hardware's channel count) between `S20` and Criterion 1 unit tests, then update both issues. Asked to check it had been done correctly.
- **Outcome:** The bodies, comments and agent-log entry were already in place (PR #106). Checked against `SPEC.md`: Q1's timing holds (car at 27 s, T32 at 30 s, `BarriersDown` at 34 s, car leaves at 37 s, 3 s margins); Q2 matches §3.1 (`TurnBack` sends `ApproachClear` only at 0); Q3 and Q4 match §3.1's gating and counts. One fix: `#96` said "Rules for all five scenarios"; it now says six. No grilling record, glossary term or ADR.
