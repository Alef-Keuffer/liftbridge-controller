# Grilling record: fixing the safety checker's P1 and P3

Held on 2026-12-03 with `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling` in T3 Code (Claude Code), after a review of PR #66 (issue #47) with `code-review`.

**The problem.** PR #66 replays the log into one span position (`down`, `rising`, `raised` or `lowering`, set by the last span message), and PR #67 (issue #65) rewords P1 and P3 in SPEC.md to match. The review found that the checker still checks P1 and P3 as triggers on chosen messages, and misses cases the new wording forbids:
- **P1:** the road being open is reported only on `Out(Span, Motor(Raise))`; `Out(Span, Motor(Lower))` or `In(Span, Raised)` can take the span out of `down` while the road is open, and nothing is reported.
- **P3:** a green boat signal is reported only on `Out(Span, Motor(Lower))`; `In(Span, Down)` or a second `Out(Span, Motor(Raise))` while the signal is green is not reported.

It also found that #66 targets `main` while the SPEC.md change sits above it, so #66 could land on `main` with a checker stricter than SPEC.md; and that the stricter position reverses Q1 of the [architecture review](2026-12-03-architecture-review.md) ("What the checker reports does not change"), recorded only in issue #65.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Keep the stricter span position: each span message sets it, whatever the position before. A motor command a working controller never sends (`Motor(Lower)` while down, a second `Motor(Raise)` while raised) can now be reported although the span never moved. | Reverses Q1 of the architecture review, as the team chose in issue #65. |
| Q2 | P1 and P3 are checked on the bridge after each message (`before`, message, `after`), not as triggers on chosen messages. P1: whenever the span's position is not down, the last road light command is red, the barriers are confirmed down, and the span is clear. P3: whenever the boat signal is green, the span's position is raised. | Closes both gaps; matches the wording of P1 and P3 one to one. |
| Q3 | Reorder the stack: #67 (SPEC.md) at the bottom, on `main`; #66 (the checker) on top of it. The two merge together. | `main` never has a checker stricter than SPEC.md. |
| Q4 | Also fix the review's other findings on #66: its agent-log entry compares against the current `main`, is named for when the session ended, and has its Outcome; the per-line test that other messages leave the span where it is comes back; each property id is written once, in `RULES`; `SETS` maps each message to a dict again; the states are paired by a generator, not kept in a list. | |
| Q5 | The reversal of the architecture review's Q1 is recorded here, with a pointer from that record. No ADR. | Cheap to reverse. |
| Q6 | P3 is reworded as the invariant: whenever the boat signal is green (from each `Out(River, Signal(Green))` to the next `Out(River, Signal(Red))`), the span's position is raised. A second `In(Span, Raised)` while the signal is green is not a violation. | P1 and P3 then have the same shape; the rule and the wording agree on every log. |
| Q7 | One violation per breach: reported at the line where the property goes from holding to broken, not on every line while it stays broken. | Existing tests keep their line numbers. |
| Q8 | While only #67 has landed, SPEC.md is stricter than `main`'s checker. Accepted. | A lenient checker only misses reports; the two merge together. |
| Q9 | Two tickets: (1) oracles: rebuild #67's branch on `main` from its own commits (2a3d200, 1de8ad0), retarget it to `main`, reword P3 as in Q6; (2) test driver, after (1): rebase #66 onto #67's branch, retarget it, `gh stack link` the two, then Q2, Q7 and Q4. | Created by the team with `/to-tickets`. |

## Glossary

No new term: **Span position** comes with #67.
