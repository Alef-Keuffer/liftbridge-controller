# Pages: browsers get the new site after each deploy

- **Who:** Alef Keuffer; no bridge role (site deploy, not a bridge ticket)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); no skill
- **Goal:** the live trace page failed with "SourceCore.capturedPaths is not a function" after the #240 and #242 deploys; make browsers load the new site whenever it changes
- **Context given:** AGENTS.md; a screenshot of the broken trace page; `site/` and `.github/workflows/pages.yml`
- **Prompt (summary):** look at the GitHub Pages site, which is broken on the scenario player and the trace page; then do what is needed so the new website loads whenever something relevant changes.
- **Outcome:** accepted.
  - **Cause.** GitHub Pages serves every file with `cache-control: max-age=600`. The browser paired the new `trace.html` with a cached `source-core.js` from before #240, which had no `capturedPaths`. The deployed files were identical to `main`.
  - **Fix, three parts.** The Pages workflow now stamps each deploy:
    - It appends `?v=<commit>` to each page's own scripts and styles, so a page never runs against older or newer scripts.
    - It adds `data-version` to `<html>`, writes `version.json`, and fails if any page is left unstamped.
    - The new `site/fresh.js`, loaded by all four pages, fetches `version.json` without the cache. When it names a newer deploy, it refreshes the cached page and reloads, once per deploy (guarded in `sessionStorage`). Locally, under `site/serve.py`, pages carry no stamp, and it does nothing.
    - Every fetch of `runs/` data and of captured sources now revalidates (`cache: "no-cache"`).
  - **Checked.** The site unittest suite (53) and the node tests (54) pass. A stamped copy of `site/` was served locally and opened in the preview browser:
    - With an older stamp than `version.json`, the trace page reloaded exactly once, then loaded its 137 rows.
    - With a matching stamp, the player did not reload and loaded `s7_two_boats`.
  - No spec ids: the change touches only the showcase deploy. Nothing was copied from the airlock.
- **Where it was wrong:** the first look found nothing, because the agent's browser had no stale cache. It guessed a cache problem only after the user's screenshot showed the error.
- **Caught by:** the user's screenshot.
