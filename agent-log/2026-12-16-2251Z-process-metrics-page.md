# Process metrics counted at the process revision, and changed evidence named for review

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); skills `implement` (user skill in `~/.claude/skills`), `tdd` (user skill in `~/.claude/skills`), `mattpocock-skills:code-review`
- **Goal:** #309, refresh the Process metrics and detect changed evidence
- **Context given:** issue #309, ADR-0015, ADR-0016, grader experience Q13, Q34, Q39–Q43, Q49, parallel tickets Q7–Q9, `showcase/process/build.py`, `showcase/process/people/`
- **Prompt (summary):** `/implement #309 as test driver`. The seams and the gate were agreed first: CI fails and the build warns when a cited passage changed since review.
- **Outcome:** Accepted. `showcase/process/metrics/` replaces its stub: `build.py` counts dated agent-log entries per day, ADRs, grilling records, pull requests from merge commits, and claims and cited passages per section, and writes them as the page and as `metrics.json`, both labelled with the process revision and date. `quoted.json` keeps three numbers from RETROSPECTIVE.md as written. `reviewed.json` records the cited lines each claim's review compared; it starts empty, since no review (#314–#317) has run, and `build.py --record` fills it. Fixture tests cover a changed passage, an unrelated edit, a missing passage, a stale record, a new claim and a clean rebuild; a browser test opens the page offline. Nothing was copied from the airlock.
