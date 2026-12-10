# Project rules for AI agents: Rust version

Read `../AGENTS.md` first: the rules for any language. This file adds the Rust ones. Owner: Luís Arruda, as controller and test driver of this implementation (ADR-0007); each agent session still works for one role only, and says which in its log entry.

## Architecture

The ten modules of SPEC.md, section 3.4, one file each:

- `src/road_controller.rs`, `src/river_controller.rs` and `src/span_controller.rs`: one component each. `on_input` only decides (state machines M1, M2 and M3 of SPEC.md, section 3.3, and `../model/LiftBridge.tla`); `run` is the component's thread and does what was decided, its one timer included (D15), and keeps running, logging and ignoring, in `Fault`. Each transition carries `Implements: Tn`.
- `src/messages.rs`: every message and log entry, named as in SPEC.md's table of the messages, and the replies to the cars and boats; `Entry`'s `Display` is the log text of the expected logs. It uses no other module, and the components depend on each other only through it.
- `src/timing.rs`: the required times of SPEC.md, section 2.2, by name and value, and `Timing`, the controllers' times, given when the bridge starts (D9); `Timing::faster` divides them by `speed`.
- `src/bridge.rs`: the system. `Bridge::start` creates the eight queues (six inboxes, two reply queues) and starts the threads of the three controllers and of the road, river and span hardware; `stop` ends and joins them. It knows nothing of the scenario.
- `src/road_hardware.rs`, `src/river_hardware.rs`, `src/span_hardware.rs`: fake hardware, one thread each, as SPEC.md sections 3.1 and 3.4 say. Part of the system, in place of the real devices' software (D4).
- `src/run_context.rs`: clock (microseconds), event log (in a `Mutex`) and stop flag (atomic), and the helpers for queues, the one timer per controller, and threads. Nothing else is shared.
- `tests/scenario_runner/mod.rs`: the test driver of TEST.md, section 3.1. A `Scenario` (cars, boats, times, `stuck`) and its file format, and `run`, which starts the bridge, plays the cars and boats on the calling thread, and stops the bridge. Environment, not system: it talks only to the fake hardware.
- `tests/bridge_test.rs`: the one system test, `every_scenario_file`. It runs every scenario file (10 runs for one with alternatives) at `SPEED` 20, `RUNS_AT_A_TIME` (4) runs at a time, writes the actual logs, and then runs `../scenariocheck/scenariocheck.py` on them, in the same test so that it comes last. There is no safety check in Rust (ADR-0008): scenariocheck runs tracecheck and safetycheck. Do not reimplement either.

## The pending list

`PENDING` in `tests/bridge_test.rs` names the scenarios the controllers do not pass yet. They still run, and their logs go to `target/scenarios-pending/`; scenariocheck judges only the others, so `main` stays green. A controller ticket removes the scenarios it makes pass, in the same pull request. `ALL_SCENARIOS=1 cargo test` judges every scenario, whatever the list says: use it to see a scenario fail before implementing it (test first).

## Conventions

- The one command, from `rust/`: `cargo test && cargo clippy --all-targets -- -D warnings`. Run it before reporting a task as finished; it takes about a minute.
- Every timing value is a named constant: required times in `src/timing.rs` (SPEC.md), test and fake-hardware values in the test driver and the hardware modules (TEST.md, section 3.4).
- The mandatory unit tests of TEST.md, criterion 1: the fake-hardware checks are in `src/road_hardware.rs` and `src/river_hardware.rs`; T19 and T35 go with the river's decision function.

## Forbidden

- `unsafe`
- `unwrap()` or `expect()` outside tests
- shared state between components other than `RunContext` (send a message instead)
- unbounded queues (use `sync_channel`, not `channel`)
- any crate: this project uses the standard library only
