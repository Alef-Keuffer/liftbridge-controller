# Four tickets for the /run-waves orchestrator

- **Who:** Alef Keuffer, no bridge role (shared tooling)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); skill `to-tickets` (user skill)
- **Goal:** break the [run waves grilling record](../docs/grilling/2026-12-16-run-waves.md) into tickets
- **Context given:** the record, `/launch-wave`, `/plan-waves`, `tools/nextwave/` and its README, `docs/agents/issue-tracker.md` and `triage-labels.md`, ticket #373 as a format model
- **Prompt (summary):** `/to-tickets` on the record.
- **Outcome:** Corrected. The record's handoff named three tickets; the agent proposed chaining the `/run-waves` skill behind the other two, since it passes the output schema and calls the replan mode they define. Alef asked to split the skill and keep every ticket parallel and AFK. Filed #433 (`ticket-thread.md`), #434 (`/plan-waves` orchestrated run), #435 (`/run-waves` loop) and #436 (`merge.md`), all `ready-for-agent`, no blocker links: each writes its own file, and the shared contracts (the `outputSchema`, the section name *Orchestrated run*, the path `merge.md`) are fixed verbatim in every ticket that uses them. Alef confirmed that `Prep:` tickets carry `ready-for-agent` and a `Writes:` note. No spec id; nothing copied from the airlock.
