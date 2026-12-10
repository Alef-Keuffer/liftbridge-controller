# Step scroll grilled: Step never moves the page

- **Who:** Alef Keuffer, no bridge role (showcase site); decisions only, no code written
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** Decide why the player page jumps on every Step and what to do about it.
- **Context given:** the user's report (the page jumps on Step; in Safari it cuts off the drawing), `site/player.html`, `site/source.js`, `site/site.css`, `.github/workflows/ci.yml`, PR #226.
- **Prompt (summary):** `/grill-with-docs` on the jump when clicking Step on the docs site.
- **Outcome:** accepted. [docs/grilling/2026-12-10-step-scroll.md](../docs/grilling/2026-12-10-step-scroll.md): the cause is `scrollIntoView` on the log row, which scrolls the window too; Step scrolls only the log box, the sentence and chip row keep their height, and a Node test bans `scrollIntoView` in `site/` instead of a browser harness. One draft ticket; no ADR, no glossary change.
- **Where it was wrong:** it first recommended a manual check, then, when the user picked a Playwright harness, proposed one before weighing whether a test was worth it; the user asked, and the harness was dropped for the static ban.
- **Caught by:** the user's question in the grilling.
