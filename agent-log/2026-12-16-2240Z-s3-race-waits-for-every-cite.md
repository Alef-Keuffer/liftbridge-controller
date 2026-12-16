# S3 race browser test waits for every cited link's href

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); skills `implement` (user skill in `~/.claude/skills`), `mattpocock-skills:code-review`
- **Goal:** #418, stop the S3 race browser test from reading the second cited link before its `href` is set
- **Context given:** issue #418, `showcase/simulation/s3-race/browser.test.js`
- **Prompt (summary):** `/implement #418 as test driver`.
- **Outcome:** Accepted. The `until` condition in `showcase/simulation/s3-race/browser.test.js` now waits until the page has at least one `a[data-cite]` and none lacks `[href]`, instead of until one has an `href`. The assertions are unchanged (S3, T19). The flake was seen only under `./check`'s parallel suites, so no run reproduces it on demand; the test passes alone and in `./check`. Nothing was copied from the airlock.
