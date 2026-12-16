# Stable Simulation workspace for S5

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Codex GPT-6.3-astra, user-supplied `implement`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** [#294](https://github.com/Alef-Keuffer/liftbridge-controller/issues/294), a local Simulation prototype for comparison with Overview
- **Context given:** AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md, ADR-0015 and ADR-0016, grader experience Q6, Q17–Q19, Q21, Q47–Q48 and Q55.
- **Prompt (summary):** Implement #294 as test driver.
- **Outcome:** corrected. [Simulation](../simulation/README.md) steps through the captured Ada/SPARK S5 (D8, T5, T6, T14) and pauses for inspection. Moved Overview's elevation SVG, draw function and theme handling to overview/shared.js for both prototypes. Adapted the Overview header and playback controls for Simulation. Reused the site's Bridge and SourceCore in place and extended the existing Chrome harness. No airlock copies or public artifact changes. Ruff, tracecheck compilation, five Python suites, 147 Node and 21 browser tests passed. Live mode used a prebuilt executable from a worktree with identical Ada sources.
- **Where it was wrong:** The first reduced-motion assertion only observed paused playback. The selected log row had a low-contrast focus outline.
- **Caught by:** Local spec review.
- **Harness fix:** Check both motion settings during the recorded raise and use the selected foreground for keyboard focus.
