# Overflow, placeholder and generated-content lint rules, with the S3 race and model page fixes

- **Who:** Alef Keuffer; test driver
- **Tools:** Claude Code (Claude Opus 5.5) in T3 Code; skills `user:implement`, `mattpocock-skills:code-review` and `mattpocock-skills:pr`, following the project's `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #472, the overflow, placeholder and generated-content rules of the site lint (site polish Q4, defects 3, 10 and 13)
- **Context given:** issue #472 and its probe notes, `docs/grilling/2026-12-17-site-polish-checks.md`, `showcase/build/lint/`, `showcase/build/harness.js`, the S3 race and Verification model pages
- **Prompt (summary):** launched by `/run-waves`: implement #472 as test driver, then open its pull request.
- **Outcome:** three rule files in `showcase/build/lint/rules/`, each with its own browser test on a fixture page. On the offline build, the overflow rule failed only on the S3 race page (532 px at 390 px); wrapping `#tally` in the shared `.table-scroll` container fixes it. The placeholder rule checks after the lint's settle (load event and quiet network), where no page of the offline build fails, as the probe notes found: its failure is shown on a fixture page. For defect 13 the model page preloads `model.json` and `model/index.json`, so the load event waits for them and the capture shows one round trip after it instead of two (about 270 ms instead of 520 ms at 250 ms latency); a new test in `showcase/verification/browser.test.js` checks that both load before the load event, once each. The generated-content rule passes the ↗ marker and fails on " (requires internet)" in its fixture. Nothing was copied from the airlock.
- **Where it was wrong:** the first version of the preload test counted the blank page's late load event as the model page's.
- **Caught by:** the test itself, run against the page with and without the preload.
