# Pages deploys on every Showcase change, from a second job

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); skills `implement` (user skill in `~/.claude/skills`), `mattpocock-skills:code-review`
- **Goal:** #412, deploy Pages on every Showcase change
- **Context given:** issue #412, `.github/workflows/pages.yml`, the logs of the failed Pages runs
- **Prompt (summary):** `/implement #412 as test driver`.
- **Outcome:** Accepted in part. `.github/workflows/pages.yml` triggers on `showcase/**` instead of `showcase/build/**`. The failures of [#394](https://github.com/Alef-Keuffer/liftbridge-controller/actions/runs/49904600700) and [#397](https://github.com/Alef-Keuffer/liftbridge-controller/actions/runs/49907476426) (and of #355, #357, #359 and [#411](https://github.com/Alef-Keuffer/liftbridge-controller/actions/runs/49917990715)) have one cause: the upload step finalized the `github-pages` artifact, and `actions/deploy-pages@v4`, run in the same job about half a second later, listed 0 artifacts for the run. The workflow now uploads in a `build` job and deploys from a `deploy` job that needs it, the shape of GitHub's starter Pages workflow; no run proves the fix yet. Nothing was copied from the airlock.
- **Where it was wrong:** the issue expects the S3 race and S5 wait pages live after the deploy, but `showcase/build/build.py` publishes only committed `site/` and Classic; the Showcase stays outside the public artifact until the release PR, #324 (#323). The live `/simulation/` and `/overview/` return 404.
- **Caught by:** the spec half of the code review, confirmed against `build.py` and the live site.
