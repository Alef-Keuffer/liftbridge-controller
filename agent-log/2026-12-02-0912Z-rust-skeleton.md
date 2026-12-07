# Build the Rust skeleton, with every scenario running and failing

- **Who:** Luís Arruda, test driver role (the crate, the run context, the start function with the controllers' threads, the fake hardware, the test driver and the system test; the decision functions decide nothing yet, which is issue #26, for the controller role)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #25: the minimum test infrastructure of the Rust implementation, so that every scenario runs end to end on real threads and fails in tracecheck for the right reason.
- **Context given:** the issue, AGENTS.md, GLOSSARY.md, SPEC.md (sections 2.2 and 3.1, the state machines), TEST.md (section 3), the scenario files, `tracecheck/README.md`, and the airlock's Rust version (`reference/airlock/rust/`, whole).
- **Prompt (summary):** `/implement #25`.
- **Outcome:** accepted by the review sub-agents after fixes; awaits review in the pull request. A new crate in `rust/`, standard library only:
  - `messages.rs`: every message of SPEC.md's table, and `Entry`, whose text is the log text of the table; `is_received_copy` leaves out the received copies of messages between controllers. A unit test checks the text against the table (D8).
  - `timing.rs`: the required times of SPEC.md section 2.2 by name, the derived ones built as SPEC.md builds them and checked at compile time, and `Timing`, the controllers' times (D9).
  - `run_context.rs`: clock, event log and stop flag; one timer per controller (`next`, D15).
  - The three controllers' threads: they log every message received and sent, and do what was decided, timers included; `on_input` decides nothing yet (#26).
  - Fake road, river and span hardware, each counting the cars or boats it senses (SPEC.md section 3.1, D17).
  - `Bridge::start` and `stop`: one bounded inbox per active object (C1).
  - The test driver: every item of TEST.md section 3.1, the cars and boats played as TEST.md says, `speed` 10, the run ending after `QUIET_TIME`; three unit tests of the scenario-file format.
  - `every_scenario_file`, which runs every scenario through tracecheck.
  - `rust/AGENTS.md` and `rust/README.md`.

  `cargo test`: the 5 unit tests pass; `every_scenario_file` fails, all 11 scenarios in tracecheck, each at the first message a controller must decide (`Out(River, Request)` in all but one, which stops at a later line). `cargo clippy --all-targets`: no warnings.

  Copied from the airlock and adapted (`reference/airlock/rust/` at `51eb571`):
  - `Cargo.toml`, `.gitignore`, and the layout and much of the wording of `README.md` and `AGENTS.md`.
  - `run_context.rs`, almost whole. Added: `last_logged` (the run-end rule), `next` and `deadline_in` (one timer for two controllers), and `send` now takes the run context and panics on a failed send before the end of the run instead of ignoring it.
  - The shape of `door_controller::run` for the three controllers' threads; of `door_hardware::run` (the "send what is due" loop) for the road and span hardware; of `airlock.rs` for `bridge.rs`.
  - The test driver's parser, `run`, `slow`, the action loop, and the system test's `write_actual`, `tracecheck` and scenario listing.

  Two-door assumptions removed: the airlock's `[SyncSender; 2]` and `Door` index, one hardware module for two alike doors, and one kind of user with a route through doors became three different controllers and three different hardware objects, and two kinds of traffic (cars and boats) with their own items and times. Kept on purpose: one `Light` for the road light and the boat signal, both green or red only (C5).
- **Where it was wrong:**
  - `send` ignored a failed send, which AGENTS.md forbids ("a caught and ignored exception in any language"); it came from the airlock unchanged.
  - A scenario with no expected log passed silently, where TEST.md says every scenario has one.
  - Scenario times that are not multiples of the speed were truncated silently.
  - `Implements:` and `Verifies:` lines were missing for C1, D4, D9, D15 and two unit tests.
  - Comments used "driver" for the devices' software (the glossary avoids "driver"), and "channel" for a queue (the glossary's **Channel** is the canal under the span).
  - In `bridge.rs`, the variable names did not say who sends to whom. `Config::DEFAULT` was never used.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents: the Standards axis for `send`, the ids, the wording and the names; the Spec axis for the missing expected log and the truncated times. Not changed, as reported: the Spec axis called the run-end rule stricter than TEST.md, but it is needed (an action's sensor message is logged a moment after it), and is now explained in the code. Left for their issues: the whole-log safety check (#27) and the repeated runs of S3 (#30). A boat that arrives while the boat signal is already green does not pass, as TEST.md words it ("When the boat signal turns green, the first boat waiting passes"); no scenario has one.
- **Harness fix:** `rust/AGENTS.md` names what is still to come (#27, #30).
