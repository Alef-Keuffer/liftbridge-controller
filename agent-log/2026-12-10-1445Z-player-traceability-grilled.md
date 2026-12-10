# Player traceability and design grilled

- **Who:** Alef Keuffer, test driver (Ada) for the showcase; decisions only, no code written
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`; the T3 preview browser for two screenshots of the deployed player
- **Goal:** Decide how to improve the GitHub Pages player in design and traceability.
- **Context given:** `site/player.html`, `site/capture.py`, `site/runs/`, ADR-0015, the showcase, source panel and step scroll grilling records, `scenarios/s1_main.expected.txt`, the Ada controller sources; the user's report that `river_controller.ads:209` (`--  T23 (...)`) is missing from T23's locations.
- **Prompt (summary):** `/grill-with-docs` "Can we improve our github page player? In terms of design and traceability? How so?"
- **Outcome:** accepted. [docs/grilling/2026-12-10-player-traceability.md](../docs/grilling/2026-12-10-player-traceability.md), Q1–Q19, and a second amendment to [ADR-0015](../docs/adr/0015-showcase-replays-captured-runs.md): matched expected lines on each row, a reverse trace page, expanded `Verifies:` ranges, a `Verifies:` tag on the 29 proved postcondition cases shown as a SPARK-proof column, unit-level tags ranked last, the scenario files in the drawer, deep links to a step, two columns on wide screens, time-proportional Play and timers. Eight draft tickets; no glossary change.
- **Where it was wrong:** its first ticket split had three tickets too big for one agent; split into eight when the user asked for agent-sized tickets.
- **Caught by:** the user's condition on Q18.
