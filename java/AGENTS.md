# Project rules for AI agents: Java implementation

Read [../AGENTS.md](../AGENTS.md) first: the rules for any language. This file adds the Java rules.

- **Owner:** Diogo Ferreira (`diogo-febra-ferreira`), holding the **test driver** and **controller** roles for `java/` ([ADR-0007](../docs/adr/0007-three-implementations-one-owner-each.md)).
- **One command (`TEST.md`, section 3.2):** run `mvn verify` from `java/`. It compiles with Java 21 (`-Xlint:all -Werror`), runs JUnit 5 (unit tests and, from Ticket J-2 onward, the system test invoking `../scenariocheck/scenariocheck.py`), and runs SpotBugs at threshold `Low` (`effort=Max`, `includeTests=true`, `failOnError=true`).

## Architecture (`SPEC.md`, section 3.4)

Package `liftbridge`, Java 21, Maven (`java/pom.xml`). Every module keeps the acyclic dependency graph of `SPEC.md`, Figure 7:

- `src/main/java/liftbridge/Messages.java`: every message and log entry of `SPEC.md`, section 3.1, as immutable enums, sealed interfaces, and records. `format()` matches the 42 log strings verbatim; `isReceivedCopy()` identifies inter-controller received copies. Depends on nothing else. Handle messages with exhaustive `switch` pattern matching (no `default`).
- `src/main/java/liftbridge/Timing.java`: named required times of `SPEC.md`, section 2.2, immutable `Timing` record (`Timing.SPEC`), and `faster(long speed)` scaling.
- `src/main/java/liftbridge/RunContext.java`: monotonic clock (`System.nanoTime()`), locked event log (`synchronized`, reading the clock inside the lock), atomic stop flag, bounded queue helpers (`QUEUE = 16`, `POLL_MS = 2`), single-timer deadline helper, and dedicated OS thread helpers. Nothing else is shared between threads.
- `src/main/java/liftbridge/RoadController.java`, `RiverController.java`, `SpanController.java`: one active object per controller (M1–M3). `onInput(state, input, timing)` only decides (pure function); `run(...)` is the component's dedicated OS thread and executes the decided outputs.
- `src/main/java/liftbridge/RoadHardware.java`, `RiverHardware.java`, `SpanHardware.java`: fake hardware threads behind the same bounded inboxes that real device drivers would use. Barrier and span movements are nanosecond due times (never blocking `Thread.sleep`), and `Alarm` is warning-only.
- `src/main/java/liftbridge/Bridge.java`: system wiring (`Bridge.start`, environment endpoints, `Bridge.stop`). Creates the 8 bounded `ArrayBlockingQueue<>(RunContext.QUEUE)` queues (6 inboxes + 2 reply queues) and starts/joins the 6 dedicated OS threads. Knows nothing of scenarios.
- `src/test/java/liftbridge/`: deterministic unit tests (`MessagesTest`, `TimingTest`, `HardwareTest`, plus controller and scenario tests in later tickets) and the single-thread test driver (`Scenario`, `ScenarioRunner`, `BridgeTest` in Ticket J-2).

## Pending Scenarios & Test-First Workflow (Temporary until J-9)

While the controller state machines are being implemented incrementally across Tickets J-4 through J-9, `BridgeTest` maintains a temporary `PENDING` set of not-yet-implemented scenarios so every PR in the stack stays green on `mvn verify`:

- Run `mvn verify` to verify all unit tests and all non-pending scenarios via `scenariocheck`.
- Run `mvn test -DallScenarios=true` (or `ALL_SCENARIOS=1 mvn test`) to judge every scenario file regardless of `PENDING`.
- For each controller ticket, remove the ticket's target scenario(s) from `PENDING` first and confirm they fail in `scenariocheck` for the right reason before implementing the transitions. Ticket J-9 removes `PENDING` completely.

### Commits & Stacked PRs
- **One branch per issue, all PRs stacked:** every Java ticket (`J-1`–`J-9`) lives on its own branch stacked linearly via `gh stack` (`docs/agents/stacked-prs.md`).
- **Small incremental commits preferred:** commit each logical step as you go (config, module, test, refactor, review fix, `agent-log/` entry), even if later commits on the same branch change or refactor earlier content. Do not add agent co-author commit trailers.

### Forbidden in `java/`
- **No virtual threads, `ExecutorService`, or async tasks:** use dedicated OS threads (`new Thread(runnable, name)`), as required by `docs/assignment/brief.md` §4.
- **No unbounded queues:** every queue is `new ArrayBlockingQueue<>(RunContext.QUEUE)` with `QUEUE = 16` (`C1`). Never use `LinkedBlockingQueue` or `ConcurrentLinkedQueue`.
- **No shared mutable state** outside `RunContext` and the 8 bounded queues (`C1`, `D1`).
- **No I/O, threads, sleeping, or clock reads** inside `RoadController.onInput`, `RiverController.onInput`, or `SpanController.onInput` (`D5`).
- **No `null` as a message** (`ArrayBlockingQueue` rejects `null` anyway; use `Optional` or explicit enums/records for state/returns).
- **No caught-and-ignored exceptions** (including `InterruptedException`: restore `Thread.currentThread().interrupt()` and exit cleanly if stopped, or fail the run).
- **No external libraries** beyond the Java 21 standard library and JUnit 5 (`C3`).
- **No safety checker in Java** (`ADR-0008`): `BridgeTest` invokes `../scenariocheck/scenariocheck.py`, which runs both `tracecheck` and `safetycheck`.

### Pitfalls Learned from Spec & Rust Review (Avoid Repeating!)
1. **Clock monotonicity & log ordering (`SPEC.md` §3.4):** Always read `System.nanoTime()` **inside** the `synchronized` block in `RunContext.log(...)`. Never use `System.currentTimeMillis()`.
2. **Timer ordering (`TEST.md` §3.4):** Always log `Out(..., StartTimer(ms))` **before** setting the deadline (`System.nanoTime() + ms * 1_000_000L`) so no timer ever fires earlier than an `after` bound.
3. **Sub-millisecond hardware due times:** Store barrier and span travel due times in nanoseconds (`System.nanoTime() + travelMs * 1_000_000L`), not truncated milliseconds, so confirmations never arrive 1 ms early.
4. **Integer timestamp scaling (`TEST.md` §3.4):** Compute `bridgeMs = (elapsedFine * speed) / FINE_PER_MS` using `long` arithmetic (multiply first, then integer-divide truncating toward zero; never round, never pre-truncate to real ms). Scenario times not divisible by `speed` use integer division (`time / speed`), never throwing.
5. **Drain ALL replies before EVERY action (`TEST.md` §3.1):** In `ScenarioRunner`, loop draining both road and river reply queues until *both* are empty before firing any scheduled/planned action, so a reply arriving on one side while processing the other is never missed.
6. **`QUIET_TIME` tracking:** Any environment action sent as a reaction to a reply (e.g., `Enter` on `Green`, `TurnBack` after `Stopped`) counts as an environment action and must update `lastEnvAction` for `QUIET_TIME`.
7. **Stale actual logs:** Always delete and recreate `target/scenarios/` (and `target/scenarios-pending/`, `target/scenarios-judged/` while `PENDING` exists) at the start of `BridgeTest.everyScenarioFile()`, because `scenariocheck` fails on any stray `*.actual.txt` with no matching expected log.
8. **SpotBugs at `Low` threshold (`mvn verify`):**
   - Prefer immutable `record`s, `enum`s, sealed interfaces, and `List.copyOf(...)` to avoid `EI_EXPOSE_REP` / `EI_EXPOSE_REP2` defensive-copy findings.
   - Always specify `StandardCharsets.UTF_8` for file I/O and subprocess stream reading (`DM_DEFAULT_ENCODING`).
   - Never start threads inside a constructor (`SC_START_IN_CTOR`); start them in `Bridge.start(...)`.
   - Always inspect the boolean return value of `BlockingQueue.offer(...)` (`RV_RETURN_VALUE_IGNORED`).
9. **Watch for airlock two-door assumptions (`AGENTS.md`):** If referencing `reference/airlock/java/`, remember the lift bridge is asymmetric (road holds span at rest, `Revoke` protocol, two distinct traffic types, reply queues for cars/boats, and no in-language safety checker). Log every copied/adapted piece in the session's `agent-log/` entry.
