# Tickets for moving the Showcase and the session tools off the root

- **Who:** Alef Keuffer; ticket planning, no bridge role (the tickets are test driver work and shared tooling)
- **Tools:** T3 Code with Claude Code (Opus 5.5); skill `to-tickets` (user skill)
- **Goal:** turn the top-level folders record into tickets
- **Context given:** [docs/grilling/2026-12-16-top-level-folders.md](../docs/grilling/2026-12-16-top-level-folders.md) and its handoff table; `docs/agents/issue-tracker.md`; issues #365, #367, #368 and #371–#374
- **Prompt (summary):** `/to-tickets` on the top-level folders record.
- **Outcome:** accepted. #389 (move the Showcase under `showcase/`, with `pages/` as `showcase/build/`; test driver) and #390 (move the session tools under `tools/`; no role), both `ready-for-agent`. Native blocking edges: #389 blocks #365, #367, #368 and #390; #390 blocks #372, #373 and #374. The bodies of #365, #367 and #368 now name the `showcase/` paths, with a note that published URLs do not change. #372–#374 name `nextwave.py` only by file name, so their bodies are unchanged.
