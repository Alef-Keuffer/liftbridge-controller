# Grilling record: caching GNATprove results across Ada sessions

Held on 2026-12-09 with `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling` in T3 Code (Claude Code), after `/implement` sessions on the Ada stack felt slow.

**The problem.** CI's `ada-prove` job already caches proof results (`--memcached-server=file:$GNATPROVE_CACHE_DIR` with `actions/cache`, from #161). Local sessions do not: each T3 worktree starts without `ada/obj/`, and `alr test` runs `alr -n gnatprove` with no cache, so every `/implement` session proves the whole crate from scratch, and agents then rerun the whole crate after each edit instead of the unit they changed.

**Measurements** (this Mac, 14 cores, 2720 checks, `--level=2 -j0`):

| Run | Wall | CPU (user + sys) |
| :- | -: | -: |
| Cold, no cache (today, once per session) | 239 s | 2257 s |
| Warm `obj/`, nothing changed | 1 s | 1 s |
| Two cold runs at once, one shared file cache | 402 s each, both all proved | 1466 s, 1789 s |
| Fresh `obj/`, cache filled | 3.8 s | 11 s |

The proofs are cheap one by one (no check over 2 s, max 48735 steps) and `-j0` keeps about 9 of 14 cores busy: the time is the volume of checks re-proved, not hard checks or poor parallelism. Concurrent writers to one file cache did not corrupt it. One full proof fills it with about 15000 files, 75 MB; it has no eviction, and deleting it costs one cold run.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Target local `/implement` sessions first; CI only moves onto the same mechanism. | CI already caches. |
| Q2 | `bridge.gpr` `Proof_Switches` adds `--memcached-server=file:<dir>`, the dir from `external ("GNATPROVE_CACHE_DIR")`, defaulting to `$HOME/.cache/gnatprove`, shared by every worktree. CI keeps setting `GNATPROVE_CACHE_DIR` and drops its own flag. | The gpr cannot create the directory: the change must make sure it exists (or the docs say to create it). GNATprove's cache keys on the VC and prover, so soundness is unchanged. |
| Q3 | `ada/AGENTS.md`: while iterating, prove only the unit or subprogram edited (`alr gnatprove -- -u <file>.adb`, or `--limit-subp`); run the full `alr test` once before reporting. | The one command of TEST.md, section 3.2, is unchanged. |
| Q4 | Keep `-j0`. | Parallel sessions share the cores; a cap slows a session alone. |
| Q5 | No ADR, no glossary term: reversible tooling, no domain language. Tickets from `/to-tickets`, run by the team, in the test driver role. | |
