# P1 and P3 rewording moved onto main, P3 reworded as an invariant

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** put SPEC.md's rewording of P1 and P3 at the bottom of the stack, on `main`, and reword P3 as an invariant, issue #70
- **Context given:** issue #70, issue #65, PR #67, the [grilling record of 2026-12-03](../docs/grilling/2026-12-03-checker-bug-fixes.md) (Q3, Q6, Q8, Q9), SPEC.md, GLOSSARY.md
- **Prompt (summary):** `/implement #70 as oracles`.
- **Outcome:** accepted. #67's branch (`t3-alef/implement-issue-65-oracles`) was rebuilt on `main` from its own two commits, 2a3d200 and 1de8ad0, cherry-picked with no conflict, and #67 was retargeted to `main`. P3 in SPEC.md, section 2.2, now reads: whenever the boat signal is green (from each `Out(River, Signal(Green))` to the next `Out(River, Signal(Red))`), the span's position is raised. A second `In(Span, Raised)` while the signal is green leaves the position raised, so it is not a violation. #65's three logs are still violations: P1 for the first (position raised, road green), P3 for the other two (position rising, then down, while green). No expected log or scenario changed. No implementation folder or checker code was opened; the tests of `safetycheck/` (33) and `scenariocheck/` (13) and Ruff 0.8.6 were only run, and pass. Linking #66 onto the stack is left to the test driver's ticket (Q9).
