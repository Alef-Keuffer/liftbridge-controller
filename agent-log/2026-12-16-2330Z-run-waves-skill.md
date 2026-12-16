# The /run-waves skill: one stateless orchestrator for a ticket selection

- **Who:** Alef Keuffer, shared tooling (no bridge role)
- **Tools:** T3 Code, Claude Code (Opus 5.5); skills `implement` (user skill), `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** #435, a repo skill `/run-waves <selection>` that runs a whole selection in rolling waves
- **Context given:** #435, `docs/grilling/2026-12-16-run-waves.md` (Q1, Q4, Q6–Q13, Q16), `.claude/skills/launch-wave/SKILL.md`, `tools/nextwave/nextwave.py`
- **Prompt (summary):** `/implement #435 as shared tooling (no bridge role), then /pr`.
- **Outcome:** accepted. Added `.claude/skills/run-waves/SKILL.md` and the Codex symlink `.agents/skills/run-waves`. Copied from `/launch-wave`: the T3 Code check and the launch call (title, message, worktree on `origin/main`, `clientRequestId`, `modelSelection`, `in-progress` label); changed: the ids start with `run-waves-`, the template and `outputSchema` from #435 are fixed, and there is no confirmation step. `ticket-thread.md`, `merge.md` and the *Orchestrated run* section of `/plan-waves` are other tickets' (#433, #436, #434); the skill names them but does not write them.
- **Where it was wrong:** the first draft waited on one thread at a time (a hidden wave barrier), read in-flight PRs from a second `gh pr list` capped at 30, could relaunch a ticket whose launch succeeded but whose label did not, could read an older thread's output after a fresh relaunch, dropped `/launch-wave`'s model rule, and left filed preparations without `ready-for-agent`, so `nextwave.py` would never list them.
- **Caught by:** the two-axis code review (standards and spec sub-agents).
- **Harness fix:** none; the skill text was corrected.
