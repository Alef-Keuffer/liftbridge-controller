# nextwave.py holds conflicting tickets and marks stale predictions

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `implement` (user skill), `tdd` (user skill), `code-review` (user skill)
- **Goal:** #371, `nextwave/nextwave.py`: the `Writes:` format, conflict holds and stale marks
- **Context given:** issue #371; the wave launcher record, `docs/grilling/2026-12-16-wave-launcher.md`, Q3b, Q11 (format only), Q16, Q18; the script and tests from #370
- **Prompt (summary):** `/implement #371`.
- **Outcome:** accepted. `nextwave/README.md` fixes the format: the note `Predicted by /plan-waves at <sha> on <YYYY-MM-DD>`, then `Writes:` with comma-separated paths, globs (`fnmatch`) and folders (ending in `/`); the last note counts. A wave 1 ticket whose writes cover a file an open PR changed (`gh pr diff --name-only`) is listed under `Held:` instead of as ready. A ready ticket is marked `(stale since <sha>)` when a covered file changed on `origin/main` since the SHA, git does not know the SHA, or a blocker closed on or after the prediction's date; `agent-log/` never counts. The script now runs `git fetch --quiet origin main`. Offline tests cover each case the ticket lists. Deviation to accept on purpose: a ticket with no prediction has no SHA to show, so it is marked `(stale: no prediction)`.
- **Where it was wrong:** the README first said `--lint` and `/plan-waves` already read the format; the docstring repeated the README's rules and its exit-2 line left out git; held tickets were computed with a reused variable name.
- **Caught by:** the code review (standards and spec passes).
- **Harness fix:** none.
