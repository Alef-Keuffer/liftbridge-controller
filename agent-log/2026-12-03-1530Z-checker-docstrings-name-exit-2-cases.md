# The checkers' docstrings name every exit-2 case of TEST.md 3.2

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** issue #63: make the docstrings of `safetycheck/safetycheck.py` and `scenariocheck/scenariocheck.py` name every case in which each exits 2, as TEST.md, section 3.2, does since #60
- **Context given:** issue #63, TEST.md section 3.2, `safetycheck/`, `scenariocheck/`, `AGENTS.md`
- **Prompt (summary):** `/implement #63 as test driver`.
- **Outcome:** accepted, with one gap reported and left open. Only the two module docstrings changed (D10); they are also each tool's usage text, printed on wrong arguments. Each now lists the exit-2 cases in TEST.md 3.2's words, cites the section, and says that a run that checks no log never passes. Every case named there is one the code has. But the code also exits 2 where TEST.md names no case: safetycheck on a line with no time (`# <ms> ms`), and scenariocheck on any file tracecheck or safetycheck rejects as malformed (an expected log with bad `after`/`within` syntax, an unknown label or no time; an actual log with a line not in the table or with no time), which "like the tools it calls" may cover but does not name. As #63 says, neither the code nor TEST.md was changed; the gap is for an oracle session to settle in TEST.md, or for a code change. No code, test or expected log changed. 39 safetycheck tests, 13 scenariocheck tests and Ruff 0.8.6 pass. Nothing was copied from the airlock.
- **Where it was wrong:** the first draft of this entry said the code matched TEST.md 3.2; the agent had checked only that each case TEST.md names exists in the code, not the converse.
- **Caught by:** the spec half of `mattpocock-skills:code-review`, confirmed by running safetycheck on a one-line log with no time (exit 2).
