# Ticket thread launched by /run-waves

`/run-waves` launched this thread with the prompt `{skill}implement #{n} as {role}, then {skill}pr. Follow .claude/skills/run-waves/ticket-thread.md.` Do the ticket as `implement` and `pr` say. This file adds only what a launched thread does when the ticket needs a file outside its own folder, and how it ends. A session Alef starts by hand does not follow it: it stops and asks him, as AGENTS.md says. The decisions are in `docs/grilling/2026-12-16-run-waves.md`, Q2, Q3, Q4, Q10 step 1, Q15 part 1 and Q17; the `Writes:` format is in `tools/nextwave/README.md`. Run every command from the repo root.

## The output

Every thread ends by submitting one output with `t3_submit_output`, whatever happened, `pr_opened` included (Q4). The orchestrator reads only this output, never the transcript, so the note says what it needs to act and nothing more. `/run-waves` passes this shape as the launch's `outputSchema`; change it there and here together, never in one place alone:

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

- `pr_opened`: `/pr` opened the ticket's pull request; `pr` is its number, `prep_issues` is empty.
- `blocked_on_prep`: the ticket waits on preparation tickets; `pr` is `null` and `prep_issues` lists every preparation it is now blocked by, new or reused.
- `needs_alef`: a decision only Alef can make; the note names it.
- `failed`: anything else that stopped the work; the note gives the error.

## When the ticket needs a file outside its folder

AGENTS.md says such a ticket "says so and stops". In a launched thread, saying so means choosing the preparation ticket, without asking (Q2, Q3).

1. **Choose.** Decide which change outside the folder the ticket needs, and the files it writes. When it would touch `SPEC.md`, `TEST.md`, `scenarios/`, `model/` or `safetycheck/` (spec freeze and follow-up ticket bar, ADR-0012), file nothing: stop as step 4 says, and submit `needs_alef` with the file and the need in the note.
2. **Reuse before filing** (Q15 part 1). List the open preparations and read each one's body and `Writes:` line:

   ```sh
   gh issue list --state open --search 'Prep: in:title' --json number,title,body --limit 100
   ```

   Keep only the titles that start with `Prep:`. When one covers the need, see whether it is launched: it is when it has the `in-progress` label or an open pull request closes it.

   ```sh
   gh issue view <P> --json labels,closedByPullRequestsReferences
   gh pr view <M> --json state   # for each pull request listed
   ```

   - Covered and not launched: comment the need on it with `gh issue comment <P>`, widen its body with `gh issue edit <P> --body-file <file>` so that it covers this need too, and link the ticket to it (step 3). Widening adds the new paths to its `Writes:` line and refreshes the SHA and date of the note above it.
   - Covered and launched: comment the need on it, then file a new preparation for what it leaves out (step 3), blocked by it: `python3 tools/nextwave/nextwave.py --apply <new>:<P>`. The ticket is linked to the new one.
   - Not covered: file a new preparation (step 3).
3. **File and link.** A new preparation is filed with `gh issue create --label ready-for-agent --assignee @me`, and:
   - a title that starts with `Prep:`;
   - a body that says what to change and why, names the ticket it blocks, and gives its role as `Role: **<role>**.` when it writes in an implementation folder, or the line `Shared tooling, no bridge role.` when it has none;
   - at the end, the prediction note in the format `tools/nextwave/README.md` fixes, so that `nextwave.py` can launch it, hold it and mark it stale, the SHA being `git rev-parse --short origin/main` after a `git fetch`. `nextwave.py` reads the note only with these exact words, `/plan-waves` included, even though this thread wrote it:

     ```
     Predicted by /plan-waves at <sha> on <YYYY-MM-DD>
     Writes: `path/one.py`, `path/two/`
     ```

   Then link the blocked ticket to every preparation it waits on, new or reused:

   ```sh
   python3 tools/nextwave/nextwave.py --apply <N>:<P>
   ```

4. **Stop** (Q10 step 1). The ticket gets a fresh thread once its preparations merge; this one is never resumed (Q2).
   - On `blocked_on_prep`, free the ticket: `gh issue edit <N> --remove-label in-progress`. On `needs_alef`, keep the label, so that nothing relaunches the ticket before Alef answers.
   - Drop the ticket's work: the fresh thread redoes it on top of the preparations. This overrides AGENTS.md's "commit every file it wrote" for this case only (Q10 step 1), so that the branch changes `agent-log/` alone and its pull request merges itself. Put back every file outside `agent-log/` that differs from `origin/main`, committed or not (`git diff --name-only origin/main`): `git checkout origin/main -- <path>` for a file `origin/main` has, `git rm` for one it does not.
   - Commit the agent-log entry, which names the preparations and why.
   - Run `python3 tools/finishsession/finishsession.py`, as AGENTS.md says, until it exits 0.
   - Submit the output: `blocked_on_prep` with `prep_issues`, or `needs_alef`.
