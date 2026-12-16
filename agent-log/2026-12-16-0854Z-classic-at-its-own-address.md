# Classic at its own address in the Pages build

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner's showcase, ADR-0015)
- **Tools:** Claude Code with Claude Opus 5.5 in T3 Code; skills `implement` (user skill), `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** #291, Showcase 01/34 — Preserve Classic at its own address
- **Context given:** issue #291; grader experience grilling record Q15, Q16, Q50, Q52a, Q54; ADR-0015, ADR-0016; `.github/workflows/pages.yml`; `site/fresh.js`
- **Prompt (summary):** `/implement #291 as test driver`.
- **Outcome:** accepted. The annotated tag `classic-baseline` marks 557a95fd2934 and is pushed to origin. A new `pages/build.py` builds the Pages artifact from git: the committed `site/` at the root and `site/` at the tag at `classic/`, each stamped with its own `version.json`; `pages.yml` deploys it, replacing its inline stamping step, and `ci.yml` runs `python -m unittest discover pages` on a full clone. The tests check the tag, compare `classic/` with the baseline tree byte for byte once unstamped (scripts, styles, runs, cited sources, cdnjs links), check every local `href`/`src` of Classic's pages resolves inside `classic/` with its stamp, check the root is the committed `site/` and nothing else, and serve `classic/` alone at `/liftbridge-controller/classic/` to fetch the S1 deep link and the files the player reads. A manual browser check served only `classic/`, opened `player.html?run=s1_main#step=5` and played it from step 5 to 13: all 15 requests stayed in `classic/`, and `fresh.js` read `classic/version.json`. ADR-0015 gets an amendment and TEST.md 3.2 names the new tests. Nothing was copied from the airlock.
- **Where it was wrong:** the first version of the path check used `Path.is_relative_to`, which Python 3.8 (CI) lacks; the first build left ADR-0015's "no build step" sentence standing; git's error was swallowed when the tag is missing; CI's Python 3.8 container refused the checkout ("dubious ownership"), so the CI step now marks the workspace safe.
- **Caught by:** a reread for Python 3.8, the standards review (`mattpocock-skills:code-review`), and CI on PR #325.
- **Harness fix:** none.
