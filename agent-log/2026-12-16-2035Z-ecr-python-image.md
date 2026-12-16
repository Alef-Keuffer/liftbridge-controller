# CI pulls its Python 3.8 container from AWS's mirror instead of Docker Hub

- **Who:** Alef Keuffer; no bridge role (CI tooling), a follow-up in the #389 session
- **Tools:** T3 Code with Claude Code (Opus 5.5)
- **Goal:** stop the `safetycheck` job failing before any test runs
- **Context given:** the failed `safetycheck` job of PR #391 and of `main` at 20:18 UTC
- **Prompt (summary):** "CI failed. What did you do?", then "Can't we do something to prevent that from happening?", then "separate PR".
- **Outcome:** accepted. Both failures were Docker Hub refusing `docker pull python:3.8` (`authentication required` on #391, `429 Too Many Requests` on `main`), not a test. The `safetycheck` job in `ci.yml` and the `rust` job in `rust.yml` now use `public.ecr.aws/docker/library/python:3.8`, the same official image from AWS's public mirror, which answered for that tag before the change.
- **Harness fix:** none.
