# Grilling record for one orchestrator that runs every wave of a selection

- **Who:** Alef Keuffer, no bridge role (shared tooling)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); skills `grill-with-docs` (user skill), `grilling` (user skill), `domain-modeling` (user skill)
- **Goal:** decide how one or more orchestrators implement #307–#324 in waves without Alef relaying each step, delegating the preparation tickets that ticket threads need, and without the orchestrator's context growing with every ticket
- **Context given:** the wave launcher and parallel tickets records, `/launch-wave` and `tools/nextwave/README.md`, the #309 agent-log entries that filed #409 and #421, AGENTS.md, `nextwave.py`'s listing of #307–#324, the open PRs and `main`'s ruleset (CI required, no review)
- **Prompt (summary):** propose a prompt for orchestrators that implement #307–#324 in waves and delegate the creation of preparation tickets, keeping their context small.
- **Outcome:** Accepted. [The grilling record](../docs/grilling/2026-12-16-run-waves.md), Q1–Q17, settles a stateless `/run-waves` skill with rolling launches and merges on green CI; ticket threads that report through an `outputSchema`, file their own `Prep:` tickets (reusing an open one that covers the need) and stop; a replan delegate per launch batch that resolves overlaps and folds duplicate preparations; and the blocked-thread rules in `.claude/skills/run-waves/ticket-thread.md`, AGENTS.md unchanged. By the session's end #307–#313 had closed, so the selection is #318–#324. Three tickets proposed. No ADR, glossary change or spec id; nothing copied from the airlock. No code or tickets in this session.
- **Where it was wrong:** it did not foresee two ticket threads filing preparation tickets for the same problem.
- **Caught by:** Alef, during the grilling (Q15).
