# nextwave

`nextwave.py` lists the tickets that can start now and the waves the rest follow in. Its usage and rules are in the script's docstring; its decisions are in the [wave launcher record](../../docs/grilling/2026-12-16-wave-launcher.md).

In T3 Code, `/launch-wave <selection>` (`.claude/skills/launch-wave/`) launches wave 1 as one thread per ticket and labels each ticket `in-progress`. Without T3 Code, run the script and start the sessions by hand.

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

The `/plan-waves` skill (`.claude/skills/plan-waves/`, linked for Codex from `.agents/skills/`) writes this syntax, and the planned `nextwave.py --lint` will read it as it is (wave launcher, Q11, Q3c). When a body holds several notes, the last one counts.

## What the listing does with them

- **Held** (Q3b): a wave 1 ticket whose writes cover a file an open PR changed (`gh pr diff --name-only`) is not listed as ready. It is listed under `Held:` as `#N would conflict with PR #M on <file>`.
- **Stale** (Q16, Q18): a ready ticket is marked `(stale since <sha>)` when a file its writes cover changed on `origin/main` since the SHA (`git diff --name-only <sha> origin/main`), when git does not know the SHA, or when one of its blockers closed on or after the prediction's date. A ticket with no prediction is marked `(stale: no prediction)`.
