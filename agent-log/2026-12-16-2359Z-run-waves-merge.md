# `/run-waves` merge step: merge green PRs, one fix attempt on red CI

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `implement` and `code-review` (user skills), `caveman:caveman`, `ponytail:ponytail`
- **Goal:** #436, `.claude/skills/run-waves/merge.md`
- **Context given:** issue #436; `docs/grilling/2026-12-16-run-waves.md` (Q1, Q4, Q5, Q8, Q11, Q12); `.claude/skills/launch-wave/SKILL.md` for style; `main`'s ruleset (required checks `safetycheck`, `source-panel`, `site-check`)
- **Prompt (summary):** `/implement #436 as shared tooling (no bridge role), then /pr`.
- **Outcome:** `merge.md` written: the orchestrator watches each selection PR once with `watch_pull_request`, merges it when every required check passes, sends one fix request (check name and log link) to the ticket's thread on the first red, records it as a PR comment with the full head SHA so a fresh orchestrator counts the same, and stops with `needs_alef` (unwatching) on a second red, a conflict or a close. Nothing copied from the airlock. The trial on a real green and red PR (acceptance criterion 2) waits for the orchestrator loop (#435).
- **Where it was wrong:** the first draft armed the watch only while a check was pending, left a not-yet-started required check, a conflict, a closed PR and a refused merge unhandled, and did not pin the SHA form or the comment author of the fix-request marker.
- **Caught by:** the `code-review` skill's spec and standards sub-agents.
