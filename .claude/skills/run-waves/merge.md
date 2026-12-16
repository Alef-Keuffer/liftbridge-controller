# Merging a PR of the selection

The `/run-waves` orchestrator follows this file for each PR that a ticket thread of its selection opens, preparation PRs included. The decisions are in `docs/grilling/2026-12-16-run-waves.md`, Q1, Q4, Q5, Q8, Q11 and Q12. Run every command from the repo root.

## 0. Only the selection's PRs

Follow this file only for a PR that a thread of this run's selection reported in its output, or a preparation PR of one of its tickets. Never merge, comment on or watch any other PR, even a green one (Q12). A PR with auto-merge already on (a log-only PR of `finishsession.py`) merges itself: leave it.

## 1. Wait for the required checks

The required checks are the ones `main`'s ruleset names:

```sh
gh api repos/{owner}/{repo}/rules/branches/main --jq '.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[].context'
```

When the PR first comes to this run, call `watch_pull_request` on it once, with `until: "merged"`. The watch stays on across wakes: T3 wakes this thread when checks fail or pass, on a conflict, and when the PR merges or closes. Never wait with `sleep`, a poll loop, `gh pr checks --watch`, Monitor or ScheduleWakeup.

Read the PR with `pull_request_read` and `include: ["checks"]`, now and on each wake. A required check with no run yet on the head counts as pending. While a required check is pending, end the turn. Otherwise go on from step 2.

A PR closed without merging, or with a conflict, is `needs_alef`: go to step 5.

## 2. Green: merge

When every required check of the PR's head passed, merge it with `pull_request_merge`, `method: "merge"` and `expectedHeadSha` set to the `headSha` just read. No review is needed: `main` requires CI only (Q5). A merge refused because the head moved: read the PR again (step 1). The watch ends with the merge.

Then hand back to the loop, which reruns `nextwave.py` and launches what became ready (Q11).

## 3. Red: count from GitHub

A required check of the PR's head failed. The orchestrator keeps no count of its own (Q1): the count is the PR's comments, posted by the account this run uses (`gh api user --jq .login`), that start with the marker of step 4. Each one names the full head SHA it was posted at.

- **No such comment: first red.** Go to step 4.
- **A comment names the current head SHA:** the fix is requested and no commit has come since. Keep waiting (step 1).
- **The head is a commit after the last such comment: second red.** Go to step 5.

A fresh orchestrator reading the same PR counts the same.

## 4. First red: one fix request

Take the failing check's name and the link to its log (its details URL from `pull_request_read`). Send them to the ticket's own thread, the one that opened the PR, with `t3_thread_send` and `mode: "auto"`. When this run did not launch that thread, find it by its title `#N <title>` with `t3_thread_search`. Send only this, never the log's text or a diagnosis:

```text
Required check <name> failed on PR #<P>: <log link>. Fix it on the same branch and run finishsession.py again.
```

Then record the request on GitHub, so that a fresh orchestrator counts it:

```sh
gh pr comment <P> --body "run-waves: fix requested for <name> at <full headSha>"
```

Send before commenting: a run that stops between the two sends the request again, which is harmless; the other order would wait for a fix nobody was asked for. Then wait (step 1); the watch stays on.

## 5. Stop: `needs_alef`

Call `unwatch_pull_request` on the PR, so that nothing stays watched. Stop on this ticket and report `needs_alef` (Q4), naming the PR's URL and the thread's `link`, verbatim. Do not ask the thread again and do not merge. The loop goes on with what this stop does not affect (Q8).
