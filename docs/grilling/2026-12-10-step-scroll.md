# Grilling record: Step never moves the page

Held on 2026-12-10 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It decides how the showcase player (`site/player.html`) scrolls when stepping through a run, not what the bridge does: no change to a state machine, a property or a scenario. Cite its questions as "Step scroll, Q1".

**The problem.** Every click on Step makes the page jump. In Safari the jump cuts off the bridge drawing at the top of the window.

**Facts checked before deciding.**

- `render()` in `site/player.html` calls `current.scrollIntoView({ block: "nearest" })` on the current log row (introduced in #210). The log is its own scroll box (`.log`, `max-height: 220px`), but `scrollIntoView` also scrolls the window to bring that box on screen. The log sits at the bottom of the page, below the drawing, the controls, the three controller boxes and the id panel, so each step pulls the page down.
- The sentence above the drawing and the chip row below it change length between steps (the Alarm chip appears only when raised); when they wrap to a different number of lines, the controls move under the cursor.
- The id panel (`#idPanel`) appears and disappears with the ids of the current line; it sits below the controls, so it moves only the log.
- `site/source.js` also calls `scrollIntoView` on the source drawer's tab strip. The drawer is `position: fixed`, so that call probably never moves the page.
- The jump was not reproduced in Chrome; `scrollIntoView` scrolls every scrollable ancestor in every browser, so Chrome is likely affected whenever the log is below the fold.
- The site's automated tests are `node --test 'site/*.test.js'` and `python -m unittest discover site` in `ci.yml`; there is no browser harness.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Step never scrolls the window. The log follows the current row by setting the `.log` box's own `scrollTop`, replacing `scrollIntoView`. | Rejected: scrolling the page only when the log is already on screen |
| Q2 | The Step button stays put: the sentence and the chip row get a fixed `min-height`, and the Alarm chip always takes its space, blank when no alarm is raised. | Rejected: a `position: sticky` controls card (a floating bar on phones) |
| Q3 | The id panel keeps appearing and disappearing. | Below the controls; with Q1 its shift is harmless |
| Q4 | No browser harness. A Node test in `site/*.test.js` fails if any `site/*.js` or `site/*.html` file contains `scrollIntoView`. The layout of Q2 is checked by hand in Safari and Chrome, with a narrow and a short window. | Rejected: Playwright with WebKit and Chromium (a new dependency, an ADR and a CI job that downloads browsers, for a one-line fix on a showcase page) |
| Q9 | The drawer's tab strip in `site/source.js` uses `scrollLeft` instead of `scrollIntoView`, so the ban of Q4 has no exception. | |
| Q5 | The work goes on its own branch from `main`, with its own pull request. | #226 (the source panel) was merged before this record |
| Q6, Q8 | Dropped with the browser harness (Q4). | Q6 chose the harness, Q8 its CI job |

No ADR (easy to reverse), no glossary change (Step is a control of the site, not a domain term).

## Draft ticket (for the ticketing session to take or change)

| Role | Ticket | Blocked by |
| :- | :- | :- |
| none (site) | Step never moves the page: replace both `scrollIntoView` calls (`site/player.html` log row with the `.log` box's `scrollTop`, Q1; `site/source.js` tab strip with `scrollLeft`, Q9); reserve the height of the sentence and the chip row, Alarm chip always present (Q2); add a `site/*.test.js` test that fails on any `scrollIntoView` in `site/*.js` or `site/*.html` (Q4). Done when the test passes and, by hand in Safari and Chrome with a short (about 700px) and a narrow (phone-width) window, clicking Step to the end of a run leaves the window's scroll position and the Step button where they were while the current log row stays visible in the log. | — |
