# The Showcase and the session tools leave the repository root

- **Who:** Alef Keuffer; test driver (Showcase layout) and shared tooling with no bridge role (session tools)
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `grill-with-docs`, `grilling` and `domain-modeling` (user skills)
- **Goal:** decide whether the Showcase section folders and the session tools belong at the repository root
- **Context given:** the root listing; the parallel tickets record; ADR-0015; issues #365–#368 and #371–#374; the state of every worktree and open PR
- **Prompt (summary):** `/grill-with-docs` on whether top-level folders such as `simulation`, `process`, `specification` and `traceability` make sense.
- **Outcome:** accepted. [docs/grilling/2026-12-16-top-level-folders.md](../docs/grilling/2026-12-16-top-level-folders.md), Q1–Q11: the sections move under `showcase/`, `pages/` becomes `showcase/build/`, the session tools move under `tools/`, `site/` stays, published URLs keep their addresses. Two tickets, for `/to-tickets`. The parallel tickets record gains a pointer to it.
- **Where it was wrong:** it first argued that moving the session tools would break the Stop hook in live worktrees; each worktree runs its own branch's copy of the hook and the tools.
- **Caught by:** Alef asked to recheck the live worktrees; the recheck showed the reasoning was wrong.
- **Harness fix:** none.
