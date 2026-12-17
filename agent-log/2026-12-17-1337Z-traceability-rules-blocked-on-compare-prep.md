# Traceability collapse and three lint rules, blocked again on preparation #503

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code, Opus 5.5), launched by `/run-waves`; skills `mattpocock-skills:implement` and `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #471, Traceability: deep links land in view and groups collapse (site polish, Q10; defects 5 to 8)
- **Context given:** #471, #491, the site polish grilling record (`docs/grilling/2026-12-17-site-polish-checks.md`), the first session's entry (`2026-12-17-1211Z-traceability-rules-blocked-on-prep.md`), AGENTS.md
- **Prompt (summary):** implement #471 as test driver, then open its pull request; when it needs a file outside its folder, file a preparation and stop.
- **Outcome:** blocked on #503. Copied the first session's commit `f65b11b` (the `anchor`, `linked-ids` and `sticky-header` rules, their fixtures and tests, the Traceability collapse and deep-link landing) onto `main` after #491, unchanged but for one blank line in `anchor.js`, and added a README paragraph on the collapse. The three rule tests, `trace-core.test.js` and the Traceability browser tests passed. Linting the offline build with the three rules at the pull request viewports left one violation outside #471's folders: `site/compare.html` at 390×844, whose table #488 put in an `overflow-x: auto` box so its sticky header scrolls away. #503 was filed for it and #471 marked blocked by it. The work is kept in commit `0a0227e` of this branch, reverted by the next commit, for the next session to reuse with `git cherry-pick`.
- **Where it was wrong:** nothing new in the copied work; the remaining failure came from #488, which merged after #491 was planned.
- **Caught by:** running the three rules on the offline build (`lintSite` with `only`).
