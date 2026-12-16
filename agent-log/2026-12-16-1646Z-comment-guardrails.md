# Guard Pages JavaScript and Python checker comments

- **Who:** Alef Keuffer, shared tooling (no bridge role)
- **Tools:** T3 Code, Codex GPT-6.3 Astra, mattpocock-skills:implement, mattpocock-skills:tdd, mattpocock-skills:code-review and mattpocock-skills:pr from ~/.agents/skills
- **Goal:** close the two comment coverage gaps in [#346](https://github.com/Alef-Keuffer/liftbridge-controller/issues/346).
- **Context given:** AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md §3.2, #346 and the comment standard Q6 and Q10.
- **Prompt (summary):** Implement the shared tooling ticket, review it and open the PR with before-and-after evidence.
- **Outcome:** Accepted after review. The [Node test](../site/comments.test.js) now scans both top-level JavaScript folders. [Ruff](../ruff.toml) checks both Python checkers and [CI](../.github/check_comments.py) limits the traceability exception to ID lines. Temporary probes reproduced both gaps and verified the fixes and vendor exclusion. Ruff 0.8.6 and 381 shared tests passed, including the live-form test run separately after building Ada. No bridge requirement IDs changed. No airlock copies.
