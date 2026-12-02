# Project rules for AI agents: Rust version

Read `../AGENTS.md` first: the rules for any language. This file adds the Rust ones. Owner: Luís Arruda, as controller and test driver of this implementation; each agent session still works for one role only, and says which in its log entry.

## Architecture

- `src/road_controller.rs`, `src/river_controller.rs` and `src/span_controller.rs`: one component each. `on_input` only decides (state machines M1, M2 and M3 of SPEC.md, section 3.3); `run` is the component's thread and does what was decided, timers included (D15). Each transition carries `Implements: Tn`.
- `src/messages.rs`: every message and log entry, named as in SPEC.md's table of the messages; `Entry`'s `Display` is the log text of the expected logs. It uses no other module, and the components depend on each other only through it.
- `src/timing.rs`: the required times of SPEC.md, section 2.2, by name and value, and `Timing`, the controllers' times, given when the bridge starts (D9).
- `src/bridge.rs`: the system. `Bridge::start` creates the inboxes and starts the threads of the three controllers and of the road, river and span hardware; `stop` ends them. It knows nothing of the scenario.
- `src/road_hardware.rs`, `src/river_hardware.rs`, `src/span_hardware.rs`: fake hardware, one thread each. Part of the system, in place of the real devices' software (D4).
- `src/run_context.rs`: clock, event log (in a `Mutex`) and stop flag (atomic), and the helpers for queues, the one timer per controller, and threads. Nothing else is shared.
- `tests/bridge_test.rs`: the system test, which runs every scenario file and has `../tracecheck/tracecheck.py` compare the actual log with the expected log. Do not reimplement that comparison. Still to come: the safety properties checked over each whole log (issue #27), and 10 runs of each scenario with alternatives (issue #30).
- `tests/scenario_runner/mod.rs`: the test driver. A `Scenario` (cars, boats, times) and its file format (TEST.md, section 3.1), and `run`, which starts the bridge, plays the cars and boats on the calling thread, and stops the bridge. Environment, not system: it talks only to the fake hardware.

## Conventions

- Run `cargo test` and `cargo clippy --all-targets` before reporting a task as finished.
- The test `every_scenario_file` runs every file in `../scenarios/`.
- Every timing value is a named constant: required times in `src/timing.rs` (SPEC.md), test and fake-hardware values in the test driver and the hardware modules (TEST.md, section 3.4).

## Forbidden

- `unsafe`
- `unwrap()` or `expect()` outside tests
- shared state between components other than `RunContext` (send a message instead)
- unbounded queues (use `sync_channel`, not `channel`)
- any crate: this project uses the standard library only
