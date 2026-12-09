# CI path-filter ticket filed (#195)

- **Who:** Alef Keuffer; no bridge role (CI ticketing)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); `mattpocock-skills:to-tickets`
- **Goal:** turn the CI path-filter grilling record into tickets
- **Context given:** `docs/grilling/2026-12-09-ci-path-filters.md`, `.github/workflows/ci.yml`, issue #172
- **Prompt (summary):** `/to-tickets` on the grilling record.
- **Outcome:** accepted. One ticket, #195: move `tlc`, `rust` and `ada-test`/`ada-prove` into path-filtered `tlc.yml`, `rust.yml` and `ada.yml`, keep `safetycheck` in `ci.yml`, and reword `AGENTS.md` and `TEST.md` section 3.2. #172 already carried Q9's `java.yml` filter, so it was left unchanged.
