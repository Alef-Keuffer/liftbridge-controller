# Traceability collapse, deep-link landing and the anchor, linked-ids and sticky-header rules

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code, Opus 5.5), launched by `/run-waves`; skills `mattpocock-skills:implement`, `mattpocock-skills:code-review`, `mattpocock-skills:pr` and `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #471, Traceability: deep links land in view and groups collapse (site polish, Q10; defects 5 to 8)
- **Context given:** #471, the two earlier sessions' entries (`2026-12-17-1211Z-traceability-rules-blocked-on-prep.md`, `2026-12-17-1337Z-traceability-rules-blocked-on-compare-prep.md`), the site polish grilling record, AGENTS.md
- **Prompt (summary):** implement #471 as test driver, then open its pull request.
- **Outcome:** accepted for review. Both preparations (#491, #503) had merged, so the session cherry-picked the kept commits `d5f6d2e` and `0a0227e` onto `main`, unchanged: the three rules in `showcase/build/lint/rules/` with their fixtures and tests, and the Traceability collapse and deep-link landing. The three rules now pass on the whole offline build at the pull request viewports in both themes (`lintSite` with `only`), the rule tests and the Traceability browser tests pass. The code review found one bug: on the way back from Simulation, a page restored from the back-forward cache ran `show()`, which folded every group with no search, so the deep-linked group closed. Folding moved out of `show()` into `fold()`, run on load and on search input only, with a regression test. The group comment now names defect 8.
- **Where it was wrong:** the earlier sessions' `show()` folded the groups on every call, `pageshow` included.
- **Caught by:** the spec axis of the code review, then the new browser test, red before the fix.
