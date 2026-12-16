# The comment check covers every Showcase page folder

- **Who:** Alef Keuffer; test driver
- **Tools:** T3 Code, Claude Code, Opus 5.5; `implement` and `code-review` (user skills in `~/.claude/skills`)
- **Goal:** #382, guard every Showcase page folder's `*.js` comments
- **Context given:** #382, the [page comment check record](../docs/grilling/2026-12-16-page-comment-check.md), `site/comments.test.js`, AGENTS.md *Comments*
- **Prompt (summary):** `/implement #382 as test driver`
- **Outcome:** accepted. `site/comments.test.js` finds the page folders as the top-level folders holding a `browser.test.js` (Q1), asserts the seven pages are among them, and checks every `*.js` file in each; #381's per-page `browser.test.js` test is gone. Red first: the wider check flagged exactly `simulation/simulation.js:3` and `traceability/trace-core.js:21`, which were rewrapped with their words unchanged (Q2; `commentdiff`: 2 files, 0 non-comment changes). An injected `// TODO` and `// render(view);` in `compare/compare.js` failed the check, then were reverted. The `site/source.js` guard became a non-empty check per folder. `./check` passes. Nothing copied from the airlock.
