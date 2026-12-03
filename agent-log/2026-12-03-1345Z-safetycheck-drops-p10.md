# The safety checker stops checking P10

- **Who:** Alef Keuffer; test driver
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** remove the P10 check from the shared safety checker, issue #52
- **Context given:** issue #52, [ADR-0009](../docs/adr/0009-span-sensor-starts-at-road-light.md), `safetycheck/`; stacked on PR #55 (issue #51)
- **Prompt (summary):** `/implement #52 as test driver`, stacked on top of PR #55.
- **Outcome:** accepted. `safetycheck/safetycheck.py` loses `CLEARANCE_TIME`, `_check_p10` and its place in `CHECKERS`; `safetycheck/test_safetycheck.py` loses the `P10` tests and P10 from `ExpectedLogsPass`'s `Verifies:` ids. Every other property, the command line and the exit codes are unchanged. Ruff 0.8.6 and the 23 checker tests pass, every gapless expected log included. The expected logs still name P10 and `CLEARANCE_TIME` in comments; they belong to the oracles and change in their own ticket. The branch was put on a stack with `gh stack init`, as `docs/agents/stacked-prs.md` says. Reviewed with `mattpocock-skills:code-review` (standards and spec): no findings beyond this entry.
