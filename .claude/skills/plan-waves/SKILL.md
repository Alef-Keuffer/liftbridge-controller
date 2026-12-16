---
name: plan-waves
description: Predict the files each selected ticket will write, store them in the ticket bodies, and propose how to resolve overlaps and hotspots. Usage /plan-waves 301-303,308.
disable-model-invocation: true
---

# /plan-waves

The selection is the same one `nextwave.py` takes: issue numbers, comma lists and ranges (`301-303,308`), or `--label`/`--title` filters. The decisions are in `docs/grilling/2026-12-16-wave-launcher.md`, Q11, Q12 and Q13; the `Writes:` format is in `tools/nextwave/README.md`.

Claude Code reads this skill from `.claude/skills/plan-waves/` and Codex (`$plan-waves`) from `.agents/skills/plan-waves/`, a symlink to it. Run every command from the repo root. Writing the predictions into the ticket bodies is this skill's job; the user reviews and corrects them there. Blocker links, new tickets and rewordings wait for the user's choice. An orchestrated run decides them itself (section *Orchestrated run*).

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

## Orchestrated run

The `/run-waves` replan delegate calls this skill with the prompt "Follow .claude/skills/plan-waves/SKILL.md, section *Orchestrated run*, on <tickets>". Nobody answers questions in this run: it resolves everything itself (run waves record, `docs/grilling/2026-12-16-run-waves.md`, Q6 and Q15 part 2, which amend the wave launcher record's Q12 and Q13 for orchestrated runs only). A hand-run `/plan-waves`, and `/launch-wave`, still ask the user.

1. **Predict.** Follow steps 1 to 3 with the given tickets as the selection.
2. **Hotspots.** Find them as step 4 says, among the selection. For each, read the open issues whose title starts with `Prep:` (`gh issue list --state open --search 'Prep: in:title' --json number,title,body,labels`). One that covers the hotspot and is not in flight: give it `blocked_by` links from the tickets it serves. Otherwise file a preparation ticket that removes the shared edit:
   - title `Prep: <what it changes>`, label `ready-for-agent`, `--assignee Alef-Keuffer`;
   - body: *What to build*, the `Role: **<role>**.` line of the tickets it serves, *Acceptance criteria*, `Blocks #A, #B.`, and a `Predicted by /plan-waves at <sha> on <date>` note with its `Writes:` line, as step 3 writes it;
   - then the links from every ticket it serves: `nextwave.py --apply A:P,B:P`.

   A preparation that would write `SPEC.md`, `TEST.md`, `scenarios/`, `model/` or `safetycheck/` is not filed: report it as `needs_alef` with the hotspot and its tickets (run waves, Q3; ADR-0012).
3. **Duplicate preparations.** Compare the `Writes:` and bodies of the `Prep:` tickets of the selection, those filed in step 2 included, with each other and with the `Prep:` tickets in flight. Two that cover one problem become one:
   - neither in flight: the lower number survives. Fold the other's need into the survivor's body (`gh issue edit --body-file`, rest of the body byte for byte), and widen its `Writes:` line if the need adds files;
   - one in flight: it survives only if it already covers the other's need, since a preparation in flight is never widened. If it does not, they are not duplicates: leave both, and link the other blocked by it;
   - both in flight: leave them.

   Then move the duplicate's links, before closing it, so its dependents never look unblocked: list them with `gh api 'repos/{owner}/{repo}/issues/<dup>/dependencies/blocking' --jq '.[].number'`, apply each `D:<survivor>` with `nextwave.py --apply`, and close it: `gh issue close <dup> --reason "not planned" --comment "Duplicate of #<survivor>."`.
4. **Overlaps.** After the duplicates are closed, run `python3 tools/nextwave/nextwave.py --lint`. Under rolling launches any two unlinked tickets may run together, so take every missing-link pair it reports with at least one ticket of the selection, and neither ticket in flight (an `in-progress` label or an open PR closing it: `nextwave.py` already holds those). Link each pair, the higher issue number blocked by the lower: `python3 tools/nextwave/nextwave.py --apply 365:364,368:367`. No split, no rewording.
5. **Return** only what changed, in a few lines, and nothing else:

   ```
   links: 365:364, 368:367
   filed: #440 Prep: <title> (blocks #365, #368)
   closed: #441 duplicate of #439 (links moved: #370)
   needs_alef: <hotspot file>, #365 #366 #368: the preparation would write SPEC.md
   ```

   Leave out a line with nothing in it; with no change at all, return `no changes`.
