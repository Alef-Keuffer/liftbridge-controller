# Grilling record: the Showcase and the session tools leave the repository root

Held on 2026-12-16 by Alef Keuffer with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5). Cite its questions as "top-level folders, Q1". It revises the paths of the [parallel tickets record](2026-12-16-parallel-tickets.md), Q2, Q3, Q7, Q9, Q10 and Q15; the Showcase itself is [ADR-0015](../adr/0015-showcase-replays-captured-runs.md).

**The problem.** Parallel tickets, Q2, made each section of the report a top-level folder, so that a new page adds a folder instead of editing a shared list. At `9f500f3` the root holds 23 folders: seven of them are Showcase sections (`overview`, `simulation`, `compare`, `specification`, `traceability`, `verification`, `process`), with `demonstration` and `about` planned (#319, #320); `pages/` builds and tests them; `commentdiff/`, `finishsession/` and `nextwave/` serve the agent sessions. A reader of the root sees them beside `rust/`, `scenarios/` and `tracecheck/` and cannot tell that seven are one website. The airlock's root has five folders. Q2 needed one folder per section found by discovery, not the repository root. #366 has merged the discovery; #365, #367 and #368 are open and would write the section paths into every later ticket. No worktree with unmerged work touches these folders: the six branches ahead of `main` last changed on 2026-12-02 to 2026-12-07, and the only open PR is #134.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Every Showcase section folder moves under one parent folder. Within it, each section is still one folder found by discovery, with its own tests (parallel tickets, Q2, Q3, Q10). | |
| Q2 | `commentdiff/`, `finishsession/` and `nextwave/` move to `tools/`. `tracecheck/`, `safetycheck/` and `scenariocheck/` stay at the root. | The three checkers are the test chain and mirror the airlock's `tracecheck/`. A worktree runs its own branch's `.claude/settings.json` and `finishsession/`, so the move breaks no Stop hook until that branch merges `main`, which brings both paths at once. |
| Q3 | The parent folder is `showcase/`. | ADR-0015, the grilling records and the "Showcase N/34" tickets already use the name. |
| Q4 | `showcase/` holds `overview`, `simulation`, `compare`, `specification`, `traceability`, `verification` and `process`, and later `demonstration` and `about`. | |
| Q5 | Published URLs do not change: the build copies `showcase/<section>` to `<section>` in its output, so `/overview/`, `/simulation/` and `/verification/model.html` keep their addresses, and `bookmarks.json` and the README links stay valid. | |
| Q6 | The move is a new preparation ticket, a pure move: the same tests pass unchanged, with the same count. No ADR: the layout is still cheap to reverse (parallel tickets, Q18), and this record explains it. | |
| Q7 | `pages/` moves into `showcase/`, as one folder. `./check` and `ci.yml` run `node --test 'showcase/*/browser.test.js'`, which includes the compatibility check. | |
| Q8 | The Showcase move comes first and blocks #365, #367 and #368, whose bodies are reworded to the new paths. The tools move is blocked by the Showcase move and blocks #371–#374, whose `nextwave/` paths become `tools/nextwave/`. | Both moves and #365 edit `./check`, `ci.yml` and AGENTS.md. |
| Q9 | The Showcase move is test driver work; the tools move has no bridge role. | As P1 of the parallel tickets record, and the wave launcher record. |
| Q10 | `site/` keeps its name and place. Revisit after the release (#324). | `site/` holds Classic and also `site/runs/` (the captures every section reads), `site/source-core.js`, `capture.py` and `serve.py` (live mode). The build reads `site/` at the `classic-baseline` tag as well. |
| Q11 | `pages/` becomes `showcase/build/`. | Inside `showcase/`, "pages" would read as the section folders. `pages.yml` keeps its name: it is the GitHub Pages workflow. |

No glossary change: these are tooling terms, not domain terms (ADR-0015).

## Handoff for ticket planning

| Ticket | Decisions | Role | Blocked by | Blocks |
| :- | :- | :- | :- | :- |
| Move the Showcase under `showcase/`, with `pages/` as `showcase/build/` | Q1, Q3–Q7, Q11 | test driver | — | #365, #367, #368, the tools move |
| Move the session tools under `tools/` | Q2 | none | the Showcase move | #371–#374 |

Each ticket updates every reference to the moved paths: `./check`, `ci.yml`, `pages.yml`, `.github/check_comments.py`, `.claude/settings.json`, AGENTS.md, `docs/agents/`, the READMEs, and the open tickets it blocks. Grilling records, ADRs and agent-log entries keep their old paths as history. No implementation or ticket creation was part of this session.
