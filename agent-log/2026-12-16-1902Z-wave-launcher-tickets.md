# Wave launcher tickets #370-#374

- **Who:** Alef Keuffer, no bridge role (shared tooling)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); skill `to-tickets` (user skill)
- **Goal:** turn the wave launcher grilling record into tickets
- **Context given:** [the wave launcher record](../docs/grilling/2026-12-16-wave-launcher.md) and its handoff table, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, issue #362 as a body model
- **Prompt (summary):** `/to-tickets` on the wave launcher grilling record.
- **Outcome:** Accepted. The four handoff tickets became five: Alef split the `Writes:` features off `nextwave.py`, and blocked `--lint` by `/plan-waves` because both edit `nextwave.py`. Filed as #370 (`nextwave.py` readiness, selection, waves, prompts), #371 (`Writes:` format, conflict hold, staleness; blocked by #370), #372 (`/plan-waves` and `--apply`; blocked by #371), #373 (`/launch-wave`, which also creates the `in-progress` label; blocked by #371, #372) and #374 (`--lint`; blocked by #372). All labelled `ready-for-agent`, assigned to Alef, with native blocker links. No spec id; nothing copied from the airlock.
