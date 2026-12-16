# Shared report navigation and theme controls

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Codex GPT-6.3-astra, user-supplied `implement` and `pr`, `mattpocock-skills:tdd` and `mattpocock-skills:code-review`
- **Goal:** Unify the two showcase prototypes for [#296](https://github.com/Alef-Keuffer/liftbridge-controller/issues/296).
- **Context given:** AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md, ADR-0015, ADR-0016 and the grader experience record.
- **Prompt (summary):** Implement the test driver ticket, review it and push a PR.
- **Outcome:** Corrected. [Overview](../overview/index.html) and [Simulation](../simulation/index.html) share navigation, typography, theme choices and bridge cues for J1, J2, S1 and S5. The [browser checks](../pages/browser.test.js) exercise links, keyboard focus, both themes and T5 contrast. Moved the existing prototype header, theme logic and common Overview styles into report.js and report.css, adding a shared footer and system reset. Local checks passed (Ruff, compilation, 192 Python, 147 site and 25 browser tests including live replay). No airlock copies, publication or frozen input changes.
- **Where it was wrong:** The theme depended on access to browser storage. The keyboard test also depended on capture metadata.
- **Caught by:** Local review and a failing denied-storage test.
- **Harness fix:** Check system and manual choices with storage blocked. Check the full player destination independently of the capture date and revision.
