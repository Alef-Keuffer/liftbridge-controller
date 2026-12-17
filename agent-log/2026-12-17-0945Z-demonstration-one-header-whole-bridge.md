# Demonstration shows one site header and the whole bridge

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5) in T3 Code, launched by `/run-waves`; skills `implement`, `code-review` and `pr` (user skills), `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #466, defect 14 of the site polish audit (#463): the Demonstration's embedded page repeats the site header, and the bridge is cut off at 1366×768
- **Context given:** #466, #463, `docs/grilling/2026-12-17-site-polish-checks.md`, the `showcase/demonstration/` folder
- **Prompt (summary):** implement #466 as test driver, writing only the Demonstration folder, then open the PR
- **Outcome:** a new browser test in `showcase/demonstration/browser.test.js` (Verifies: D8) opens every stop at 1366×768 and 390×844, light and dark, and checks that one site header shows and that the whole bridge is in view; it failed first on the repeated header. Screenshots showed the cut bridge on the counterexample stop only: `verification/model.js` scrolls its step list into view as it opens, which pushes the bridge below the frame. `demonstration.js` now hides each embedded page's own header and footer and, once the page shows its first step, scrolls the bridge to the top of the frame when it is not fully in view. No shared module changed. The rehearsal test failed once of six runs ("S3 run 1 after reload") while other sessions loaded the machine, and passed the other five; the unchanged code passed the one baseline run.
