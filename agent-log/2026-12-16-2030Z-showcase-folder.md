# The Showcase sections live under showcase/, with pages/ as showcase/build/

- **Who:** Alef Keuffer; test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `implement` (user skill), `code-review` (user skill)
- **Goal:** #389, move the Showcase under `showcase/`
- **Context given:** issue #389; the top-level folders record, `docs/grilling/2026-12-16-top-level-folders.md`, Q1, Q3–Q7 and Q11
- **Prompt (summary):** `/implement #389 as test driver`.
- **Outcome:** accepted. `git mv` moved `overview`, `simulation`, `compare`, `specification`, `traceability`, `verification` and `process` under `showcase/`, and `pages/` to `showcase/build/`. The offline generator discovers sections in `showcase/` and still writes each to `<section>/` at the root of its output, so `/overview/`, `/simulation/` and `/verification/model.html` keep their addresses. The browser test harness serves the repository the same way: a path missing at the root is looked up under `showcase/`, so no test URL changed. Repository-root paths and Node `require`s gained one `../`. `site/comments.test.js` finds the page folders under `showcase/`. `process/build.py` reads the timeline at `showcase/process/timeline.json`, or at `process/timeline.json` for a process revision older than the move. `./check`, `ci.yml`, `pages.yml`, TEST.md 3.2 and the section READMEs name the new paths; `.github/check_comments.py`, AGENTS.md and `docs/agents/` named none. Test counts are unchanged: Python 246, Node unit 175, browser 39 (38 pass, 1 skipped, the live mode without an Ada build). #365, #367 and #368 already named the new paths.
- **Where it was wrong:** the first pass kept `../site/` in Node `require`s and missed the timeline path read through `git show` at the process revision, which passed only because HEAD still had the old layout. It also left `../pages/README.md` links in two READMEs and `pages/offline.py` in the Process page's placeholder text.
- **Caught by:** `./check` for the `require`s; a reread of `process/build.py` for the timeline path; the code review's spec and standards passes for the links.
- **Harness fix:** none.
