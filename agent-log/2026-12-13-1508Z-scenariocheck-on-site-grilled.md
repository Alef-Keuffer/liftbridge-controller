# scenariocheck on the site grilled: explain it in the Tests stop

- **Who:** Alef Keuffer, test driver (Ada), grilling only
- **Tools:** Claude Code (Opus 5.5), with `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** decide whether and how the published site should explain `scenariocheck`
- **Context given:** the published site's source in `site/` and its capture `site/runs/summary.json`, TEST.md section 3.2, `scenariocheck/scenariocheck.py`, `.github/workflows/pages.yml`, GLOSSARY.md
- **Prompt (summary):** asked whether the site explains scenariocheck anywhere: what it checks and why it exists.
- **Outcome:** accepted. The site does not explain it; it gets one sentence and evidence links in the landing page's Tests stop, a link from the summary table, and the Working solution fact is renamed to name it. No glossary entry, no ADR. Record: [docs/grilling/2026-12-13-scenariocheck-on-the-site.md](../docs/grilling/2026-12-13-scenariocheck-on-the-site.md). The student runs `/to-tickets` for the one ticket.
