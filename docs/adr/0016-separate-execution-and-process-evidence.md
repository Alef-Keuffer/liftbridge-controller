# Keep captured executions and project history on separate revisions

The [showcase](0015-showcase-replays-captured-runs.md) links project documents to the captured commit, so later reviews and reflections can disappear from the account of the project. Keep each run, its verdicts and the source used to explain it pinned to the capture, and generate the process account and its metrics from the reviewed revision of `main` being deployed. Label both revisions and dates so readers can reproduce the results and inspect later work without rerunning three implementations for a documentation change.

## Consequences

The redesigned site needs a generation step before deployment and offline use. Each historical claim links to its evidence at the process revision. When a cited passage changes, flag the affected claim for review. The [grilling record](../grilling/2026-12-16-grader-experience.md) describes the checks in Q39–Q44.
