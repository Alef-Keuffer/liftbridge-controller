# `nextwave.py --lint`: missing blocker links and prediction misses

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code (Opus 5.5) in T3 Code; skills `implement` (user skill), `mattpocock-skills:code-review`
- **Goal:** #374, `nextwave.py --lint` (wave launcher record, Q3c and Q14)
- **Context given:** issue #374, `docs/grilling/2026-12-16-wave-launcher.md`, `tools/nextwave/`
- **Prompt (summary):** `/implement #374`.
- **Outcome:** `--lint` prints two reports and exits 0: every pair of open `ready-for-agent` tickets whose `Writes:` overlap with no blocker link either way, and each merged PR's files outside its tickets' `Writes:`, `agent-log/` excepted in both. One GraphQL query reads merged PRs with their files and closing tickets' bodies; `testdata/merged-prs.jsonl` records three of them (bodies cut to 120 characters). Tests written first. Asked "can't we do better?" after the first PR push, the session removed three limits it had only documented: globs now overlap through a file on `origin/main` that both cover, a chain of open blocker links counts as a link, and a PR with more than 100 files is read whole through `gh pr diff`. Only a PR that closes no ticket stays unchecked. Nothing copied from the airlock.
- **Where it was wrong:** it shipped three fixable limits as documented limits.
- **Caught by:** Alef's reread of the report.
