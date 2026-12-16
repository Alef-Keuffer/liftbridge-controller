# nextwave

`nextwave.py` lists the tickets that can start now and the waves the rest follow in. Its usage and rules are in the script's docstring; its decisions are in the [wave launcher record](../../docs/grilling/2026-12-16-wave-launcher.md).

The `/launch-wave` skill (`.claude/skills/launch-wave/`) launches wave 1 in T3 Code.

## Predicted writes

A ticket's predicted writes are two lines in its body, the note first and the `Writes:` line under it (wave launcher, Q11):

```
Predicted by /plan-waves at 1a2b3c4 on 2026-12-16
Writes: `tools/nextwave/nextwave.py`, `tools/nextwave/test_*.py`, `docs/agents/`
```

- The note gives the `origin/main` SHA the prediction was made at (7 to 40 lowercase hex digits) and its date as `YYYY-MM-DD`. Blank lines may separate it from the `Writes:` line; anything else may not.
- `Writes:` lists paths relative to the repo root, separated by commas, each with or without backticks.
- An entry ending in `/` is a folder: it covers every file under it.
- Any other entry is a path or a glob, matched with Python's `fnmatch`: `*`, `?` and `[...]` work, and `*` also matches `/`.
- `agent-log/` never counts: files under it are no overlap and make no prediction stale.

The `/plan-waves` skill (`.claude/skills/plan-waves/`, linked for Codex from `.agents/skills/`) writes this syntax, and `nextwave.py --lint` reads it as it is (wave launcher, Q11, Q3c). When a body holds several notes, the last one counts.

## What the listing does with them

- **Held** (Q3b): a wave 1 ticket whose writes cover a file an open PR changed (`gh pr diff --name-only`) is not listed as ready. It is listed under `Held:` as `#N would conflict with PR #M on <file>`.
- **Stale** (Q16, Q18): a ready ticket is marked `(stale since <sha>)` when a file its writes cover changed on `origin/main` since the SHA (`git diff --name-only <sha> origin/main`), when git does not know the SHA, or when one of its blockers closed on or after the prediction's date. A ticket with no prediction is marked `(stale: no prediction)`.

## What `--lint` reports

`nextwave.py --lint` changes nothing and always exits 0 once GitHub and `git fetch` answer. `./check` does not run it, since it needs the network.

- **Missing links** (Q3c): `#A and #B both write <entry>` for every pair of open `ready-for-agent` tickets whose writes overlap with no chain of open blocker links between them, in either direction. Writes overlap when an entry of one is covered by the other's (`tools/` and `tools/nextwave/x.py`), or when both cover a file on `origin/main` (`a/*.py` and `a/x*` overlap when `a/x.py` exists).
- **Prediction misses** (Q14): `PR #M (#N): <files>` for each merged PR whose tickets have a prediction, listing the files it changed outside their writes. A PR that closes no ticket has nothing to compare with and is skipped.
