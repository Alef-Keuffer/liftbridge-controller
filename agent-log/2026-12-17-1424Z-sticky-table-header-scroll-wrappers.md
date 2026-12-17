# Sticky table headers inside a scroll wrapper no longer cover a row

- **Who:** Alef Keuffer, shared tooling (no bridge role)
- **Tools:** Claude Code (Claude Opus 5.5) launched by `/run-waves`; skills `implement` and `code-review` (user skills in `~/.claude/skills/`), `mattpocock-skills:pr`
- **Goal:** #507, sticky table headers stay directly under the site header, and the Overview's assessment table header is not sticky
- **Context given:** issue #507; `.claude/skills/run-waves/ticket-thread.md`; `showcase/overview/report.css`, `report.js`, `overview.css`; the Verification page's criteria table
- **Prompt (summary):** implement #507 as shared tooling, then open the pull request.
- **Outcome:** `--header-height` is right: on the Metrics page the sticky header row's top equals the site header's bottom. The fault was elsewhere. The Overview's `#assessment` table and the Verification page's tables sit in a `.scroll` wrapper with `overflow-x: auto`, which is also a vertical scroll container, so `top: var(--header-height)` pushed each header row that far down inside the wrapper, over row 2. `report.css` now sets `top: 0` for a header row inside a `.scroll` or `.table-scroll` wrapper (fix 2), and `overview.css` makes the `#assessment` header row static, as for `.intro` (fix 1). A new browser test in `showcase/overview/browser.test.js` checks, at the pull-request viewports in both themes, the Metrics header row against the site header and that no header row covers a row of either table; it failed before the fix at 1366×768. `./check` passed except one Chrome SIGKILL in `showcase/deployment/browser.test.js`, which passed when rerun alone.
- **Where it was wrong:** the first test measured the `thead` box, which does not move with its sticky cells, so it passed before the fix. A scripted edit meant for the new test also switched an unrelated test to the offline build.
- **Caught by:** the test passing before the fix (test first); the `code-review` spec and standards reviewers, for the stray edit, which was reverted.
- **Harness fix:** the test measures the `thead th` box.
