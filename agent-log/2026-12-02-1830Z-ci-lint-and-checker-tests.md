# Run Ruff and the checker tests on CI

- **Who:** Alef Keuffer, test driver role (CI runs test tooling; no controller code exists)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #36: a CI workflow that lints the Python and runs the checker's tests on Python 3.8.
- **Context given:** the issue, AGENTS.md, TEST.md, `safetycheck/` and `tracecheck/`. Stacked with `gh stack` on PR #35 (issue #11), which adds `safetycheck/`.
- **Prompt (summary):** `/implement #36`, stacked with `gh stack` on top of #35.
- **Outcome:** accepted; [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every pull request and every push to `main`, in a `python:3.8` container: `ruff check` (Ruff 0.8.6, set up in [`ruff.toml`](../ruff.toml)), `py_compile` on `tracecheck/tracecheck.py`, and `python -m unittest discover safetycheck`. `tracecheck/` is copied unchanged from the airlock and has one Ruff finding (E741), so it is compiled but not linted. TEST.md, section 3.2, names the local command, `pipx run ruff==0.8.6 check`. The same steps passed locally in the `python:3.8` image. The teachers have not yet approved Ruff (AGENTS.md, Forbidden); that stays open on the PR.
- **Copied:** nothing. The airlock has no CI and no Python linter config; this is an addition.
- **Where it was wrong:** the first draft put the Python linter command in AGENTS.md, whose rules hold for any language.
- **Caught by:** the standards review sub-agent.
- **Harness fix:** AGENTS.md now says only that CI runs the linters and tests, and points to TEST.md, section 3.2, for the commands.
