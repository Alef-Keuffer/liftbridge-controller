# Compare three implementations against one expected log

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `mattpocock-skills:implement` (user skill `implement`), `mattpocock-skills:tdd` (user skill `tdd`), `mattpocock-skills:code-review` (user skill `code-review`), `mattpocock-skills:pr` (user skill `pr`)
- **Goal:** [#303](https://github.com/Alef-Keuffer/liftbridge-controller/issues/303), a redesigned comparison of Ada/SPARK, Java and Rust against one expected log.
- **Context given:** AGENTS.md, ADR-0015, ADR-0016, grader experience Q2, Q8, Q17, Q24, Q38, Q47a and Q50, site/compare.html, site/compare-core.js, simulation/, overview/ and pages/.
- **Prompt (summary):** Implement #303 as test driver, then open the PR.
- **Outcome:** Added `compare/` outside the Pages artifact: one card per language with its own run picker, file, verdicts and matched alternative; the rows from `CompareCore.alignRuns` with gaps, unaligned lines, times and bounds; marked rows where the runs differ, with a filter; expected lines and id chips opening the source inspector; each log line opening its step in Simulation, with `#at=` restoring focus on Back; ↑ and ↓ between rows; a card layout on phones. `alignRuns` now gives each cell its step and each row `differs`. The footer and Overview link to the new page, `pages/offline.py` builds it, and the report navigation marks a page by its path as well as its hash. Chrome tests cover S3 with independent runs, inspection, the Simulation round trip, S1 with an id chip and a bookmarked tab, and an offline read at 360×740, 390×844, 1366×768 and 1440×900 in both themes (S1, S3, T1, D8, D10). Nothing copied from the airlock.
- **Where it was wrong:** The S1 test first expected no run pickers as an empty object and waited for SPEC.md's code view, which opens rendered.
- **Caught by:** The new Chrome tests.
