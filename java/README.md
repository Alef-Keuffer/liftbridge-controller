# Lift bridge controller in Java

The Java 21 implementation of the lift bridge controller. The specification, the test plan, and the shared scenarios live one level up: start with [../README.md](../README.md), [../SPEC.md](../SPEC.md), and [../TEST.md](../TEST.md).

## Prerequisites

- Java 21 or later
- Maven 3.9 or later
- Python 3.8 or later (used by `../scenariocheck/scenariocheck.py` once the scenario harness is wired in)

## Run it

From `java/`:

```bash
mvn verify                      # compiles with -Xlint:all -Werror, runs JUnit 5, and runs SpotBugs (Low)
mvn test -DallScenarios=true    # runs all scenarios regardless of the temporary PENDING list (from J-2 onward)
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
| Unit tests | [`src/test/java/liftbridge/`](src/test/java/liftbridge/) |
| Java agent rules and plan | [`AGENTS.md`](AGENTS.md), [`implementation-plan.md`](implementation-plan.md) |
