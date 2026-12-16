# Metrics page blocked again: a shared test fixes which pages a documentation rebuild changes

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `user:implement`
- **Goal:** #309, Showcase 19/34, refresh Process metrics and detect changed evidence
- **Context given:** issue #309 and its comments; AGENTS.md; grader experience Q13, Q34, Q39–Q43, Q49; parallel tickets Q7–Q10; nested pages record; ADR-0015, ADR-0016; `showcase/build/offline.py` and `test_build.py`, `showcase/process/build.py` and its README, `showcase/process/reviews/README.md`
- **Prompt (summary):** implement #309 as test driver.
- **Outcome:** stopped before any code, on the student's choice. #409 is closed, so the offline build now runs `showcase/process/metrics/build.py`. But the metrics are computed at the process revision, so `process/metrics/` differs between two process revisions, and `showcase/build/test_build.py`, `test_documentation_only_rebuild_changes_process_evidence_only`, asserts that only `overview/index.html` and `process/index.html` differ. That test is outside the ticket's folder (AGENTS.md, own-folder rule). The student chose a preparation ticket over a one-line edit of the test in this PR or gating the metrics on a data file. Filed #421, which makes the test allow any change under `process/`, and marked #309 blocked by it. Nothing was copied from the airlock. Serves no spec id.
- **Where it was wrong:** nothing; the agent stopped and asked before writing outside the folder.
- **Caught by:** a reread of the shared build tests against the planned metrics output, before writing a test.
- **Harness fix:** #421. The second blocker of #309 came from a shared test, not a shared walker, which the nested-pages audit (#413) did not cover.
