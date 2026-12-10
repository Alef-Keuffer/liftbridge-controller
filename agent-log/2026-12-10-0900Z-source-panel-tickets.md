# Source panel tickets published: #220–#224

- **Who:** Alef Keuffer, test driver (Ada owner); tickets only, no code written
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:to-tickets`
- **Goal:** Turn the source panel grilling record into tickets.
- **Context given:** [docs/grilling/2026-12-10-source-panel.md](../docs/grilling/2026-12-10-source-panel.md) and its draft tickets, ADR-0015, `docs/agents/issue-tracker.md`, issue #210 as the format model, `site/player.html` (model mode).
- **Prompt (summary):** `/to-tickets` on the source panel grilling record.
- **Outcome:** accepted. The record's three draft tickets became five, all role test driver, `ready-for-agent`, with native blocking edges: #220 captures copy cited sources; #221 drawer with code view in the player's scenario mode and `node --test` in CI (blocked by #220); #222 hash and `localStorage` state, #223 drawer on `model.html` and the player's model mode, #224 rendered Markdown view (each blocked by #221). Two choices agreed with the user: #222 encodes the full `r|c` view field from the start so #222 and #224 stay independent; #223 links each model-mode step's action name to its definition line in `model/LiftBridge.tla`, which the record left implicit ("both modes").
