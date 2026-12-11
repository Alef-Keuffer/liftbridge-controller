# Site coverage gaps ticketed as #280 and #281

- **Who:** Alef Keuffer, oracles
- **Tools:** Claude Code (Opus 5.5), with `mattpocock-skills:to-tickets`
- **Goal:** turn the site coverage gaps grilling record into tickets
- **Context given:** [docs/grilling/2026-12-11-coverage-gaps-on-the-site.md](../docs/grilling/2026-12-11-coverage-gaps-on-the-site.md), `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`
- **Prompt (summary):** ran `/to-tickets` on the grilling record.
- **Outcome:** accepted. Two independent tickets, as decision Q8 asks, both `ready-for-agent`, with no blocking edges: #280 (oracles) tags `P3` on s21's `Out(River, Signal(Green))` line (Q2); #281 (test driver, Ada) adds the second count and the linked reason to each kind's coverage line, from `SourceCore`, on the landing and trace pages, and then recaptures the site (Q3 to Q7).
