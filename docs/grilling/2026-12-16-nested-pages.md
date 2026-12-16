# Grilling record: shared Showcase tools reach a page at any depth

Held on 2026-12-16 by Alef Keuffer with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5). Cite its questions as "nested pages, Q1". It amends the [parallel tickets record](2026-12-16-parallel-tickets.md), Q2 and Q9; the Showcase itself is [ADR-0015](../adr/0015-showcase-replays-captured-runs.md).

**The problem.** Parallel tickets, Q7, placed pages one level below a section: `simulation/s3-race/`, `simulation/s5-wait/`, `process/metrics/`, `process/people/`, `process/retrospectives/`, `process/corrections/`, `process/give-up/` and `process/verified/`. The shared tools built by P1 (#364) and P3 (#366) walk sections, one level deep. The own-folder rule (parallel tickets, Q10 and Q19) forbids a page ticket to fix a shared tool, so each nested page that needs one produces a preparation ticket: #405 (test discovery reached only `showcase/*/`) and #409 (`showcase/build/offline.py` runs only `<section>/build.py`). A third is already merged and silent: `site/comments.test.js` lists page folders and their `.js` files one level deep, so `showcase/simulation/s3-race/*.js` and `showcase/simulation/s5-wait/*.js` are not comment-checked. `showcase/build/README.md`, *Checks*, still shows the shallow globs that #405 replaced.

**The same flaw in a list by name.** `.github/workflows/pages.yml` deploys on a push to `main` that changes `site/**`, `showcase/build/**` or the workflow, not `showcase/<section>/**`: fe21861 (#389) moved the sections under `showcase/` and kept only the build folder in the filter. The last Pages run is for #399 (2026-12-16 21:29 UTC); #401, #402, #403, #404, #407, #408 and #410 changed no path in the filter, so the S3 race and S5 wait pages are not published. The Pages runs of #394 and #397 failed, cause not yet read.

Checked and not affected: `site/capture.py` (recursive globs over `ada/`, `java/` and `rust/`), `site/capture_model.py` and `site/tlctrace.py` (`model/demos/`), `.github/check_comments.py` (ruff over the repository), `showcase/build/build.py` (`rglob`), and `ci.yml`, which has no path filter.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Every shared tool that walks the Showcase (tests, builds, comment checks, copying) treats a page at any depth as it treats a section. A tool that misses a nested page has a bug, not a missing feature. | Amends parallel tickets, Q2 and Q9, which named sections only. |
| Q2 | One preparation ticket audits every shared Showcase walker now and fixes the shallow ones together, so #309–#313 and #318 do not each find their own. Known so far: `site/comments.test.js`, the `showcase/build/README.md` globs, and a check of `sections()` and `copy_pages` in `showcase/build/offline.py`. #409 stays its own ticket. | #409 is ready and blocks #309. |
| Q3 | Each fixed walker gets a guard, as #405's orphan guard: a fixture test with a page folder two levels deep that the walker must reach, inside the sweep ticket. | |
| Q4 | No new planning rule in `docs/agents/triage-labels.md`. | Q1 to Q3 fix the tools themselves; a triage step would cost every ticket for what the guards already catch. |
| Q5 | Q1 covers every shared list of Showcase folders as well as every walker: CI and deploy path filters included. `pages.yml` triggers on `showcase/**`, not on each section by name. | A list by name misses the next page as a shallow walk does. |
| Q6 | The `pages.yml` trigger is its own ticket, ready now, apart from the sweep, so that it merges before the presentation on 2026-12-17. It also reads why the Pages runs of #394 and #397 failed, and confirms that a deploy of current `main` succeeds. | |

No glossary change: these are tooling terms, not domain terms (ADR-0015).

## Handoff for ticket planning

| Ticket | Decisions | Role | Blocked by | Blocks |
| :- | :- | :- | :- | :- |
| Deploy Pages on every Showcase change | Q5, Q6 | test driver | — | — |
| Prep: every shared Showcase walker reaches a page at any depth | Q1–Q3 | test driver | — | #309–#313, #318 |

The sweep lists each walker it audited and what it found, and states the comment-check count before and after (the s3-race and s5-wait files added). It leaves the nested `build.py` to #409. No implementation or ticket creation was part of this session.
