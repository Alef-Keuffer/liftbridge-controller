# Metrics page blocked: the offline build never runs a nested page's build.py

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `user:implement`
- **Goal:** #309, Showcase 19/34, refresh Process metrics and detect changed evidence
- **Context given:** issue #309; AGENTS.md; grader experience Q13, Q34, Q39, Q40, Q43, Q49; parallel tickets Q8, Q9, Q10; ADR-0015, ADR-0016; `showcase/build/offline.py`, `showcase/process/build.py`, `showcase/process/claims.json`, `showcase/process/reviews/README.md`
- **Prompt (summary):** implement #309 as test driver, then open the PR.
- **Outcome:** stopped before any code, on the student's choice. `offline.py` runs only `<section>/build.py`, so `showcase/process/metrics/build.py` would never run during the offline build, and wiring it needs a file outside the ticket's folder (AGENTS.md, own-folder rule). Filed #409, a preparation ticket that makes the offline build run every nested page's `build.py` on its copy, and marked #309 blocked by it. Nothing was copied from the airlock. Serves no spec id.
- **Where it was wrong:** nothing; the agent stopped and asked before writing outside the folder.
- **Caught by:** a reread of `build_section` in `showcase/build/offline.py` against the ticket's `Writes:` line.
- **Harness fix:** #409; the wave planner's `Writes:` line for a nested page that generates content should name its blocker.
