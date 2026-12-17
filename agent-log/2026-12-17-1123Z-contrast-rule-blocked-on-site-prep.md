# Contrast rule blocked on a preparation for the site's own contrast defects

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5), skill `implement` (user skill), following `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #473, the page lint's contrast rule
- **Context given:** issue #473, AGENTS.md, `showcase/build/lint/`, `showcase/specification/`
- **Prompt (summary):** Launched by /run-waves: implement #473 as test driver, then open its pull request.
- **Outcome:** Blocked on #486. A contrast rule and its fixture were written and run over the offline build: besides Specification's dark Mermaid edge labels (4.43:1, defect 16, in this ticket's folder), it found the same dark edge labels on Player, set by `site/source.js`, and the bridge labels "approach ↑" and "channel" over the canal in `site/bridge.css` (4.44:1 light, 3.34:1 dark). The whole-site lint runs in CI's browser suite, so the rule cannot land before those are fixed outside the ticket's folder. Filed #486 for them, linked #473 as blocked by it, and dropped the rule's files; the findings, two false positives included, are in a comment on #473. Nothing was copied from the airlock.
