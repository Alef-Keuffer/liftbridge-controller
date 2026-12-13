# scenariocheck on the site ticketed as #285

- **Who:** Alef Keuffer, oracles
- **Tools:** Claude Code (Opus 5.5), with `mattpocock-skills:to-tickets`
- **Goal:** turn the scenariocheck-on-the-site grilling record into tickets
- **Context given:** [docs/grilling/2026-12-13-scenariocheck-on-the-site.md](../docs/grilling/2026-12-13-scenariocheck-on-the-site.md), `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`
- **Prompt (summary):** ran `/to-tickets` on the grilling record.
- **Outcome:** accepted. One `ready-for-agent` ticket with no blocking edges, #285 (test driver, Ada). It adds the scenariocheck sentence and its evidence links to the landing page's Tests stop and links the word `scenariocheck` in each summary row to that stop (Q1, Q2). It also renames the Working solution fact to "Scenarios passing scenariocheck" and updates its test (Q3). No recapture.
