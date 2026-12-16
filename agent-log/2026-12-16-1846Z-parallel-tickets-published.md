# Showcase preparation tickets #361–#368 and the wave links on #304–#324

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code, Opus 5.5), with the skill `to-tickets` (user skill, `~/.claude/skills/to-tickets`)
- **Goal:** turn the handoff of the [parallel tickets record](../docs/grilling/2026-12-16-parallel-tickets.md) into GitHub issues
- **Context given:** the parallel tickets record, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, and the open Showcase issues #304–#324
- **Prompt (summary):** `/to-tickets` on the record. Alef approved the seven-ticket breakdown and its blocking edges, and asked for a parent issue to group them.
- **Outcome:** accepted. Parent #361 has the sub-issues P0a #362, P0b #363, P1 #364, P2 #365, P3 #366, P4 #367 and P5 #368. Each is a test driver ticket labelled `ready-for-agent`. Native blocked-by edges were added for the preparation (Q17, Q23) and the waves of Q16. Some edges already on #304–#324 ordered work more strictly than Q16. On Alef's approval, #307 and #313 are no longer blocked by #304, since fixed paths and the Simulation page's deep links make that wait unnecessary. #319 and #320 stay blocked by #318, because #318 can change the claims they describe; a comment on #361 records the adjusted wave order.
