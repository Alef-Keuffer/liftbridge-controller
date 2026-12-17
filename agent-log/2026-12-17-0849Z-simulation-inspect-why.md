# Simulation says why Inspect source is disabled

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Claude Opus 5.5), launched by `/run-waves`; skills `implement` (user skill), `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** #468, defect 18 of #463: at step 0 Simulation's disabled "Inspect source" gave no reason
- **Context given:** issue #468, `.claude/skills/run-waves/ticket-thread.md`, AGENTS.md
- **Prompt (summary):** implement #468 as test driver, then open its pull request.
- **Outcome:** a browser test, written first and seen failing, checks that at step 0 the disabled control is described by visible text saying no expected line matched and that Step enables it, and that the text is gone and the description removed once a step enables the control. The text sits in the fixed-height match line under the diagram, so the Step button and log keep their place. Only `showcase/simulation/` changed (`index.html`, `simulation.js`, `browser.test.js`, `README.md`); nothing copied from the airlock.
