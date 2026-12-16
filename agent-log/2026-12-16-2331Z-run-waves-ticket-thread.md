# What a /run-waves ticket thread does when it needs a preparation

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code in T3 Code, Opus 5.5; skills `implement` and `code-review` (user skills), `pr` (`mattpocock-skills:pr`)
- **Goal:** #433, `.claude/skills/run-waves/ticket-thread.md`
- **Context given:** issue #433; `docs/grilling/2026-12-16-run-waves.md` (Q2, Q3, Q4, Q10 step 1, Q15 part 1, Q17); `tools/nextwave/README.md`; `.claude/skills/launch-wave/SKILL.md`; `tools/finishsession/finishsession.py`
- **Prompt (summary):** `/implement #433 as shared tooling (no bridge role), then /pr`.
- **Outcome:** Added `ticket-thread.md`: the thread's output schema, copied byte for byte from #433 (checked with `diff`); choosing a preparation, or `needs_alef` for the frozen files; reusing an open `Prep:` ticket before filing one; filing with the `Writes:` note and the `blocked_by` link; and stopping with a log-only pull request. Dry run of the blocked path on throwaway issues #443 (ticket) and #444 (`Prep:`): `nextwave.py` listed #444 as ready and skipped #443 as `blocked by #444`; both were closed afterwards. The hand-launched thread with the `outputSchema` (acceptance criterion 2) was not run: it needs the `/run-waves` loop or a real ticket. `./check` passed.
- **Where it was wrong:** The first draft left a blocked thread's work uncommitted without saying it overrides AGENTS.md or handling commits already made; it skipped the comment on an already-launched preparation; it did not refresh a widened preparation's prediction SHA; and it misquoted the launch template.
- **Caught by:** the `code-review` sub-agents (standards and spec).
- **Harness fix:** fixed in `ticket-thread.md` itself.
