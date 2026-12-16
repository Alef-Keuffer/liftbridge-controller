# One browser test file per Showcase page

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code, Claude Opus 5.5; skills `implement` (from `~/.claude/skills`), `mattpocock-skills:code-review`
- **Goal:** #364, one browser test file per page, as a pure move
- **Context given:** issue #364, its parent #361, Q3 of `docs/grilling/2026-12-16-parallel-tickets.md`, ADR-0015 and its amendment of 2026-12-16
- **Prompt (summary):** `/implement #364 as test driver`.
- **Outcome:** corrected in review, then submitted. `pages/browser.test.js` was split by a script, so that no test line changed. The Chrome harness (the `Browser` class, `serveStatic`, `open`, `shown`, `checkBookmarks`, `staticSite` and their constants, plus `chooseTheme` and `sendKey`, which several pages use) is now `pages/harness.js`. The tests moved to `overview/`, `simulation/`, `traceability/`, `compare/`, `verification/` (Model checking), `specification/` and `process/`, each in its own `browser.test.js`, with the helpers only that page uses. The Overview file also holds the tests that start from the Overview: the shared report destinations, the theme tests and the offline report. `pages/browser.test.js` keeps the bookmarks, the broken route and the live mode. The only edited line is the path to `pages/offline.py`, which moved from `__dirname` to `REPO`. `./check` and `ci.yml` run `node --test pages/browser.test.js '*/browser.test.js'`. The traceability unit glob `'traceability/*.test.js'` would now also pick up `traceability/browser.test.js`, so `./check`, `ci.yml` and the two READMEs name `traceability/trace-core.test.js` instead. The page READMEs and TEST.md, section 3.2, name the new files. There were 27 top-level tests before and after. `site/comments.test.js` now also checks each page's `browser.test.js`, so the moved tests stay under the comment check.
- **Where it was wrong:** the splitting script put a blank line between every moved declaration, which cut the `CONTEXT_LOST` comment off from its constant. The moved tests also left the folders the comment check reads.
- **Caught by:** the `mattpocock-skills:code-review` review.
- **Harness fix:** none; the split was a one-off.
