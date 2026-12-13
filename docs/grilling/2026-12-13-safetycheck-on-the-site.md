# Grilling record: safetycheck on the site

Held on 2026-12-13 with `mattpocock-skills:grill-with-docs` in Claude Code (Opus 5.5), on whether the published site explains `safetycheck`. Cite its questions as "safetycheck on the site, Q1".

**The problem.** At `9852325`, the landing page's Tests stop gives `safetycheck` one clause: it "reads every whole log for the safety properties". The page does not say which properties, that it names the property and line of each violation, or that it needs no expected log, which is why a live run in the player carries its verdict alone (`site/serve.py`). The Tests stop's evidence row links `scenariocheck/` but not `safetycheck/`, and the summary table's "Scenarios passing safetycheck" header links nowhere. What safetycheck does is written only in TEST.md, section 3.2, and in `safetycheck/safetycheck.py`.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Explain it with one sentence in the Tests stop, as "scenariocheck on the site" did for scenariocheck. No new section or stop. | Shows on GitHub Pages: everything changed is under `site/`, which `pages.yml` deploys on each push to `main` |
| Q2 | The sentence says three things only: it checks P1 to P3, P9, P12, P13 and P14 over each whole log, pure safety invariants only; it names the property and the line of every violation; it needs no expected log, so it also judges the ad-hoc live runs, where it is the only verdict. The ids are plain text, not links. Exit codes, the command line and the split with TLC stay in TEST.md, section 3.2, their one home. | The landing page links no property ids today |
| Q3 | The tracecheck clause stays as it is. | Out of scope; a separate ticket if wanted |
| Q4 | Add an evidence link to `safetycheck/` in the Tests stop, and link the summary table's "Scenarios passing safetycheck" header to the Tests stop. | |
| Q5 | No glossary entry (safetycheck is a tool name, defined in TEST.md), no ADR (nothing here is hard to reverse) and no recapture (no captured value changes). | |

## For the tickets

- **Test driver (Ada):** in `site/index.html`, add the Q2 sentence to the Tests stop, the `safetycheck/` evidence link beside the `scenariocheck/` one, and a link from the summary table's "Scenarios passing safetycheck" header to the Tests stop (Q1, Q2, Q4). No recapture.
