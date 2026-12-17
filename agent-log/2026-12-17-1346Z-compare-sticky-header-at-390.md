# Compare table's sticky header stays in view at 390 px, for #471's lint rule

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code (Claude Opus 5.5) in T3 Code; skills `user:implement`, `mattpocock-skills:code-review` and `mattpocock-skills:pr`, following the project's `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** preparation #503, which blocks #471's `sticky-header` lint rule
- **Context given:** issue #503; #471's `sticky-header` rule file, kept in commit d5f6d2e; #491's stacking of `site/trace.html`
- **Prompt (summary):** launched by `/run-waves`: implement #503 as shared tooling, then open its pull request.
- **Outcome:** accepted. `site/compare.html` drops the `.table-scroll` box #488 added, whose `overflow-x: auto` held the sticky header at 700 px and below. At that width the expected-line column now wraps (its label on its own line), the run names in the header break anywhere, and the padding narrows, so the four columns fit 390 px and the header sticks to the window. `site/compare.browser.test.js` checks the sticky header at every size it already measures, not only the laptop; the phone and 390×844 cases failed before the fix. Checked by copying d5f6d2e's `sticky-header.js` into `showcase/build/lint/rules/` uncommitted and linting the offline build at the pull request viewports, light and dark, with the `overflow` and `sticky-header` rules: one violation before (`site/compare.html`, 390×844), none after. The rule file was removed again; #471 adds it. Screenshots at 390×844 read before committing. `./check` passed. The test file lies outside the ticket's `Writes:` line; the pull request says so. `/site-review` is left for before the merge.
- **Where it was wrong:** the first fix let the expected-line column, then the language titles, break anywhere, so "Expected line" stood one letter per line and "Ada/SPARK" split mid-word.
- **Caught by:** a screenshot at 390×844.
- **Harness fix:** none.
