# Source panel for the showcase decided: tabbed drawer over captured sources

- **Who:** Alef Keuffer, test driver (Ada owner); decisions only, no code written
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** Open the showcase's traceability links (`SPEC.md:385`, `ada/tests/src/controller_tests.adb:317`) inside the page instead of on GitHub.
- **Context given:** `site/player.html`, `site/model.html`, `site/capture.py`, `site/runs/ids.json`, `site/runs/model.json`, `site/site.css`, `.github/workflows/pages.yml` and `ci.yml`, ADR-0015 and its grilling record.
- **Prompt (summary):** Clicking a location should open the file in a side panel, the line centred vertically, syntax-highlighted, with the area around it lightly highlighted.
- **Outcome:** accepted. Decided a tabbed drawer fed by sources each capture copies, highlight.js with TLA+ and mermaid grammars, a rendered and a code view for Markdown with lazy mermaid, state in the hash and in `localStorage` per scenario, and `node --test` for the pure logic. Record: [docs/grilling/2026-12-10-source-panel.md](../docs/grilling/2026-12-10-source-panel.md); ADR-0015 amended. Tickets left to `/to-tickets`.
- **Where it was wrong:** first proposed no HTML sanitizer for rendered Markdown, and a redirect to GitHub when a file fails to load.
- **Caught by:** the user's questions; the first lets repo HTML run as script, the second would be popup-blocked after an `await`.
- **Harness fix:** none; both corrected in the record (Q12, Q13).
