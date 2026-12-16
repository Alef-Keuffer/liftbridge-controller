# Verification results and S5 paths in the local prototypes

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Codex GPT-6.3-astra, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`, user-supplied `pr`
- **Goal:** Refine [#295](https://github.com/Alef-Keuffer/liftbridge-controller/issues/295) in [PR #329](https://github.com/Alef-Keuffer/liftbridge-controller/pull/329).
- **Context given:** Previous prototype review, AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md, ADR-0015 and ADR-0016.
- **Prompt (summary):** Implement the proposed visual and mobile improvements and update the same PR.
- **Outcome:** corrected. [Revised views](../docs/review-295/README.md) show captured scenario results by language (D10), the shared S1 and S5 elevation, and the S5 transition paths and event ids (T5, T6). The team exercise and decisions remain pending. Reused the earlier temporary Chrome capture script with mobile scrolling and landscape sizes. No airlock copies or changes to the public site. Ruff, tracecheck compilation, 192 Python tests, 147 site tests and 21 browser tests passed.
- **Where it was wrong:** The initial sticky controls switched off on short screens.
- **Caught by:** Spec review and a failing 740×360 check.
- **Harness fix:** The browser test checks that the controls remain above the log in both phone orientations.
