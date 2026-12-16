# Grilling record for planning and launching waves of ticket sessions

- **Who:** Alef Keuffer, no bridge role (shared tooling)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); skills `grill-with-docs` (user skill), `grilling` (user skill), `domain-modeling` (user skill)
- **Goal:** decide how to automate choosing and launching parallel ticket sessions, which Alef did by pasting issue numbers into a launch prompt
- **Context given:** the two launch threads (the Claude wave for #301–#308, the Codex wave for #344–#348), AGENTS.md, the parallel tickets grilling record, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md` and the open issues with their labels and blocker links
- **Prompt (summary):** Can a skill detect the next wave and launch it, and which parts can be made deterministic?
- **Outcome:** Accepted. [The grilling record](../docs/grilling/2026-12-16-wave-launcher.md), Q1–Q19, settles a tested script `nextwave/nextwave.py` that lists ready tickets and every wave from the blocker graph, a `/launch-wave` skill that launches wave 1 through `t3_thread_launch`, a `/plan-waves` skill that predicts each ticket's writes and turns overlaps into preparation tickets, splits or blocker links, staleness stamped with a `main` SHA and replanned at launch only, a check against open PRs' changed files, and a report-only `--lint`. Four tickets proposed. No ADR, glossary change or spec id; nothing copied from the airlock. No code or tickets in this session.
- **Where it was wrong:** It first proposed a hand-written `Writes:` line kept by triage, which only moved the burden, and a manual replan after each preparation ticket.
- **Caught by:** Alef, during the grilling (Q11, Q16, Q17)
