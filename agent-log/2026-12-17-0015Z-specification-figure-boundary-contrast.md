# Specification figures' boundaries reach 3:1 in the light theme

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code, Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:pr`, repo `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #452 (preparation for #322)
- **Context given:** issue #452, `showcase/specification/`, AGENTS.md
- **Prompt (summary):** launched by `/run-waves`: implement #452, then open its pull request; skip the final `./check` and run only targeted tests.
- **Outcome:** test first: `showcase/specification/browser.test.js` now checks that every node, cluster and arrow stroke in the four figures reaches 3:1 against the page in both themes; it failed in the light theme with `#999` at 2.63:1. `showcase/specification/specification.js` now gives the light (`neutral`) render `themeVariables` `nodeBorder` and `clusterBorder` `#767676`, and the check passes; the README says so. Only `node --test showcase/specification/browser.test.js` was run, as the prompt asked; the final `./check` was skipped.
- **Where it was wrong:** the first check left out the cluster boundaries the fix also darkens.
- **Caught by:** the `mattpocock-skills:code-review` pass; the check now includes `g.cluster` and passes.
