# Retrospectives page: the four accounts verbatim, with what remained difficult

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `user:implement`, `user:tdd`, `user:code-review`, `user:pr`
- **Goal:** #311, Showcase 21/34, publish the original retrospectives with individual navigation
- **Context given:** issue #311; AGENTS.md; RETROSPECTIVE.md and its git history; grader experience Q5, Q12, Q13, Q35, Q36, Q42; parallel tickets Q7, Q10; ADR-0015, ADR-0016; `showcase/build/offline.py` and `excerpt.py`; the Process timeline page
- **Prompt (summary):** implement #311 as test driver, then open the PR.
- **Outcome:** accepted. `showcase/process/retrospectives/` replaces its stub. `render.js` writes RETROSPECTIVE.md into the page with the vendored `marked`: the shared retrospective and the accounts of Alef Keuffer, Diogo Ferreira and Luís Arruda, each an article with its heading, author and GitHub anchor, linked from the page's navigation. An editorial summary, labelled as written for the site, covers review effort, different workflows, token limits, test duration and ambiguous requirements with 23 attributed effects, responses and open points, with "None recorded" where the retrospective gives none, each cited to its line of RETROSPECTIVE.md through the existing `data-process` excerpts. A node test fails on a stale copy or any text that differs from the source; a browser test reads the offline build with external requests blocked, follows an account link by Tab and Enter, and opens each account by direct link. Nothing was copied from the airlock. No SPEC.md or TEST.md ids: a Showcase page.
- **Where it was wrong:** the first summary dropped Diogo Ferreira's hedge ("It seems that human review…"), filed the stack rebase cost under review effort and a standing Rust practice as a change, left two themes silently without a response or open point, and put the summary at the bottom of the page.
- **Caught by:** `/code-review` (Spec sub-agent).
- **Harness fix:** none; the summary now quotes the hedge, drops the rebase item, says "Response" and "None recorded", and sits above the accounts.
