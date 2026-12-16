---
name: plan-waves
description: Predict the files each selected ticket will write, store them in the ticket bodies, and propose how to resolve overlaps and hotspots. Usage /plan-waves 301-303,308.
disable-model-invocation: true
---

# /plan-waves

The selection is the same one `nextwave.py` takes: issue numbers, comma lists and ranges (`301-303,308`), or `--label`/`--title` filters. The decisions are in `docs/grilling/2026-12-16-wave-launcher.md`, Q11, Q12 and Q13; the `Writes:` format is in `tools/nextwave/README.md`.

Claude Code reads this skill from `.claude/skills/plan-waves/` and Codex (`$plan-waves`) from `.agents/skills/plan-waves/`, a symlink to it. Run every command from the repo root. Writing the predictions into the ticket bodies is this skill's job; the user reviews and corrects them there. Blocker links, new tickets and rewordings wait for the user's choice.

## 1. Resolve the selection

```sh
python3 tools/nextwave/nextwave.py <selection>
git rev-parse --short origin/main
```

The script fetches `origin/main`. Note its short SHA and today's date (`YYYY-MM-DD`): every note of this run carries them. The tickets to plan are every ticket the output places in a wave, skips as `blocked by`, or puts in no wave; closed and in-flight tickets, and those with sub-issues or no `ready-for-agent` label, are left out. Done when you have the list of tickets and each one's wave, or none.

## 2. Predict each ticket's writes

For each ticket, read it (`gh issue view <n> --comments`), the records and ADRs it cites, `AGENTS.md`, and the code it will touch, as its implementing session would. List the files it will create or change:

- a path for each file, relative to the repo root;
- a glob (`tools/nextwave/test_*.py`) or a folder ending in `/` only when the ticket names a set of files you cannot list yet;
- the tests, fixtures, docs and CI files the change drags in, not only its main file;
- no `agent-log/` entry: it never counts.

Prefer the narrowest entry that still covers the work: a folder where a file would do makes false overlaps. Done when every ticket has a list you could defend file by file.

## 3. Store the predictions

In each ticket body, replace an existing `Predicted by /plan-waves` note and its `Writes:` line, or append them at the end when there is none:

```
Predicted by /plan-waves at <sha> on <date>
Writes: `path/one.py`, `path/two/`, `glob/*.md`
```

Write the body with `gh issue edit <n> --body-file <file>`, keeping the rest of it byte for byte. Then check that the script reads it back:

```sh
gh issue view <n> --json body --jq .body | python3 -c "import sys; sys.path.insert(0, 'tools/nextwave'); import nextwave; print(nextwave.prediction(sys.stdin.read()))"
```

Done when that prints `('<sha>', '<date>', [...])` with your list, for every ticket.

## 4. Find overlaps and hotspots

Entries match files as `tools/nextwave/README.md`, *Predicted writes*, says. Two entries overlap when one file can match both.

- **Overlap**: two tickets of one wave whose writes overlap. Check every pair in every wave.
- **Hotspot**: a file predicted by 3 or more tickets of the selection, in any waves.

## 5. Propose, then let the user choose

Report each overlap with the tickets and the shared files, and propose, in this order:

1. a preparation ticket that removes the shared edit (say what it would change);
2. a split: reword one ticket so it writes its own folder instead (give the new wording);
3. a blocker link that splits the wave: the higher issue number is blocked by the lower, written `CHILD:BLOCKER` (`365:364`).

Report each hotspot with its tickets, and recommend a preparation ticket that removes the shared edit. Leave creating it to the user.

Ask the user which option each overlap takes. Then:

- for the accepted blocker links, run `python3 tools/nextwave/nextwave.py --apply 365:364,368:367` (a link already there is left alone);
- for an accepted split, edit that ticket's body with the wording the user approved, and redo steps 2 and 3 for it;
- for a preparation ticket, give the user its title and body to file.

Rerun `python3 tools/nextwave/nextwave.py <selection>` and show the new waves. Done when every overlap has the user's answer and the accepted links are applied.
