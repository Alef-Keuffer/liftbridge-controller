# Step no longer moves the page

- **Who:** Alef Keuffer; no bridge role (site work, #228 names none)
- **Tools:** T3 Code (Claude Code harness), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** implement #228 "Step never moves the page"
- **Context given:** issue #228, `docs/grilling/2026-12-10-step-scroll.md` (Step scroll, Q1, Q2, Q4, Q9)
- **Prompt (summary):** `/implement #228`.
- **Outcome:** accepted pending review. Test first: `site/scroll.test.js` fails on any `scrollIntoView` in `site/*.js` or `site/*.html` (Q4); it failed on `player.html` and `source.js`, then passed. The log row now scrolls the `.log` box's `scrollTop` (Q1), and the source drawer's tab strip its `scrollLeft` (Q9). The sentence and the chip row reserve fixed heights (2 and 3 lines; 3 and 5 below a 500px `#scene` container width), and the Alarm chip is always present, hidden when no alarm is raised (Q2). `node --test 'site/*.test.js'` (28) and `python -m unittest discover site` (47) pass. The two-axis code review found no spec gap; its nits on the Alarm chip class and the unexplained 24px chip row were fixed. The hand check in Safari and Chrome (short and phone-width windows) is left to the user; the reserved heights were estimated from the chip texts, not measured.
