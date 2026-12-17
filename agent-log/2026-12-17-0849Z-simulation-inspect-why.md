# Simulation says why Inspect source is disabled

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Claude Opus 5.5), launched by `/run-waves`; skills `user:implement` (`~/.claude/skills/implement`), `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** #468, defect 18 of #463: at step 0 Simulation's disabled "Inspect source" gave no reason
- **Context given:** issue #468, `.claude/skills/run-waves/ticket-thread.md`, AGENTS.md
- **Prompt (summary):** implement #468 as test driver, then open its pull request.
- **Outcome:** accepted, pull request pending review; serves S5 (the scenario the page opens on). A browser test, written first and seen failing, checks that at step 0 the control, marked `aria-disabled` so that it keeps keyboard focus, is described by visible text saying no expected line matched and that Step enables it, that a click does nothing, that the text fits unclipped at 360 px, and that text and description are gone once a step enables the control. The text sits in the fixed-height match line under the diagram, so the Step button and log keep their place. Only `showcase/simulation/` changed (`index.html`, `simulation.js`, `browser.test.js`, `README.md`); nothing copied from the airlock.
- **Where it was wrong:** the first version used the native `disabled` attribute, which takes the control out of the tab order, so a keyboard user never reached its description.
- **Caught by:** the `mattpocock-skills:code-review` spec and standards review, which also asked for the `Verifies:` tag and these log fields.
- **Harness fix:** none; the required `site-check` job in CI then failed the 360 px fit check (CI's fonts are wider, so the explanation wrapped to three lines), and the explanation was shortened to "No expected line at the start: press Step to inspect source."
