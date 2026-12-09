# Showcase frontend split into five tickets

- **Who:** Alef Keuffer, test driver (Ada)
- **Tools:** T3 Code (Claude Code harness), Claude Opus 5.5; `mattpocock-skills:to-tickets` (Matt Pocock's skills plugin)
- **Goal:** turn the showcase grilling record into tickets (no issue before)
- **Context given:** the [grilling record](../docs/grilling/2026-12-09-showcase-frontend.md), [ADR-0015](../docs/adr/0015-showcase-replays-captured-runs.md), `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, #191 as a ticket model
- **Prompt (summary):** `/to-tickets` on the showcase grilling record.
- **Outcome:** accepted. The grilling draft's five tickets, unchanged, published as #210 (replay player and capture), #211 (traceability panel), #212 ("About the model" page), #213 (TLA+ trace mode and demos) and #214 (local live mode), all role test driver, `ready-for-agent`, with native blocked-by edges: #211, #212 and #214 on #210; #213 on #212. No code.
