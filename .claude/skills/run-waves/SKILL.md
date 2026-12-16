---
name: run-waves
description: Run a whole selection of tickets in rolling waves from one orchestrator thread, launching each ready ticket as a T3 Code thread, merging its PR and stopping only for Alef. Stateless; rerun it to pick up. Usage /run-waves 318-324. Needs T3 Code.
disable-model-invocation: true
---

# /run-waves

The argument is a selection as `tools/nextwave/nextwave.py` takes it: issue numbers, comma lists and ranges (`318-324`), and optionally `--provider claude|codex`. Alef may also name a model or an effort for the launched threads. The decisions are in `docs/grilling/2026-12-16-run-waves.md` (Q1, Q4, Q6, Q7, Q8, Q9, Q10, Q11, Q12, Q13, Q16). It reuses `nextwave.py` and the launch step of `.claude/skills/launch-wave/SKILL.md`.

Claude Code reads this skill from `.claude/skills/run-waves/` and Codex (`$run-waves`) from `.agents/skills/run-waves/`, a symlink to it. Run every command from the repo root.

This thread is the orchestrator: a top-level T3 thread in a worktree on `origin/main`, with no bridge role (Q13). It lists, replans, launches, reads results, merges and stops. The ticket work happens in the launched threads, and their details stay there.

## Rules

- **Stateless (Q1).** Keep no state of your own. Every pass starts from GitHub: `nextwave.py`, the `in-progress` label, blocker links, open PRs and merged PRs. The same command in a fresh thread picks up where the last one stopped. When this thread's context grows too large, write the agent-log entry (step 8) and tell Alef to rerun the command in a fresh thread.
- **Scope (Q12).** Never touch a ticket outside the selection, its thread or its PR: no label, no comment, no merge, no message.
- **Results only (Q4).** Read a ticket thread's submitted output, never its transcript.

## 0. Check for T3 Code

The orchestrator uses the T3 Code tools `t3_thread_launch`, `t3_thread_wait`, `t3_thread_list` and `delegate_task` (search for them once if they are deferred). Without them, say that `/run-waves` needs T3 Code and that `python3 tools/nextwave/nextwave.py <selection>` lists the ready tickets, show that listing, and stop.

Note the UTC time this run started, as `20261216T2130Z`: the launch ids use it.

## 1. Resolve the selection

Start from the issues given. Add every open issue whose title starts with `Prep:` and that blocks a selected issue, directly or through another `Prep:` issue, so that the preparations launch at once (Q10 step 2). For each selected issue, until no new one is added:

```sh
gh api 'repos/{owner}/{repo}/issues/<N>/dependencies/blocked_by' \
  --jq '.[] | select(.state == "open") | "\(.number) \(.title)"'
```

A preparation blocked by another open preparation is a stop (step 7). The selection is the issue numbers, as a comma list; call it `<selection>` below.

## 2. Read the state

```sh
python3 tools/nextwave/nextwave.py <selection> [--provider <provider>] --template '{skill}implement #{n} as {role}, then {skill}pr. Follow .claude/skills/run-waves/ticket-thread.md.'
```

Sort each open issue of the selection into one of:

- **ready**: in the `Ready:` section, with its `prompt:` line;
- **in flight**: `in flight (label in-progress)` or `in flight (PR #M)` under `Skipped:`;
- **waiting**: any other reason under `Skipped:`, such as blocked or held by an overlap.

A ticket's thread is the newest thread titled `#N <title>` in `t3_thread_list`: after `blocked_on_prep` the ticket gets a fresh thread with the same title, and the older one is done with. A closed issue of the selection is done.

## 3. Replan the stale tickets of the batch

The batch is the ready tickets. A ticket marked `(stale since <sha>)` or `(stale: no prediction)` is stale. With a stale ticket in the batch, start one fresh delegate with `delegate_task` (`mode: "wait"`, no `isolation`), whose task is exactly:

```text
Follow .claude/skills/plan-waves/SKILL.md, section *Orchestrated run*, on <stale tickets of the batch, as #N comma list>
```

Read only its short return, the links and tickets it added; apply nothing yourself (Q6). A ticket it added that blocks a selected ticket joins the selection. Then go back to step 2 once; a ticket still marked stale by date is not replanned again.

## 4. Launch

For each ready ticket, check its thread first. When the newest `#N <title>` thread has submitted no output yet, a launch was cut off before its label: add the label below and count the ticket in flight instead of launching it again. Otherwise, one `t3_thread_launch` call, as `/launch-wave` step 4:

- `title`: `#N <title>`
- `message`: the ticket's `prompt:` text, verbatim
- `workspaceStrategy`: `{"type": "worktree", "baseRef": "origin/main", "startFromOrigin": true}`
- `clientRequestId`: `run-waves-<N>-<run start time>`, reused only when this run retries a call that failed or lost its reply
- `modelSelection`: as `/launch-wave` step 4: omitted when the provider is this thread's own and Alef named no model or effort, else from `orchestrator_capabilities`
- `outputSchema`, fixed here and in `ticket-thread.md`:

```json
{"type": "object",
 "required": ["ticket", "status", "pr", "prep_issues", "note"],
 "additionalProperties": false,
 "properties": {
   "ticket": {"type": "integer"},
   "status": {"enum": ["pr_opened", "blocked_on_prep", "needs_alef", "failed"]},
   "pr": {"type": ["integer", "null"]},
   "prep_issues": {"type": "array", "items": {"type": "integer"}},
   "note": {"type": "string", "maxLength": 300}}}
```

Right after each launch succeeds, mark the ticket in flight, so that no later pass, in this thread or a fresh one, launches it twice:

```sh
gh issue edit <N> --add-label in-progress
```

A failed launch is reported in the step 7 summary; the ticket stays ready for the next pass.

## 5. Read the results

Wait on the threads in flight in turn, each with `t3_thread_wait`, `untilOutput: true` and a short `timeoutMs` (5000), so that a result from any of them is seen within one round and no thread holds back the others. When a whole round brings nothing and a wait returns a `next`, follow it and end the turn; the wake-up resumes this step. Read only the submitted output:

- `pr_opened`: hand the PR to the merge rules in `.claude/skills/run-waves/merge.md`.
- `blocked_on_prep`: the issues in `prep_issues` join the selection. Each one lacking `ready-for-agent` gets it (`gh issue edit <M> --add-label ready-for-agent`), since `nextwave.py` lists only labelled tickets as ready. Go to step 2, which launches them.
- `needs_alef` or `failed`: a stop (step 7).

A thread whose ticket already has an open PR, found in step 2, has its PR handed to `merge.md` as for `pr_opened`.

## 6. Roll

After every merge, go back to step 2 and launch whatever just became ready (Q11). There is no wave barrier: a ticket stalled on a preparation holds back only the tickets the blocker links say.

## 7. Stops

Stop for Alef only on (Q8):

- a `needs_alef` result;
- a second red CI on one PR, as `merge.md` reports it;
- a preparation blocked by another open preparation;
- nothing ready, nothing in flight and tickets of the selection still open.

Each stop names the ticket and its thread's `link`, verbatim, with the result's `note` when there is one. A stop holds only its own ticket and those it blocks: the rest of the selection goes on.

When nothing is ready and nothing is in flight, and every open ticket of the selection waits only on blockers outside it, say which blockers it waits on and end the turn (Q16). Watch nothing in the background: Alef reruns `/run-waves <selection>` once they merge.

## 8. Finish

When every ticket of the selection is closed, or only stops and outside blockers remain, or this thread is being replaced, write one agent-log entry (`agent-log/README.md`), role: orchestration, no bridge role. It lists the tickets launched, the PRs merged, the preparation tickets filed, and the `needs_alef` items. Commit it on this thread's branch and run `python3 tools/finishsession/finishsession.py`, as AGENTS.md says.

Reply with one line per ticket of the selection: `#N <title>`, its state (merged, in flight, waiting on #M, stopped) and its thread's `link`.
