# CI split into path-filtered workflows

- **Who:** Alef Keuffer; role none (CI), as the ticket says
- **Tools:** T3 Code (Claude Code harness), Claude Opus 5.5; `mattpocock-skills:implement`
- **Goal:** #195, run each CI job group only when its inputs change
- **Context given:** issue #195, `docs/grilling/2026-12-09-ci-path-filters.md` (Q1–Q10), `.github/workflows/ci.yml`, `AGENTS.md`, `TEST.md` section 3.2
- **Prompt (summary):** `/implement #195`.
- **Outcome:** `tlc`, `rust`, `ada-test` and `ada-prove` moved out of `ci.yml` into `tlc.yml`, `rust.yml` and `ada.yml`, byte-identical (checked by diffing the concatenated jobs against the old `ci.yml`), each with the same `paths:` on `pull_request` and on `push` to `main`. `ci.yml` keeps only `safetycheck`, unfiltered. `AGENTS.md` (Conventions) and `TEST.md` section 3.2 reworded for the new triggers; `rust/README.md` also, since its link to the `rust` job in `ci.yml` would have gone stale. The trigger runs asked for by the acceptance criteria come from two throwaway draft pull requests on this branch, one touching only `rust/`, one only `model/`, linked in the pull request and then closed.
