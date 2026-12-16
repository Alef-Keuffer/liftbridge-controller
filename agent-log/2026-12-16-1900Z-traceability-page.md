# Traceability page from each id to its captured events and back

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code, Claude Code (Opus 5.5); skills `implement`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`, `mattpocock-skills:pr` (user skills), `caveman:caveman` and `ponytail:ponytail` (plugins)
- **Goal:** #302, Showcase 12/34: trace each id to implementation and replay.
- **Context given:** AGENTS.md, ADR-0015, ADR-0016, the grader experience grilling record (Q2, Q8, Q17, Q45, Q47a, Q50), the classic `site/trace.html`, and the redesigned Overview and Simulation.
- **Prompt (summary):** `/implement #302 as test driver then /pr`.
- **Outcome:** Accepted for review. New `traceability/` page outside the Pages artifact: searchable ids, evidence counts set apart from verdicts, locations grouped by language with precise before unit-level, SPARK proofs, unit tests and TLA+ references, and captured Ada/SPARK lines that open Simulation at the event. Back returns focus to the line; Simulation's id chip links back with "Evidence for …". Classic trace bookmarks keep their hash. Pure logic in `traceability/trace-core.js` with `node --test`; three Chrome tests in `pages/browser.test.js` follow P1, T5 and T6, check every listed line against the captured alignment, keep T35 (no captured line), and inspect side by side and focused offline. `report.js` now marks a page's own nav link only. Nothing copied from the airlock; no SPEC.md, TEST.md, scenario or model change.
