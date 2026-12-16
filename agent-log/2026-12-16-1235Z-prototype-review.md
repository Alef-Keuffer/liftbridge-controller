# Local Overview and Simulation review

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Codex GPT-6.3-astra, user-supplied `implement` and `pr`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** [#295](https://github.com/Alef-Keuffer/liftbridge-controller/issues/295), review both prototypes before rollout.
- **Context given:** AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md, ADR-0015 and ADR-0016, grader experience Q1, Q6, Q21, Q47–Q48, Q51, Q53 and Q55.
- **Prompt (summary):** Implement #295 as test driver and push a PR.
- **Outcome:** corrected locally, team acceptance pending. Clarified the S1 replay link, kept Step steady throughout S5 (D8, T5, T6), and separated the source filename from Close. Recorded [both themes and pending decisions](../docs/review-295/README.md). Extended the existing S5 browser test. Reused the Chrome harness from pages/browser.test.js in a temporary local capture script for screenshots and measurements. No airlock copies or public artifact changes. Ruff, tracecheck compilation, 192 Python tests, 147 site tests and 21 browser tests passed, including live replay after a local Ada build.
