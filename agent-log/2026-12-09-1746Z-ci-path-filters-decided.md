# Decided to filter CI by path: one workflow each for TLC, Rust, Ada and Java

- **Who:** Alef Keuffer (`Alef-Keuffer`), no bridge role (CI planning only)
- **Tools:** Claude Code (Claude Opus 5.5); `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** Make CI run the Ada (and Rust) jobs only when their inputs change
- **Context given:** `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `ada/alire.toml`, `rust/tests/bridge_test.rs`, `scenariocheck/scenariocheck.py`, `AGENTS.md`, `TEST.md` section 3.2, issue `#172`, the branch protection and rulesets of `main` (none)
- **Prompt (summary):** Asked whether Ada CI runs only when Ada files change (it does not: no `paths:` filter, no job `if:`), then grilled on how to change that.
- **Outcome:** Accepted. Record: `docs/grilling/2026-12-09-ci-path-filters.md`. `tlc`, `rust` and `ada-test`/`ada-prove` move unchanged to `tlc.yml`, `rust.yml` and `ada.yml` with `paths:` on pull requests and pushes to `main`; `safetycheck` stays unfiltered in `ci.yml`; `AGENTS.md` and `TEST.md` section 3.2 are reworded with them. No ADR, no glossary change. `#172` was edited to add `java.yml` with the same filter, and its assignee was told in a comment. The workflow change is left to a ticket from `/to-tickets`; no workflow, code, spec or scenario was edited.
