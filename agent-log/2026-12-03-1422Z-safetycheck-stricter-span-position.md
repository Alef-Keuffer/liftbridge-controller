# The safety checker sets the span position on every span message

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:implement`, `mattpocock-skills:tdd` and `mattpocock-skills:code-review`
- **Goal:** Issue #47: rebuild `safetycheck/` around one replay of the log into bridge states, checking lines
- **Context given:** issue #47, `safetycheck/`, `AGENTS.md`, `docs/adr/0008-one-python-step-checks-every-implementation.md`, rows Q1 to Q3 and Q18 of the [grilling record](../docs/grilling/2026-12-03-architecture-review.md) of 2026-12-03
- **Prompt (summary):** `/implement #47 as test driver`.
- **Outcome:** accepted, then corrected in issue #71 (P1 and P3 checked after each message). Against `main`, which already replays the log into `Bridge` states (PR #59): each of the four span messages now sets the span's position whatever it was before, where `main`'s `MOVES` moved it only from the position a motor command starts from; `read_log(lines, name)` is renamed `read_lines`. `main`, the command line and the exit codes are unchanged. Regression tests pin the logs the stricter position reports (P1, P3). Nothing was copied from the airlock. The 33 checker tests and Ruff 0.8.6 pass.
- **Where it was wrong:** the single span position reports more than the old checker on three logs whose span messages come out of order: `In(Span, Raised)` with no `Motor(Raise)`, then the road light green (now P1); a second `Motor(Raise)` after `Raised`, then the boat signal green (now P3); `In(Span, Down)` with no `Motor(Lower)`, then the boat signal green (now P3). SPEC.md's P1 and P3 windows call these logs safe. The team kept the stricter checker; three regression tests pin the cases, and #65 asks an oracles session to reword P1 and P3 to match.
- **Caught by:** the spec sub-agent of `mattpocock-skills:code-review`, which ran both versions on these logs
