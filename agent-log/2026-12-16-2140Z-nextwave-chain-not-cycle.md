# nextwave.py names the blocker of a chain behind an excluded ticket

- **Who:** Alef Keuffer; no bridge role (shared tooling)
- **Tools:** Claude Code, Claude Opus 5.5, in T3 Code; skills `implement` and `code-review` (user skills in `~/.claude/skills/`, no plugin namespace)
- **Goal:** #400, "a chain behind an excluded ticket is reported as a cycle"
- **Context given:** issue #400; `tools/nextwave/`
- **Prompt (summary):** `/implement #400`.
- **Outcome:** accepted. An unplaced ticket with no blocker outside the plan now reads "blocked by a cycle" only when its blockers lead back to it (`on_cycle` in `tools/nextwave/nextwave.py`); otherwise it reads "blocked by #N, in no wave", naming its unplaced blockers. A new offline test covers the chain; the existing cycle test still passes. `./check` passes. Nothing copied from the airlock.
- **Where it was wrong:** an edit dropped the space after `issues,` in `report`'s signature, and the first draft did not test a ticket behind a cycle but not on it.
- **Caught by:** the `code-review` standards and spec reviews.
- **Harness fix:** none; a test now covers the ticket behind a cycle.
