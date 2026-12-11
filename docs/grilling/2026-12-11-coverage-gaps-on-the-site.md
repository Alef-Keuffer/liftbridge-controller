# Grilling record: the coverage gaps on the site

Held on 2026-12-11 with `mattpocock-skills:grill-with-docs` in Claude Code (Opus 5.5), on the landing page's coverage list, which shows "Transitions: 34 of 35", "Properties: 11 of 12" and "Decisions: 5 of 22" exercised by a scenario line. Cite its questions as "site coverage gaps, Q1". It revises [Site for grading](2026-12-10-site-for-grading.md), Q10, which kept the counts as facts and not verdicts.

**The problem.** The counts are true, but a grader reading them cannot tell a missing test from a deliberate exclusion:

- `T35` (`Passing -> Confirming: ChannelClear [not confirmed]`) is a sub-message race that TEST.md criterion 1 excludes from the scenarios; TLC and unit tests in each language cover it ([scenario coverage](2026-12-04-scenario-coverage-gaps.md), Q2, Q8).
- `P3` is checked by `safetycheck` over every whole log, and `s21` names it in its `# Verifies:` header, but no expected-log line carries it.
- Most decisions (D ids) are design choices that no log line can show; criterion 4's design-conformance review checks them.

The capture (`site/runs/ids.json`) already holds each id's other evidence: TLA+ actions, SPARK proofs, and AUnit, JUnit and Rust tests. Of the 19 ids no line exercises, `T35`, `P3` and 14 decisions have a test, a proof or a TLA+ action; `D1`, `D2` and `D22` have only `Implements:` tags.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Explain the gaps instead of closing them: the counts stay as facts, no kind is dropped, and no scenario is added (the spec freeze, ADR-0012). | Site for grading, Q10 |
| Q2 | Tag `P3` on the `Out(River, Signal(Green))` line of `scenarios/s21_arrives_at_green.expected.txt` (`# T10; P3; P4: BOAT_WAIT_LIMIT (19 s)`), where the invariant starts to hold. The edit is a comment only: no message, order or bound that tracecheck matches changes, so it stays within the freeze's intent. | Oracle role, reviewed by a member other than its author |
| Q3 | Keep decisions in the counts, with a note that most are design choices checked by criterion 4's review. Dropping the kind would hide 17 ids. | |
| Q4 | Each kind gets a fixed one-line reason that links its source: TEST.md criterion 1 for transitions, `safetycheck` (TEST.md, section 3.2) for properties, criterion 4's review for decisions. | Kept by Q6 |
| Q5 | The counts, second counts and reasons come from `SourceCore`, so the landing page and the trace page say the same (#262). | |
| Q6 | Each kind also shows a second count, computed from the capture: of the ids no scenario line exercises, how many a unit test, a proof or a TLA+ action verifies ("the other 1 verified by a unit test, a proof or the TLA+ model"). The trace page points each such id to its tests, proofs and TLA+ actions. A count from the tags beats fixed text: it is per id and follows every recapture. | Revises Q4's fixed text alone |
| Q7 | "Verified" counts unit tests (AUnit, JUnit, Rust tests), SPARK proofs and TLA+ actions; an `Implements:` tag does not, since citing an id does not check it. `D1`, `D2` and `D22` then show as checked by neither, which is true: only the design review checks them. | |
| Q8 | Two independent tickets: an oracle ticket for Q2, and a test driver (Ada) ticket for Q3 to Q7 in `site/` (`source-core.js`, `index.html`, `trace.html`) with a recapture. | |
| Q9 | No glossary entry ("exercised", "verified" and "coverage" are tooling words, not the bridge's) and no ADR (nothing here is hard to reverse). | |

## For the tickets

- **Oracle:** tag `P3` on the `Out(River, Signal(Green))` line of `scenarios/s21_arrives_at_green.expected.txt` (Q2).
- **Test driver (Ada):** in `site/`, add to each kind's coverage line the second count of Q6 and Q7 and the reason of Q4, from `SourceCore`, on the landing page and the trace page; on the trace page, point each id no line exercises to its tests, proofs and TLA+ actions; recapture (Q3 to Q8).
