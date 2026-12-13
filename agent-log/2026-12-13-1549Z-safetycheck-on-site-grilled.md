# safetycheck on the site grilled: explain it in the Tests stop

- **Who:** Alef Keuffer, test driver (Ada), grilling only
- **Tools:** Claude Code (Opus 5.5), with `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** decide whether and how the published site should explain `safetycheck`
- **Context given:** the published site's source in `site/` (`index.html`, `source-core.js`, `serve.py`), TEST.md section 3.2, GLOSSARY.md, issue #285 and its record `docs/grilling/2026-12-13-scenariocheck-on-the-site.md`
- **Prompt (summary):** asked whether safetycheck is explained anywhere on the GitHub page, then whether it should be.
- **Outcome:** accepted. The site mentions it only in passing; it gets one sentence in the landing page's Tests stop (which properties, violations named by property and line, no expected log needed so it judges live runs), a `safetycheck/` evidence link, and a link from the summary table's safetycheck header. tracecheck's clause stays. No glossary entry, no ADR, no recapture. Record: [docs/grilling/2026-12-13-safetycheck-on-the-site.md](../docs/grilling/2026-12-13-safetycheck-on-the-site.md). The student runs `/to-tickets` for the one ticket.
