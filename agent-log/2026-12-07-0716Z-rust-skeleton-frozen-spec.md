# Bring the Rust skeleton up to the frozen spec

- **Who:** Luís Arruda, test driver role (the run context, the start function with the controllers' threads, the fake hardware, the test driver and the system test; the decision functions still decide nothing, which is issue #26, for the controller role)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #25 as reformulated on 2026-12-07: rework PR #33 for SPEC.md and TEST.md as frozen by ADR-0012, so that every scenario runs end to end and fails in scenariocheck for the right reason.
- **Context given:** the issue, AGENTS.md, GLOSSARY.md, SPEC.md (sections 2.2, 2.4, 3.1, 3.3, 3.4), TEST.md (sections 1 and 3), ADR-0008 to ADR-0013, the 19 scenario files, `scenariocheck/scenariocheck.py`, and the branch's own code from 2026-12-02.
- **Prompt (summary):** `/implement #25 as test driver`.
- **Outcome:** accepted by the review sub-agents after fixes; awaits review in PR #33. In `rust/`:
  - `messages.rs`: every message of SPEC.md's table with its log text, now with `Alarm` (road and span), `SignalRed`, the span's timer messages, and the replies to cars and boats (`RoadReply`, `RiverReply`); a unit test checks all 42 log texts.
  - `timing.rs`: the required times without the withdrawn ones (clearance time, channel clearance time, next-opening delay); `Timing` holds `BARRIER_TIME`, `SPAN_TIME`, `BOAT_GIVE_UP` and `ROAD_MIN_OPEN` (D19), and `Timing::faster` divides them by `speed`.
  - `run_context.rs`: the log keeps the clock's raw reading in microseconds; `send` waits at most `POLL` per try on a full queue.
  - The three controllers' threads, each with one timer, dispatching every output; `on_input` decides nothing yet (#26).
  - The fake hardware as SPEC.md sections 3.1 and 3.4 say: `Enter` and `Pass` checked against the light and the signal, with replies; `Pass` in one step; `TurnBack`; `SignalRed` after every `Signal(Red)`; movements as due times; the `stuck` movement never confirmed; `Alarm` warning-only, so late confirmations still come. The three mandatory hardware unit tests of TEST.md criterion 1.
  - `bridge.rs`: eight bounded queues (six inboxes, two reply queues), `Stuck`, and `stop()` joining every thread.
  - The test driver of TEST.md section 3.1: one thread, two FIFO in-flight queues, replies drained before every action, the first-boat-waiting rule, planned `Pass` cancelled by `Red` or a turn-back, a turn-back that waits for an in-flight `Pass`, `QUIET_TIME` 40 s, `RUN_LIMIT` 300 s, times converted back as `elapsed_fine * speed / FINE_PER_MS`.
  - `bridge_test.rs`: clears the log folders, runs every scenario (10 runs for one with alternatives, `<name>.run<k>.actual.txt`), then runs scenariocheck on the scenarios not in `PENDING`, in the same test so that it comes last. `PENDING` lists all 19 scenarios; `ALL_SCENARIOS=1` judges them all.
  - `rust/AGENTS.md` and `rust/README.md` rewritten.

  Results: with `ALL_SCENARIOS=1`, all 19 scenarios (S3 on 10 runs) fail in scenariocheck at the first message a controller must decide (`Out(River, Request)`), none in reading its file or on `RUN_LIMIT`, and safetycheck finds no violation; with the committed `PENDING`, `cargo test && cargo clippy --all-targets -- -D warnings` passes, in about 4 minutes.

  Copied from the airlock and adapted (`reference/airlock/rust/` at `51eb571`), as in the 2026-12-02 entry; new since then: nothing more from the airlock. Two-door assumptions: none survived; the reply queues and the two kinds of traffic have no counterpart in the airlock.
- **Where it was wrong:**
  - `handle_replies` applied the road's replies, then the river's, so a road reply read while a river reply was applied waited until after the next action; TEST.md 3.1 says every queued reply is applied first.
  - An action sent on a reply (an `Enter` on `Green`, a turn-back after `Stopped`) did not count as an environment action for `QUIET_TIME`.
  - A scenario time that is not a multiple of `speed` made the run panic, where TEST.md 3.4 says to divide in integer arithmetic.
  - The hardware's due times were in whole real milliseconds, so a confirmation could come up to 1 ms early.
  - `Pass` while green with no boat at the approach replied `Stopped`, against SPEC.md 3.1.
  - Missing `Implements:` lines on the threads, `RunContext` and `send`; unnamed numbers in a test and in `Timing::faster`; "empty" for the channel, which the glossary says to avoid; positional tuples (`road.0`, `span.2`) in `bridge.rs`.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents: the Spec axis for the reply order, the quiet time, the integer division, the due times and `Pass`; the Standards axis for the ids, the numbers, the wording, the tuples and the missing log entry. Not changed, as reported: the fake hardware does not keep the barrier's or the span's position (SPEC.md 3.4 lists it, but nothing reads it); the Rust job in CI is #28; the controller loops and the two "send what is due" loops stay alike, one per active object, as in the airlock.
- **Harness fix:** none.
