# Grilling record: The opener's caption keeps its height

Held on 2026-12-11 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It decides how the S1 opener on the landing page (`site/index.html`) lays out its caption, not what the bridge does: no change to a state machine, a property or a scenario. Cite its questions as "Opener caption, Q1".

**The problem.** On https://alef-keuffer.github.io/liftbridge-controller the S1 opener plays by itself (Site for grading, Q24). That is fine, but while it plays, text changes reflow the page and shift everything below it up and down.

**Facts checked before deciding.**

- The drawing keeps its size: `Bridge.show()` changes only data attributes, a transform and the SVG's `#spanWord`, none of which reflows the page.
- The caption line `#openerLine` (class `.now`) shows the current log line on every step. In the captured S1 run it goes from `at rest` (7 characters) to 37 characters (`29.2 s  Out(River, StartTimer(20000))`).
- `.now` is set in 0.8rem mono with `flex: 1 1 14rem` and `overflow-wrap: anywhere`. 14rem is about 224px and a 37-character line about 285px, so long lines wrap to two lines and short ones fit on one. The caption's height changes, and with it the position of everything below the opener.
- `#openerSays` changes only at start-up or when the reduced-motion setting flips, never during the loop.
- `site/player.html` already reserves its heights (Step scroll, Q2); the problem is only on the landing page.
- The site has no browser harness (Step scroll, Q4).
- The explanation was derived from the CSS and the captured line lengths, not reproduced in a browser; the hand check of Q4 confirms it.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | `.now` takes its own full-width row in the caption (`flex-basis: 100%`) and stays on one line (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`). The caption is the same height for every step. | Rejected: a two-line `min-height` (can still wrap to three lines on a narrow phone); a fixed `min-width: 37ch` |
| Q2 | The sentence sits above and the log line below at every window width; on wide windows they no longer share a row. | Easy to revert if the stacked look is wrong |
| Q3 | The start-up change of `#openerSays` stays. | It happens once, before anyone reads the page |
| Q4 | No automated test. Checked by hand in Safari and Chrome, at phone width and on desktop. | A test grepping a CSS rule adds little |
| Q5 | The work goes on `fix/stop-page-reflow-on-autoplay`, with its own pull request to `main`. | |

No ADR (easy to reverse), no glossary change (the opener is part of the site, not a domain term).

## Draft ticket (for the ticketing session to take or change)

| Role | Ticket | Blocked by |
| :- | :- | :- |
| none (site) | The opener's caption keeps its height: in `site/index.html`, give `.opener .now` its own full-width row (`flex-basis: 100%`) on one line (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`) (Q1, Q2). Done when the site's tests pass and, by hand in Safari and Chrome at phone width and on desktop, the content below the opener keeps its position through a full S1 loop, with only the longest lines ending in "…" on a narrow phone. | — |
