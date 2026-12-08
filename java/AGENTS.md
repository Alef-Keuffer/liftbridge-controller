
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
