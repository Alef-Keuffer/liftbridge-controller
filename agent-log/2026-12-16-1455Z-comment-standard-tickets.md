# Tickets for the comment standard and the comment sweep

- **Who:** Alef Keuffer; no bridge role (tickets for repo conventions and the Showcase site)
- **Tools:** T3 Code, Claude Code, Opus 5.5; `to-tickets` (user skill in `~/.claude/skills`)
- **Goal:** break the comment standard grilling record into tickets
- **Context given:** the [grilling record](../docs/grilling/2026-12-16-comment-standard.md), ADR-0012 and its amendment, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, the open issues #301–#324
- **Prompt (summary):** `/to-tickets` on the comment standard grilling record
- **Outcome:** accepted after one round. #336 brings `AGENTS.md` and `triage-labels.md` in line with the amended follow-up bar. #337 adds the **Comments** subsection and the CI checks. #338 sweeps narration out of `site/` and `pages/` and posts the `MUST KILL` list on #339. #339 makes those refactors and preserves behaviour. The user split the sweep into #337 and #338, which form one stack. Native blocking edges: #338 by #337, #339 by #338, and #301 by #339, so that the Showcase tickets start from clean code.
- **Where it was wrong:** it proposed blocking the refactor ticket on #324 (the release), as if it ran after the Showcase tickets; the user said all these tickets run before them
- **Caught by:** the user, in round 1
