---
name: launch-wave
description: Launch wave 1 of the selected tickets as T3 Code threads, one worktree each, after replanning its stale tickets. Usage /launch-wave 301-303,308 [--provider codex]. Needs T3 Code.
disable-model-invocation: true
---

# /launch-wave

The arguments are the ones `tools/nextwave/nextwave.py` takes: a selection of issue numbers, comma lists and ranges (`301-303,308`), `--label`/`--title` filters, `--provider claude|codex` and `--template`. The user may also name a model or an effort for the launched threads. The decisions are in `docs/grilling/2026-12-16-wave-launcher.md`, Q1, Q6, Q7, Q8 and Q17.

Claude Code reads this skill from `.claude/skills/launch-wave/` and Codex (`$launch-wave`) from `.agents/skills/launch-wave/`, a symlink to it. Run every command from the repo root.

This thread is the launcher: it lists, replans, launches and links. The ticket work happens in the launched threads.

## 0. Check for T3 Code

Launching uses the T3 Code tool `t3_thread_launch` (search for it once if it is deferred). Without it, say that `/launch-wave` needs T3 Code and that `python3 tools/nextwave/nextwave.py <selection>` lists the same wave, show that listing, and stop.

## 1. List

```sh
python3 tools/nextwave/nextwave.py <arguments>
```

Pass every argument through except a model or effort. Show the output. With no selection (no issue numbers and no `--label` or `--title`), stop here: listing and launching are separate steps (Q1).

The wave to launch is the `Ready:` section: each ticket line `#N <title>`, then its `prompt:` line. An empty `Ready:` section: say so and stop.

## 2. Replan the stale tickets of the wave

A ready ticket marked `(stale since <sha>)` or `(stale: no prediction)` is stale. No stale ticket: go to step 3.

Otherwise, read `.claude/skills/plan-waves/SKILL.md` and follow it once:

- its steps 1 to 3 with the stale tickets as the selection, all in one run;
- its steps 4 and 5 with the whole wave as the selection, the fresh tickets included. Ask the user only about the new overlaps and hotspots: those with a replanned ticket in them. Apply the answers as its step 5 says.

Later waves stay as they are. Then rerun the command of step 1 and take its `Ready:` section as the wave. Done when every stale ticket of the wave has a prediction from this run and every new overlap has the user's answer. A ticket whose blocker closed today stays marked stale (the check is by date); it is not replanned again.

## 3. Confirm

Print the wave: one line per ticket with its number, title and prompt, and the provider.

- The user named the tickets by number, list or range, with no `--label` or `--title`: go on without asking (Q7).
- Otherwise: ask the user to confirm the wave, and launch only on a yes.

## 4. Launch

For each ticket of the wave, one `t3_thread_launch` call:

- `title`: `#N <title>`
- `message`: the ticket's `prompt:` text, verbatim
- `workspaceStrategy`: `{"type": "worktree", "baseRef": "origin/main", "startFromOrigin": true}`
- `clientRequestId`: `launch-wave-<N>-<UTC time this run started, as 20261216T2130Z>`, reused only when this run retries a call that failed or lost its reply
- `modelSelection`: omitted when the provider is this thread's own and the user gave no model or effort, so the thread inherits this one's. Otherwise call `orchestrator_capabilities` once, and pass the provider's `instanceId`, a model and an effort as `"options": [{"id": "effort", "value": "high"}]`, each one the user's when given, else this thread's (Q6). For another provider with no model given, take its default model.

Right after each launch succeeds, mark the ticket in flight, so `nextwave.py` stops listing it as ready (Q2):

```sh
gh issue edit <N> --add-label in-progress
```

Done when every ticket of the wave has a thread and the label, or a failed launch to report.

## 5. Report

Reply with one line per ticket: `#N <title>` and its thread's `link`, verbatim. Name any launch that failed and its error. Add that a thread abandoned before it opens its PR frees its ticket with `gh issue edit <N> --remove-label in-progress`.
