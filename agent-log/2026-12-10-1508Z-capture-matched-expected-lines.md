# The showcase capture records matched expected lines, expanded Verifies ranges and scenario sources

- **Who:** Alef Keuffer, test driver (Ada)
- **Tools:** Claude Code (Claude Opus 5.5) as a subagent; `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** #235, showcase capture: matched expected lines, `Verifies:` ranges, scenario sources
- **Context given:** issue #235; `docs/grilling/2026-12-10-player-traceability.md` (Q2, Q4, Q10, Q16); `site/capture.py`, `site/test_capture.py`, `tracecheck/tracecheck.py` (read, not changed)
- **Prompt (summary):** implement #235 test first as test driver, on a branch stacked on #234; review the diff since `t3-alef/implement-issue-234` and fix the findings; log, commit and run `finishsession.py`.
- **Outcome:** accepted by the session's own checks; awaits review. `site/capture.py` now:
  - writes `verifies_ids` per scenario, with ranges expanded ("P1 to P5" gives P1 to P5), and keeps `verifies` as the original text for the tooltip;
  - writes `expected` per run, one entry per actual line: the matched expected line's number, narration, label and bounds, each with the time measured from the two captured `ms`, or its `...` gap with `gap: true`, or `null` when no alternative matched. `ids` is now derived from it, and nothing is rechecked;
  - copies TEST.md and each scenario file and expected log into `site/runs/src/` (`scenario_paths`).
  Three new `unittest` cases cover these changes, red first. The runs were recaptured from a fresh `alr test`. Nothing was copied from the airlock.
- **Where it was wrong:** the code review found these defects: the scenario listing was duplicated; a loop variable named `after` clashed with the bound kind; the Q references were ambiguous, since several grilling records number their questions; the uncommitted-sources error named less than it checked; the module docstring repeated itself; and no test had a gap at the end of the log. All were fixed.
- **Caught by:** `mattpocock-skills:code-review` (Standards and Spec sub-agents)
- **Harness fix:** none needed
