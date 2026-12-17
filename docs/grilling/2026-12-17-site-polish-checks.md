# Grilling record: catching the site's polish defects without browsing by hand

Held on 2026-12-17 by Alef Keuffer with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5). Cite its questions as "site polish, Q1". It builds on the [grader experience record](2026-12-16-grader-experience.md), whose Q47 and Q47b already ask for checks on layout, clipping, overlap and keyboard access.

**The problem.** Alef found two defects within a short visit to the deployed site. On Overview, "Read the review findings" shows a line of `RETROSPECTIVE.md` as raw Markdown, with the link syntax unrendered. When a link lands on a row of a long table, the header is out of view. How many more defects are there, and how can we catch them without anyone browsing every page by hand?

**Findings before the questions.** The site already renders Markdown. `marked` and `mermaid` are vendored in `showcase/build/vendor/` (ADR-0015, the source panel amendment), and the inspector has a rendered view for `.md` files. The raw text comes from the Overview *evidence control* (`showcase/build/excerpt.py`). It shows the one cited line as escaped text, and its GitHub link uses `?plain=1`. The Retrospectives page already renders `RETROSPECTIVE.md` (`showcase/process/retrospectives/render.py`, `inline`). Sticky table headers exist only in the simulation, traceability and compare styles.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Do the polish work after the presentation of 2026-12-17, through normal triage. Nothing is rushed into the shared modules on presentation day. | Site work is outside the spec freeze (ADR-0012). |
| Q2 | Superseded by Q2a. Its premise, that the site has no Markdown renderer, was wrong. | |
| Q2a | Each evidence control renders the inline Markdown of its cited line (links, emphasis, code) with the existing `inline` renderer. It gains a "Read in context" link to the site page that renders the passage: the Retrospectives page at the passage for `RETROSPECTIVE.md`, and otherwise the inspector's rendered view at that line. The GitHub line permalink stays as the second link, with `?plain=1`, because GitHub's rendered Markdown has no line anchors. | No new renderer and no ADR. |
| Q3 | Every report table gets a sticky header, and every anchor target gets a `scroll-margin-top` that clears the fixed navigation and the header. Both are one shared rule in `report.css`, so they come from a preparation ticket. | Parallel tickets rule (AGENTS.md). |
| Q4 | Catch defects in two layers. (1) A deterministic page lint in the existing CDP harness (`showcase/build/harness.js`), run in CI as a browser test. It visits every page at the Q47b viewports in light and dark and fails on horizontal overflow, clipped or overlapping text, Markdown syntax in rendered text, broken links and anchors, console errors, placeholders left after loading, long tables without a sticky header, insufficient contrast and missing focus outlines. (2) An agent visual review of screenshots against a polish checklist, for what no rule can express. Every finding from (2) that a rule could express becomes a rule in (1). | Rejected: pixel-diff screenshot regression, brittle and noisy across themes, fonts and animation. |
| Q5 | The visual review is a repository skill. It builds the offline report, screenshots every page at the Q47b viewports in light and dark, and gives the screenshots to fresh reviewers, one per group of sections, with a fixed checklist: readability, raw syntax, hierarchy, alignment, truncation, sticky context, empty states and dark mode legibility. It runs before a PR that changes `showcase/` or `site/` merges, and before a release. It stays out of CI, like the Q41 reviews of the grader experience record. | No existing skill covers this: `perfect-docs` is about documentation structure, `artifact-design` about artifacts. |
| Q6 | Each confirmed review finding becomes a GitHub issue labelled `needs-triage`. A finding a rule could express carries a "rule:" note. The review's raw report is not committed. | |
| Q7 | Each lint rule lands in the same PR as the fixes for every violation it finds, test first: the rule fails, the fixes make it pass. No allowlist or baseline. | |
| Q8 | The lint serves the output of `showcase/build/offline.py`, the artifact Pages deploys, on a local port. It never reads the source tree or the live site. | |
| Q9 | A small ↗ marker replaces the " (requires internet)" text on external links, online and offline. About says in one line that ↗ links need internet. The navigation and logo links become relative. | Defect 3. Rejected: the text label on GitHub links only, and a label shown only when the browser is offline. |
| Q10 | Traceability collapses each property group to a summary row with its counts, expands it on click, and expands the group a deep link targets. | Defects 6, 7 and 8. |
| Q11 | Superseded by Q11a. Ten tickets, each lint rule with its fixes (Q7): (1) the lint harness and the console rule, fixing 11 and 12; (2) the evidence excerpts of Q2a, with the raw Markdown and content-type rules, fixing 1 and 2; (3) the preparation ticket for sticky headers and anchors in `report.css` (Q3), with the rules that an anchor target lands in view under no sticky box and that linked ids exist, fixing 5, 6, 7, 9 and 15; (4) the overflow and placeholder rules, fixing 10 and 13; (5) the external link marker of Q9, fixing 3; (6) the contrast rule, fixing 16; (7) the fixes only a visual review finds: 4, 14 and 19; (8) the Traceability collapse of Q10; (9) the content of 17 and 18, `ready-for-human`, since the Team and Practices sections are the students' account; (10) the `site-review` skill of Q5. Ticket 1 blocks 2 to 6; ticket 3 blocks 8. | |
| Q11a | Supersedes Q11's grouping, to run as many tickets in parallel as possible. One preparation ticket makes every shared-module change first: sticky headers and anchor offsets (Q3), a wide-table scroll container, the ↗ marker and relative links (Q9), a favicon, the inspector's rendered view at a line, state names in the diagrams, and ids on Specification cards (defects 3, 4, 9, 12, 15). It is tested first with its own browser test on the existing harness. Wave 0 starts at once: the preparation ticket, the lint harness with the console rule (defect 11), Demonstration (14), Process content (17), the Simulation step-0 hint (18), and the `site-review` skill. Wave 1, blocked by the preparation ticket and the lint harness: Overview excerpts (1, 2, 19), Traceability with the collapse (5, 6, 7, 8), overflow, placeholder and generated-content rules (10, 13), and contrast (16). Each lint rule lives in its own file. Team and Practices (17) are drafted by an agent from the repository's evidence and approved by Alef before merge. | Departs from Q7 for defects 3, 9, 12 and 15: their fixes land before their rules, which are shown to fail on a fixture page. Tickets: #463 and its sub-issues #464–#473. |
| Q12 | CI on pull requests runs the lint at 390×844, 1366×768 and 1920×1080 in both themes. A nightly run on `main`, also started by hand, runs the full Q47b set. It is skipped when `main` has not changed since the last run, and its failure opens or updates one `needs-triage` issue. The `site-review` skill uses the full set too. All of this belongs to ticket 1. | GitHub's own failure email reaches only whoever last edited the schedule. |

## The audit of 2026-12-17

A read-only agent visited the 19 pages and sub-pages of the deployed site at 1366×768 and 390×844, in light and dark mode, with DOM probes and screenshots. It found 19 distinct defects (24 instances) on 12 pages: 4 that block reading, 9 that look broken, 6 nits. Every internal and GitHub link returned 200. Focus visibility and keyboard navigation were not checked.

| # | Page | Defect | Caught by |
| :- | :- | :- | :- |
| 1 | Overview | All four evidence controls show their line as raw Markdown. | rule: Markdown syntax in text |
| 2 | Overview, Assessment | The captured `SPEC.md` and `TEST.md` open as raw `text/markdown`, and the capture summary as raw JSON. | rule: link content type |
| 3 | Every page | `offline.css` appends " (requires internet)" to the navigation, the logo and GitHub links; the navigation wraps onto two or three lines. | rule: generated content |
| 4 | Specification | In the road, river and span diagrams, a state with internal transitions shows "T1 SpanOccupied / clear = false" in place of its name. | visual review |
| 5 | Traceability | The sticky search bar overlaps the sticky header and clips it. | rule: sticky overlap |
| 6 | Traceability, `#at-P4.3` | A deep link lands on a row under the search bar, with its heading out of view. | rule: anchor under a sticky box |
| 7 | Traceability, `#id-P4` | A deep link does not scroll, since the rows render after the jump. Seen headless only. | rule: anchor in view |
| 8 | Traceability | The page is 53,576 px tall at 1366 px wide and 125,497 px at 390 px. | human |
| 9 | Process, Metrics | The 17-row table's header is not sticky. | rule: sticky header |
| 10 | S3 race, 390 px | The 532 px alternatives table scrolls the whole page sideways. | rule: overflow |
| 11 | 12 pages | `ReferenceError: Cannot access 'mermaidReady' before initialization` at `site/source.js:157`. | rule: console |
| 12 | Every page | `/favicon.ico` returns 404. | rule: console |
| 13 | Verification, model | "Loading capture…" with empty panels for about 4.3 s. | rule: placeholder after load |
| 14 | Demonstration | The embedded page repeats the site header, and the bridge is cut off at 768 px. | visual review |
| 15 | Specification | Property, constraint and decision cards have no ids. | rule: linked ids exist |
| 16 | Specification, dark | Mermaid edge labels at 4.43:1 contrast. | rule: contrast |
| 17 | Process | Team and Practices are one-line stubs. | human |
| 18 | Simulation | "Inspect source" is disabled at step 0 without saying why. | human |
| 19 | Overview | A large empty band before Assessment. | visual review |

## Next step

Alef confirmed the design on 2026-12-17 and asked for the record's pull request. The tickets of Q11a are #463 and its sub-issues, from `/to-tickets` on this record. Each is implemented in a fresh session, `/implement <ticket> as test driver`, starting with the six of wave 0.
