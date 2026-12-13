# Grilling record: scenariocheck on the site

Held on 2026-12-13 with `mattpocock-skills:grill-with-docs` in Claude Code (Opus 5.5), on whether the published site explains `scenariocheck`. Cite its questions as "scenariocheck on the site, Q1".

**The problem.** At capture `66a6c80`, the landing page's Tests stop gives `tracecheck` and `safetycheck` one sentence each, but `scenariocheck` appears only as a bare word at the end of each row's "One command, and what it checks" list in the summary table. The page says nothing of what it checks or why it exists. The Working solution fact, "Scenarios passing tracecheck and safetycheck", is scenariocheck's verdict (`passed` in `site/runs/summary.json`) under another name. What scenariocheck does is written only in TEST.md, section 3.2, and in `scenariocheck/scenariocheck.py`.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Explain it in the Tests stop, with evidence links to TEST.md, section 3.2, and `scenariocheck/`; the word `scenariocheck` in each summary row's list of checks links to the Tests stop. No new section. | Shows on GitHub Pages: everything changed is under `site/`, which `pages.yml` deploys on each push to `main` |
| Q2 | The sentence says three things only: it is the one shared Python step, the last test of each language's one command; it pairs each expected log with its actual logs (10 runs for a scenario with alternatives) and runs tracecheck and safetycheck on each; it fails on a missing or stray log, so a scenario that did not run cannot pass. Exit codes, the command line and the per-alternative counts stay in TEST.md, their one home. | |
| Q3 | The Working solution fact becomes "Scenarios passing scenariocheck: …", naming the step that gives the verdict. The summary table keeps its separate tracecheck and safetycheck columns. | No recapture: `passed` is already captured |
| Q4 | No glossary entry (tracecheck, safetycheck and scenariocheck are tool names, defined in TEST.md) and no ADR (nothing here is hard to reverse). | |

## For the tickets

- **Test driver (Ada):** in `site/index.html`, add the Q2 sentence and the evidence links to the Tests stop, and link the word `scenariocheck` in each summary row to that stop (Q1, Q2); in `site/landing-core.js`, rename the Working solution fact and update `site/landing-core.test.js` (Q3). No recapture.
