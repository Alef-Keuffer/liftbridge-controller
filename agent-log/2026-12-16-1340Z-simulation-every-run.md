# Play every captured run in Simulation

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Claude Opus 5.5, user-supplied `implement` and `pr`, `mattpocock-skills:code-review`
- **Goal:** [#299](https://github.com/Alef-Keuffer/liftbridge-controller/issues/299), Simulation for every captured scenario, language and run.
- **Context given:** AGENTS.md, ADR-0015, ADR-0016, grader experience Q2, Q8, Q17–Q20, Q47 and Q50, site/player.html, simulation/ and pages/browser.test.js.
- **Prompt (summary):** Implement #299 as test driver, push and open a PR.
- **Outcome:** Accepted after review. Simulation reads the player's bookmark form (`?run=&impl=&log=#step=`) and keeps it as the reader picks a scenario, language or run, steps, seeks or plays at 1×, 4× or 16×. Changing language or run keeps the event matched to the same expected line. Full player opens the same event. Under the diagram it shows the line's ids and the expected line it matched, with bounds. Each controller row shows its running timer, and the capture's two verdicts sit above the diagram. The drawing shows `Alarm` (E3). A new offline Chrome test plays all 84 runs of the three languages against `Bridge.snapshots` (J1, J2, D8). In S14 the span stays rising beside the alarm. It also checks steady stepping and log scrolling at 1366×768, 360×740 and 1440×900, and the S3 verdicts. Helpers reused from site/source-core.js and site/bridge.js unchanged. Nothing copied from the airlock. Node site tests, Python tests for pages and site, and every browser test passed. The live test used a prebuilt bridge_main from another worktree with identical ada/src. Ruff is not installed here, and no Python changed.
- **Where it was wrong:** At 360 px a wrapping timer and a two-line expected match moved the log during stepping. It swallowed a failed summary.json fetch. It tagged page code `Implements: S3, S5`.
- **Caught by:** The existing Step steadiness test and standards review.
- **Harness fix:** The every-run test now checks Step and log position on every step for each language.
