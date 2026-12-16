# A comment standard, one comment sweep of the Showcase site, and a scoped follow-up bar

- **Who:** Alef Keuffer; no bridge role (a grilling session on repo conventions and the Showcase site)
- **Tools:** T3 Code, Claude Code, Opus 5.5; `grill-with-docs`, `grilling` and `domain-modeling` (user skills in `~/.claude/skills`); the pstack `comment-sicko` agent definition (`cursor/plugins`, `pstack/agents/comment-sicko.md`) was read, not run
- **Goal:** decide how to run the comment-sicko over the Showcase redesign (#295–#324) and what coding standard makes repeated sweeps unnecessary
- **Context given:** `AGENTS.md`, ADR-0012, `docs/agents/triage-labels.md`, the Showcase tickets #301–#324, the comment density of `site/` and `pages/`
- **Prompt (summary):** run the comment-sicko on the new GitHub Pages implementation, and add something to the coding standards so it need not run often
- **Outcome:** accepted. [Grilling record](../docs/grilling/2026-12-16-comment-standard.md), Q1–Q10: a **Comments** subsection for `AGENTS.md`, a narrow CI check (ruff `ERA001`, `FIX001`–`FIX004`, `PGH004`; one `node --test` check in `site/`), one sweep of `site/` and `pages/` keeping traceability ids, and a separate ticket for the `MUST KILL` refactors. ADR-0012 amended: the follow-up bar applies only to `SPEC.md`, `TEST.md`, `scenarios/`, `model/` and `safetycheck/`, and the bar and the freeze end on 2026-12-18. No code, configuration or tickets written; the user runs `/to-tickets`.
- **Where it was wrong:** it first read the follow-up bar literally and proposed dropping larger refactors and avoiding a ticket; the user said the bar was meant only for the spec and its checks
- **Caught by:** the user, in round 1
- **Harness fix:** ADR-0012 amendment scoping the bar; `triage-labels.md` and `AGENTS.md` follow in the implementation PR
