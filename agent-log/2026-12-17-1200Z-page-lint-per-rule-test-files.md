# Page lint rules get their own test files and lose the README table

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5), skills `implement` (user skill) and `pr` (mattpocock-skills:pr), following `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #482, preparation for #470, #471, #472 and #473
- **Context given:** issue #482, AGENTS.md, `showcase/build/README.md`, `showcase/build/lint/`
- **Prompt (summary):** Launched by /run-waves: implement #482 as test driver, then open its pull request.
- **Outcome:** The console rule's test moved from `showcase/build/lint/browser.test.js` to `showcase/build/lint/console.browser.test.js`; `browser.test.js` keeps the whole-site lint and the rule discovery test. `rules/console.js` got a first comment saying what it fails on, taken from the README's table, and the table was replaced by a sentence naming the per-rule layout. No behaviour change. Nothing was copied from the airlock.
