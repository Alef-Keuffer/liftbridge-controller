# scenariocheck gives one verdict per implementation's folder of logs

- **Who:** Alef Keuffer, with Diogo Ferreira as coauthor; test driver
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** add `scenariocheck/`, its tests and its CI step, issue #48, stacked on PR #59 (#47)
- **Context given:** issue #48, [ADR-0008](../docs/adr/0008-one-python-step-checks-every-implementation.md), [the architecture review's grilling record](../docs/grilling/2026-12-03-architecture-review.md), Q8 and Q13 to Q17, TEST.md sections 3.2 and 3.3, `tracecheck/`, `safetycheck/`
- **Prompt (summary):** `/implement #48 as test driver`, stacked on PR #59, coauthored by Diogo.
- **Outcome:** accepted. `scenariocheck/scenariocheck.py SCENARIOS ACTUALS` pairs each expected log with `<name>.actual.txt` or, for an expected log with alternatives, with `<name>.run1.actual.txt` to `<name>.run10.actual.txt`. It runs `tracecheck.check` and `safetycheck.check` on each, both imported, and prints how often each alternative matched. It fails on fewer than 10 runs, on an expected log with no actual log and on an actual log with no expected log. It exits 0, 1 or 2 (D10). Its 13 tests use hand-made logs and cover every case the issue lists, with each exit code. CI runs them on Python 3.8, and they also pass in a local `python:3.8` container. Ruff 0.8.6 passes and tracecheck is unchanged. Nothing was copied from the airlock: the airlock has no such step (ADR-0008 departs from it on purpose).
- **Where it was wrong:** an unreadable expected log left its actual logs counted as strays, so they were also reported as having no expected log. The first test file used `TestCase.enterContext`, which needs Python 3.11.
- **Caught by:** the spec axis of `mattpocock-skills:code-review` caught the strays; a reread caught `enterContext` before the first run.
- **Harness fix:** the actual logs of an unreadable expected log are no longer counted as strays, and a test asserts it.
