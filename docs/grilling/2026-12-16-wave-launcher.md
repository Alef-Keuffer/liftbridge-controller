# Grilling record: Planning and launching waves of ticket sessions

Held on 2026-12-16 by Alef Keuffer with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5). Cite its questions as "wave launcher, Q1". The parallel-readiness rule and the waves of #304–#324 are in the [parallel tickets record](2026-12-16-parallel-tickets.md), Q11 and Q16; blocker links and the frontier query are in [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md).

**The problem.** Alef launched two waves of five sessions by pasting one prompt into a T3 Code thread: a Claude wave for #301, #302, #303, #306 and #308, and a Codex wave for #344–#348. Each prompt asked for five top-level `t3_thread_launch` calls with `workspaceStrategy` `worktree`, `baseRef: "origin/main"` and `startFromOrigin: true`, a fixed `/implement … then /pr` prompt per issue, no ticket work in the parent, and a link per thread. Launching worked; choosing the tickets and typing their numbers was by hand. The first wave chose by GitHub blockers alone and hit 28 merge conflicts on shared files (parallel tickets record). Every open ticket is labelled `ready-for-agent` and assigned to Alef, so neither says whether a ticket is free; blocker links (`issue_dependencies_summary.blocked_by`) and each body's `Role: **…**.` line hold the rest.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | A standard-library script, `nextwave/nextwave.py`, with tests and run by `./check` like `finishsession/`, decides; a repo skill, `/launch-wave`, launches. The skill calls `t3_thread_launch` once per ticket with `workspaceStrategy` `worktree`, `baseRef: "origin/main"`, `startFromOrigin: true`. Listing and launching are separate steps: the script, or `/launch-wave` with no selection, only lists. | Only an agent can call `t3_thread_launch`, an MCP tool. Rejected: a skill alone (the agent rereads the issues each time, not deterministic) and a script alone (the paste stays). |
| Q2 | A ticket is ready when it is open, labelled `ready-for-agent`, has no open blocker, has no sub-issues (so tracking parents such as #361 are excluded), and is not in flight. In flight: an open PR lists it in `closingIssuesReferences`, or it has the label `in-progress`, which the launcher adds at launch. | Assignees cannot tell: Alef is assigned to every ticket. The label covers the time before a session opens its PR. |
| Q3 | Blocker links are the only gate the launcher trusts. Two ready tickets that would collide are a triage bug, fixed with a link. | |
| Q3b | A candidate whose `Writes:` (Q11) overlaps the files an open PR actually changed (`gh pr diff --name-only`) is held back, with the reason "would conflict with PR #N on <file>". | Real data, not a prediction. |
| Q3c | `nextwave.py --lint` reports every pair of open `ready-for-agent` tickets whose `Writes:` overlap with no blocker link between them. Report only; `./check` does not run it, since it needs the network and GitHub. | |
| Q4 | A selection takes issue numbers, comma lists and ranges, mixed (`301-303,308`), and `--label` and `--title` substring filters. With no selection the script lists every ready ticket. A wave of more than 8 tickets gets a warning, not a cap. | |
| Q9 | A selection scopes the listing, the wave plan (Q10) and the launch. A selected ticket that is not ready is reported with its reason (closed, blocked, in flight) and skipped; the rest go on. | |
| Q5 | The role comes from the body's `Role: **X**.` line; a ticket without one is "shared tooling (no bridge role)". The default prompt is `{skill}implement #{n} as {role}, then {skill}pr`, with `{skill}` `/` for Claude and `$` for Codex. It does not repeat AGENTS.md's push instruction. | AGENTS.md, *Agent log*, already makes committing and `finishsession.py`, which pushes and opens the PR, a standing request; the Claude wave launched without the sentence. |
| Q5b | `--template '<text>'` overrides the prompt, with the placeholders `{n}`, `{role}`, `{skill}` and `{title}`; an unknown placeholder is an error. No config file or saved presets. | |
| Q6 | `--provider claude\|codex`, Claude by default. Model and effort are inherited from the launching thread unless given. | |
| Q7 | `/launch-wave` prints the wave and launches after Alef confirms. When Alef names the tickets (`/launch-wave 301 302`) it still checks readiness but does not ask again. | |
| Q8 | Script and skill live in the repo, the skill at `.claude/skills/launch-wave/`, saying it needs T3 Code; any member can run the script to see what is ready. Tooling work: normal triage, outside the follow-up ticket bar. | Teammates may not use T3 Code. |
| Q10 | The script computes every wave of the selection from the blocker graph: wave 1 the ready tickets, wave 2 those blocked only by wave 1, and so on (`Wave 1: 364, 366 · Wave 2: 365, 367 · Wave 3: 368`). Only wave 1 can be launched. | |
| Q11 | `/plan-waves <selection>`, an agent session, reads each ticket, the code and the decision records, and predicts the files each ticket will write. It stores the prediction in the ticket body as a `Writes:` line (paths or globs) under the note `Predicted by /plan-waves at <sha> on <date>`, for review and correction. Everything after the prediction is deterministic: the script reads only what the tickets store. | Replaces a hand-written `Writes:` line kept by triage, which is as easy to forget as a blocker link. No separate plan file. |
| Q12 | When two tickets of one wave have overlapping predicted writes, the planner proposes, for each overlap and in this order: a preparation ticket that removes the shared edit; a split, rewording one ticket to write its own folder instead (parallel tickets, Q10); or a blocker link, splitting the wave deterministically, lower issue number first. Alef chooses. `--apply` adds only the blocker links Alef accepts, through the `blocked_by` API. `agent-log/` never counts as an overlap. | Sequencing is the last resort. Blocker links stay the only gate (Q3); the planner writes them. |
| Q13 | A file predicted in 3 or more tickets of the selection is a hotspot: the planner recommends a preparation ticket that removes the shared edit, as the parallel tickets record, Q2 and Q15, did by hand. It never creates the ticket. | `pages/offline.py` would have been one. |
| Q14 | `--lint` also compares each merged PR's changed files with its ticket's `Writes:` and reports the files outside the prediction, `agent-log/` excepted. Report only. | Shows how well the planner predicts. |
| Q16 | A prediction is stale when a file in its `Writes:` or under its predicted folders changed on `main` since its SHA (`git diff --name-only <sha> origin/main`), or when one of the ticket's blockers closed since. A ticket with no prediction counts as stale. | Unrelated merges leave it fresh. |
| Q17 | Before launching, `/launch-wave` replans only the stale tickets of the wave being launched, all in one planning run, recomputes the overlaps and asks about new ones. Nothing stale, no replan. Later waves are never replanned at launch. `/plan-waves` can still be run by hand for the whole plan. | At most one planning run per launch: no replan on every merge, and no LLM in CI. |
| Q18 | The listing marks stale tickets `(stale since <sha>)`. | |
| Q19 | No ADR and no glossary change. The tooling is cheap to reverse, and the glossary holds only bridge terms. | |

## Handoff for ticket planning

Four tickets, shared tooling with no bridge role, outside the implementation folders. Alef runs `/to-tickets` on this record in a new session.

| Ticket | Decisions | Blocked by |
| :- | :- | :- |
| `nextwave.py`: readiness, selection, waves, staleness, prompts | Q1, Q2, Q3, Q3b, Q4, Q5, Q5b, Q6, Q9, Q10, Q16, Q18 | — |
| `/launch-wave` skill | Q1, Q7, Q8, Q17 | `nextwave.py`, `/plan-waves` |
| `/plan-waves` skill and `--apply` | Q11, Q12, Q13 | `nextwave.py` |
| `nextwave.py --lint` | Q3c, Q14 | `nextwave.py` |

No implementation or ticket creation was part of this session.
