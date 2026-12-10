# Lift bridge controller in Java

The Java 21 implementation of the lift bridge controller. The specification, the test plan, and the shared scenarios live one level up: start with [../README.md](../README.md), [../SPEC.md](../SPEC.md), and [../TEST.md](../TEST.md).

## Prerequisites

- Java 21 or later
- Maven 3.9 or later
- Python 3.8 or later as `python3` (or set `PYTHON`), used by `../scenariocheck/scenariocheck.py`

## Run it

From `java/`:

```bash
mvn verify   # compiles with -Xlint:all -Werror, runs JUnit 5 + scenariocheck, and runs SpotBugs (Low)
```

Actual logs are written to `java/target/scenarios/`.

## Watch a simulation in the console

To watch a scenario unfold step by step with a live ASCII lift bridge diagram:

```bash
mvn test-compile
java -cp target/test-classes:target/classes liftbridge.BridgeConsole s1_main
```

Useful options for `BridgeConsole`:

- `--speed <N>` (default `10`, must divide `1000`): e.g. `--speed 5` for slower playback or `--speed 1` for real time
- `--steps-only`: print timestamped step lines without the ASCII lift bridge diagram
- `--verbose`: also show `StartTimer` / `StopTimer` commands and received inter-controller copies
- `--list` / `--all`: list or run every scenario in `../scenarios/`
- `--color` / `--no-color`: force or disable ANSI colors

You can also enable live visual console output during `BridgeTest`:

```bash
mvn test -Dtest=BridgeTest -Dbridge.visual=s1_main   # visualize one scenario during the full test run
mvn test -Dtest=BridgeTest -Dbridge.visual=steps     # compact step narration for every scenario
mvn test -Dtest=BridgeTest -Dbridge.visual=true      # full diagram + steps for every scenario
```

## File map

All 10 language-independent modules of [SPEC.md, section 3.4](../SPEC.md) live in package `liftbridge`:

| Part | File |
|---|---|
| Messages and log entries | [`src/main/java/liftbridge/Messages.java`](src/main/java/liftbridge/Messages.java) |
| Required timing constants and speed scaling | [`src/main/java/liftbridge/Timing.java`](src/main/java/liftbridge/Timing.java) |
| Shared run context (clock, locked trace, stop flag, queue/timer helpers) | [`src/main/java/liftbridge/RunContext.java`](src/main/java/liftbridge/RunContext.java) |
| Road, river, and span controllers (`onInput` + thread `run`) | [`src/main/java/liftbridge/RoadController.java`](src/main/java/liftbridge/RoadController.java), [`src/main/java/liftbridge/RiverController.java`](src/main/java/liftbridge/RiverController.java), [`src/main/java/liftbridge/SpanController.java`](src/main/java/liftbridge/SpanController.java) |
| Fake road, river, and span hardware threads | [`src/main/java/liftbridge/RoadHardware.java`](src/main/java/liftbridge/RoadHardware.java), [`src/main/java/liftbridge/RiverHardware.java`](src/main/java/liftbridge/RiverHardware.java), [`src/main/java/liftbridge/SpanHardware.java`](src/main/java/liftbridge/SpanHardware.java) |
| System wiring (8 bounded queues, 6 OS threads, `stop()`) | [`src/main/java/liftbridge/Bridge.java`](src/main/java/liftbridge/Bridge.java) |
| Unit tests and scenario driver | [`src/test/java/liftbridge/`](src/test/java/liftbridge/) |
| Java agent rules and plan | [`AGENTS.md`](AGENTS.md), [`implementation-plan.md`](implementation-plan.md) |
