# The site for grading grilled

- **Who:** Alef Keuffer, test driver (Ada) for the showcase; decisions only, no code written
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`; the T3 preview browser to measure the deployed player at 1536×960 and 390×844
- **Goal:** Improve the design of the GitHub Pages player, then, at the user's word, make the whole site easy for the teachers to understand.
- **Context given:** `site/player.html`, `site/index.html`, `site/capture.py`, `site/runs/`, ADR-0015, the showcase and player traceability grilling records, `docs/assignment/brief.md` (the grading weights and "good enough" criteria), SPEC.md's state machine diagrams, README.md.
- **Prompt (summary):** `/grill-with-docs` "I think we can improve the design of the player"; then "the site should let the professors give us the best grade possible, by making the project easy to understand".
- **Outcome:** accepted. [docs/grilling/2026-12-10-site-for-grading.md](../docs/grilling/2026-12-10-site-for-grading.md), Q1–Q26, and a third amendment to [ADR-0015](../docs/adr/0015-showcase-replays-captured-runs.md): a guided landing page in the brief's order, SPEC.md's state machines in the player with the current transition highlighted, Java and Rust captured beside Ada with a comparison page, per-transition code in three languages and coverage counts on the trace page, and a player layout for a 1366×768 projector. Eight draft tickets; no glossary change.
- **Where it was wrong:** its first round asked only about the player's layout, before asking what the site is for; the user's goal (grading) reframed the scope to the whole site and the three implementations.
- **Caught by:** the user's answer to the first round.
