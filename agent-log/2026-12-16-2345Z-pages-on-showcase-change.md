# Pages deploys on every Showcase change, from a second job

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); skills `implement` (user skill), `mattpocock-skills:code-review`
- **Goal:** #412, deploy Pages on every Showcase change
- **Context given:** issue #412, `.github/workflows/pages.yml`, the logs of the failed Pages runs
- **Prompt (summary):** `/implement #412 as test driver`.
- **Outcome:** `.github/workflows/pages.yml` triggers on `showcase/**` instead of `showcase/build/**`, so a change to any section or nested page deploys. The failures of #394 and #397 (and of #355, #357, #359 and #411) have one cause: the upload step finalized the `github-pages` artifact, and `actions/deploy-pages@v4`, run in the same job about half a second later, listed 0 artifacts for the run. The workflow now builds and uploads in a `build` job and deploys from a `deploy` job that needs it, the shape of GitHub's starter Pages workflow. The deploy of current `main` waits for the merge. Nothing was copied from the airlock.
