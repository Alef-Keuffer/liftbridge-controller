# Lift bridge controller in Rust

The Rust implementation of the lift bridge controller. The specification, the test plan and the scenarios are one level up and shared with the other implementations: start with [../README.md](../README.md), [../SPEC.md](../SPEC.md) and [../TEST.md](../TEST.md).

## Run it

Rust stable (1.81 or later). The tests run the provided checker, `../tracecheck/tracecheck.py`: they need Python 3.8 or later, as `python3` (or set `PYTHON`).

```
cargo test                   # every check: the system test runs every scenario on real threads;
                             # each scenario's actual log goes to target/scenarios/
cargo clippy --all-targets   # must report no warnings
```

## Where things are

| Part | File |
|---|---|
| Components: decisions (`on_input`) and threads (`run`) | [src/road_controller.rs](src/road_controller.rs), [src/river_controller.rs](src/river_controller.rs), [src/span_controller.rs](src/span_controller.rs) |
| Messages, log entries | [src/messages.rs](src/messages.rs) |
| Required times, and the controllers' times | [src/timing.rs](src/timing.rs) |
| The system: starts and stops the controllers and the fake hardware (the communication diagram in code) | [src/bridge.rs](src/bridge.rs) |
| Fake hardware of the road, the river and the span | [src/road_hardware.rs](src/road_hardware.rs), [src/river_hardware.rs](src/river_hardware.rs), [src/span_hardware.rs](src/span_hardware.rs) |
| Run context: clock, event log, stop flag; queue, timer and thread helpers | [src/run_context.rs](src/run_context.rs) |
| System test: every scenario file against its expected log | [tests/bridge_test.rs](tests/bridge_test.rs) |
| The test driver: scenarios (cars, boats, times), their file format, and running them | [tests/scenario_runner/mod.rs](tests/scenario_runner/mod.rs) |
| Agent context (Rust part) | [AGENTS.md](AGENTS.md) |

`src/` is the system (with fake hardware), and `tests/` is everything that plays and judges it: the test driver, with the cars and boats, and the test. Channels are bounded (`sync_channel`), and the code uses only the standard library.
