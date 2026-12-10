# Source panel CI job fixed: test glob for Node 24

- **Who:** Alef Keuffer, test driver (Ada owner)
- **Tools:** T3 Code (Claude Code, Opus 5.5); no skill
- **Goal:** Fix the failing `source-panel` check on PR #226 (#220–#224).
- **Context given:** PR #226, its failing check and job log.
- **Prompt (summary):** fix the actionable findings on PR #226; it had no review comments, only the failing `source-panel` job.
- **Outcome:** accepted. The runner's Node 24 read `node --test site/` as a module path (`Cannot find module '.../site'`); Node 26, used locally, takes a directory. The command is now `node --test 'site/*.test.js'`, a glob that Node expands itself since 21, in `.github/workflows/ci.yml`, TEST.md 3.2 and the two comments in `site/source-core.js` and `site/source-core.test.js`. 27 tests pass locally. Nothing copied.
- **Where it was wrong:** the #221 session added `node --test site/` and checked it only on Node 26.
- **Caught by:** CI on PR #226.
