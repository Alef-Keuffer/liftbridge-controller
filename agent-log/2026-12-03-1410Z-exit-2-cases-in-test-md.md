# TEST.md names every case in which the checkers exit 2

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** say in TEST.md when safetycheck and scenariocheck exit 2, issue #60, stacked on PR #61 (#48)
- **Context given:** issue #60, TEST.md section 3.2, [the architecture review's grilling record](../docs/grilling/2026-12-03-architecture-review.md), Q16 and Q17
- **Prompt (summary):** `/implement #60 as oracles`, stacked on PR #61.
- **Outcome:** accepted. TEST.md 3.2 (D10) now says each checker exits 2 if a file cannot be read, if a folder is missing or is not a directory, if no log is found (`safetycheck --dir` with no `*.actual.txt`, scenariocheck with no `*.expected.txt` in SCENARIOS) or if the arguments are wrong, and that a run that checks no log never passes. safetycheck keeps its exit 2 for a line not in SPEC.md's table of the messages. The review moved scenariocheck's "like the tools it calls", which had seemed to give tracecheck and safetycheck its no-expected-log case, and split "a file or folder cannot be read" into its two cases. No code was opened: the docstrings, the issue's second criterion, went to test driver issue #63. Nothing was copied from the airlock.
