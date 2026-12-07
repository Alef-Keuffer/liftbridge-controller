# Judge every scenario in Rust: the give-up race and the combined run

- **Who:** Luís Arruda, controller role (the pending list, and a final review of the decision functions against TEST.md's criteria)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #30: the give-up race (S3, 10 runs) and the combined run (S20).
- **Context given:** the issue and its comment (T19 and its unit test came with #29), #24, TEST.md section 1 (criteria 1, 3, 4) and section 2, SPEC.md section 3.3, `model/LiftBridge.tla`.
- **Prompt (summary):** `/implement #30 as controller`.
- **Outcome:** accepted by the review sub-agents; the pull request is stacked on PR #147 (#124). No controller code was needed: T19 and its mandatory unit test came with #29, and S3 and S20 already passed with `ALL_SCENARIOS=1` after #32. Not test first in the strict sense, then: the red for S3 and S20 was seen in #26 to #124's `ALL_SCENARIOS=1` runs, not in this session.
  - `PENDING` is now empty: all 19 scenarios are judged by scenariocheck in the one command.
  - A stale `Implements:` note in the river (P6, P8 "in part") and the README's line on `ALL_SCENARIOS` were updated.
  - The final review checked the whole implementation against TEST.md: every transition T1 to T36 except the withdrawn T21 is implemented with its `Implements:` tag and covered by a scenario, T19 and T35 by their mandatory unit tests; the three mandatory fake-hardware unit tests exist; every state ignores what M1 to M3 say it ignores.

  Results: the one command, `cargo test && cargo clippy --all-targets -- -D warnings`, run twice in a row with all 19 scenarios judged (S3 on 10 runs each time); 49 unit tests. S3 matched the alternative where the give-up time ends first on every run so far, which criterion 3 allows ("every run must match one of the outcomes its expected log allows"); T19's other outcome is covered by its unit test, as criterion 1 requires.
- **Where it was wrong:** nothing in the code. The review found the stale `Implements:` note and README line, and that the pending-list machinery (its folder, its "every scenario is pending" branch) is now idle; it stays, since `rust/AGENTS.md` keeps the list as the rule for any scenario that starts failing.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents.
- **Harness fix:** none.
