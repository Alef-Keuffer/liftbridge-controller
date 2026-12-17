# The site-review skill: screenshots of every page, fresh reviewers, needs-triage issues

- **Who:** Alef Keuffer, test driver (a thread launched by `/run-waves`)
- **Tools:** T3 Code with Claude Code, Opus 5.5; skills `implement` and `tdd` (user skills), `.claude/skills/run-waves/ticket-thread.md` (repository)
- **Goal:** #469, the `site-review` repository skill of site polish Q5 and Q6
- **Context given:** #469, `docs/grilling/2026-12-17-site-polish-checks.md`, `showcase/build/harness.js`, `showcase/build/lint/`, the skills in `.claude/skills/`
- **Prompt (summary):** implement #469 as test driver, then open its pull request, following the ticket-thread instructions.
- **Outcome:** `.claude/skills/site-review/SKILL.md` (Codex reads it through the symlink `.agents/skills/site-review`) and `screenshots.js`, which builds the offline report and writes 3000 px PNG tiles of every page at the eight Q47b viewports in light and dark. `screenshots.browser.test.js` checks the tiles on a tall fixture page. `showcase/build/lint/lint.js` now exposes `eachView`, the page, viewport and theme loop the lint already used, and `FULL`. AGENTS.md says when to run the skill. One run produced 846 tiles of 24 pages and ten reviewer passes, and filed #494, #495 and #496 as `needs-triage`, each with a `rule:` line.
- **Where it was wrong:** the first run gave four reviewers about 200 tiles each. Three of them lost the early tiles from their context and reported only the last pages. In the second pass, three reviewers stopped at the account's usage limit. Only the findings the agent confirmed by opening the tiles itself were filed; the rest of the notes were not triaged.
- **Caught by:** the reviewers' own reports.
- **Harness fix:** the skill now limits a group to about 100 tiles, and each reviewer writes every finding to a notes file as soon as it sees it, so a cut-off reviewer still leaves its findings.
