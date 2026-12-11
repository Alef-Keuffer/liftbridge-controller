# Site coverage gaps grilled: explain them, tag P3

- **Who:** Alef Keuffer, oracles
- **Tools:** Claude Code (Opus 5.5), with `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** decide how to fix the site's coverage list, which shows `T35`, `P3` and 17 decisions not exercised by a scenario line
- **Context given:** the published site's coverage section; SPEC.md, TEST.md criterion 1, `site/runs/ids.json`, `site/source-core.js`, and the grilling records on scenario coverage and the site for grading
- **Prompt (summary):** asked whether the coverage below 100% is a problem, then how to fix it.
- **Outcome:** accepted. The gaps stay as facts and get explained: a second count of the ids a unit test, proof or TLA+ action verifies, with one reason per kind, on the landing and trace pages; `P3` gets a line tag in `s21`. Record: [docs/grilling/2026-12-11-coverage-gaps-on-the-site.md](../docs/grilling/2026-12-11-coverage-gaps-on-the-site.md). The student runs `/to-tickets` for the two tickets.
- **Where it was wrong:** it first proposed fixed text per kind; checking the capture showed it already holds each id's tests, proofs and TLA+ actions, so a computed count was better for traceability.
- **Caught by:** the student's condition on Q4 ("as long as it's the best option for traceability").
