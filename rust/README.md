# Lift bridge controller in Rust

The Rust implementation of the lift bridge controller. The specification, the test plan and the scenarios are one level up and shared with the other implementations: start with [../README.md](../README.md), [../SPEC.md](../SPEC.md) and [../TEST.md](../TEST.md).

## Run it

Rust stable (1.87 or later). The test runs the shared checking step, `../scenariocheck/scenariocheck.py`: it needs Python 3.8 or later, as `python3` (or set `PYTHON`).

```
cargo test && cargo clippy --all-targets -- -D warnings   # the one command (TEST.md, section 3.2): about a minute
ALL_SCENARIOS=1 cargo test                                 # judges every scenario, whatever the pending list says
```

Each scenario's actual log goes to `target/scenarios/` (or `target/scenarios-pending/` while it is pending).

CI runs the same one command, in the `rust` job of [../.github/workflows/rust.yml](../.github/workflows/rust.yml), on every pull request and every push to `main` that changes `rust/`, `scenarios/`, `scenariocheck/`, `safetycheck/`, `tracecheck/` or that workflow, with the oldest Rust and Python named above. A failing unit test, a failing scenario or a Clippy warning fails it. Every run prints scenariocheck's report (also written to `target/scenariocheck.txt`) and keeps the actual logs as the job's `rust-actual-logs` artifact.

## Where things are

| Part | File |
|---|---|
| Components: decisions (`on_input`) and threads (`run`) | [src/road_controller.rs](src/road_controller.rs), [src/river_controller.rs](src/river_controller.rs), [src/span_controller.rs](src/span_controller.rs) |
| Messages, log entries, replies to cars and boats | [src/messages.rs](src/messages.rs) |
| Required times, and the controllers' times | [src/timing.rs](src/timing.rs) |
| The system: starts and stops the controllers and the fake hardware | [src/bridge.rs](src/bridge.rs) |
| Fake hardware of the road, the river and the span | [src/road_hardware.rs](src/road_hardware.rs), [src/river_hardware.rs](src/river_hardware.rs), [src/span_hardware.rs](src/span_hardware.rs) |
| Run context: clock, event log, stop flag; queue, timer and thread helpers | [src/run_context.rs](src/run_context.rs) |
| The system test, the pending list, and the call to scenariocheck | [tests/bridge_test.rs](tests/bridge_test.rs) |
| The test driver: scenarios, their file format, and running them | [tests/scenario_runner/mod.rs](tests/scenario_runner/mod.rs) |
| Agent context (Rust part) | [AGENTS.md](AGENTS.md) |

`src/` is the system (with fake hardware), and `tests/` is everything that plays and judges it. Queues are bounded (`sync_channel`), and the code uses only the standard library.
