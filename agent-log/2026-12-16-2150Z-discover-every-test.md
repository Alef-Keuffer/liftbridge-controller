# ./check and CI find every test by name and fail on a test file no suite runs

- **Who:** Alef Keuffer; test driver
- **Tools:** Claude Code, Claude Opus 5.5, in T3 Code; skills `implement`, `tdd` and `code-review` (user skills in `~/.claude/skills/`, no plugin namespace)
- **Goal:** #405, "Prep: discover every test in ./check and CI, and fail on a test file left out"
- **Context given:** issue #405; `check`, `.github/workflows/ci.yml`, `.github/rulesets/main.json`, `showcase/simulation/`
- **Prompt (summary):** `/implement #405 as test driver`.
- **Outcome:** accepted. `tools/tests/suites.py` finds the suites by name in every shared folder (`*browser.test.js`, other `*.test.js`, each folder with a `test_*.py`), leaving out `reference/`, `rust/`, `java/`, `ada/` and the captured copies in `site/runs/src/`. `./check` runs what it lists; the three CI jobs, under unchanged names, call `suites.py --run python|node|browser`, which fails when no suite is of that kind. `tools/tests/test_suites.py` is the orphan guard: it fails naming any file named like a test that is in no suite, with fixtures for a nested Node test (#304's `s3-race` paths), a new Python test folder and an unmatched file. `showcase/simulation/replay.test.js` is now `replay-suite.js`, its three callers and the README updated. AGENTS.md, *Conventions*, gains the rule; `docs/agents/triage-labels.md` names no test globs, so it is unchanged. Test counts: before, Python 274, Node units 175, browser 42 (41 pass, 1 skipped); after, the same plus 7 in `tools/tests`. `./check` passes. Nothing copied from the airlock.
- **Where it was wrong:** the first draft's `--run` passed when no suite matched its kind, its test-name rule flagged names such as `latest.js`, it did not leave out `site/runs/src/`, and a path with a space would have split in `./check`.
- **Caught by:** the `code-review` standards and spec reviews.
- **Harness fix:** the AGENTS.md rule above, and the orphan guard in `./check` and the `safetycheck` job.
