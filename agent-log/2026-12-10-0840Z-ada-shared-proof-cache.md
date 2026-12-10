# Ada: shared GNATprove proof cache for every worktree and CI

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, Claude Code built-in `code-review`
- **Goal:** #216, a shared GNATprove proof cache for local worktrees, with CI moved onto it
- **Context given:** issue #216, `docs/grilling/2026-12-09-ada-proof-cache.md` (Q1, Q2, Q4), `ada/AGENTS.md`, `.github/workflows/ada.yml`
- **Prompt (summary):** `/implement #216 as test driver`.
- **Outcome:** accepted. `ada/bridge.gpr` `Proof_Switches` gains `--memcached-server=file:<dir>`, `<dir>` from `GNATPROVE_CACHE_DIR` and defaulting to `$HOME/.cache/gnatprove`; `-j0` kept. GNATprove fails with "file caching: no such directory" when the directory is missing (seen first), so `ada/alire.toml` gains an `alr test` action that creates it before `alr -n gnatprove`. CI's `ada-prove` drops its own `--memcached-server` flag and keeps `GNATPROVE_CACHE_DIR` and its `actions/cache` step. `ada/AGENTS.md` lists the switch and marks it as tooling. TEST.md unchanged. Timings on this Mac: `alr test` with no cache directory, 473 s wall; `alr -n gnatprove` from a fresh `obj/` in a second worktree with the cache filled, 2.9 s, all 2720 checks proved.
- **Where it was wrong:** the first `mkdir` action used `${GNATPROVE_CACHE_DIR:-…}`, which treats an empty variable as unset, unlike the gpr's `external`.
- **Caught by:** the `code-review` pass; changed to `${GNATPROVE_CACHE_DIR-…}`.
