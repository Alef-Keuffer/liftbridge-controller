# safetycheck explained on the site

- **Who:** Alef Keuffer, test driver
- **Tools:** Antigravity (Gemini 4 Neon) in T3 Code
- **Goal:** #288, explain safetycheck in the landing page's Tests stop, add its evidence link, and link its summary table header
- **Context given:** `GLOSSARY.md`, `SPEC.md`, `TEST.md`, issue #288, and the grilling record `docs/grilling/2026-12-13-safetycheck-on-the-site.md` (Q1 to Q5)
- **Prompt (summary):** `$implement #288 as test driver`.
- **Outcome:** accepted. `site/index.html`: added the Q2 sentence on `safetycheck` in the Tests stop alongside the `scenariocheck` sentence (leaving the `tracecheck` clause unchanged, keeping property ids P1 to P3, P9, P12, P13 and P14 as plain text, with no exit codes, command line, or TLC split), added a `data-repo="safetycheck"` link in the Tests stop's evidence row beside `scenariocheck`, and linked the summary table's "Scenarios passing safetycheck" `<th>` header to `#tests`. No recapture was made. `node --test 'site/*.test.js'` (147 pass), `python3 -m unittest discover site` (85 pass), `safetycheck/` (61 pass), `scenariocheck/` (13 pass), and Ruff all pass. Nothing was copied from the airlock.
