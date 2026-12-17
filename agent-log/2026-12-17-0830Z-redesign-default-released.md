# Redesign released as the default site

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5) in T3 Code, launched by `/run-waves`; skills `implement` and `pr` (user skills), `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #324, Showcase 34/34: make the redesigned site the public default in one release PR
- **Context given:** #324, `.github/workflows/pages.yml`, `showcase/deployment/README.md`, `showcase/build/README.md`; tickets 31–33 (#321, #322, #323) already closed
- **Prompt (summary):** implement #324 as test driver, then open the PR; skip the final `./check` and run only targeted tests
- **Outcome:** `pages.yml` now builds `--default redesign` on pushes and offers `redesign` first on manual runs; both READMEs say so and name `classic` as the rollback. The footer's "Classic version" link already existed in `showcase/overview/report.js`, so no shared module changed. The repository's GitHub About homepage now links to https://alef-keuffer.github.io/liftbridge-controller/. Only `python3 showcase/build/test_build.py` ran (20 tests, OK); the final `./check` and the deployment browser test were skipped on request. Verifying both addresses, the deep links and the rollback needs the deploy after merge, so it is left to the reviewer, as the PR body says.
