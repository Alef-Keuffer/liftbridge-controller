# Grilling record: the Ada implementation is SPARK throughout

Held on 2026-12-06 in T3 Code (Claude Code harness, Claude Opus 5.5) by the owner of `ada/`, after the spec freeze. It decides how `ada/` is built, not what the bridge does: no change to a state machine, a property or a scenario. Cite its questions as "Ada SPARK throughout, Q1". The result is [ADR-0014](../adr/0014-ada-implementation-is-spark-throughout.md).

**The problem.** [ADR-0007](../adr/0007-three-implementations-one-owner-each.md) proved only the decision functions, and only free of run-time errors (silver): the threads, queues and fake hardware stayed in full Ada. The owner wants `ada/` to prove as much as GNATprove can.

**Facts checked before deciding.** A research pass (SPARK User's Guide, Ada 2022 RM D.13, GNAT RM, Alire index) and a throwaway program on macOS arm64 (alr 2.1.1, gnat_native 16.1.0, gnatprove 16.2.0, sparklib 16.1.0, aunit 26.0.0):

- SPARK allows tasks and protected objects only under Ravenscar or Jorvik, at library level, with `Partition_Elaboration_Policy (Sequential)`. Jorvik keeps `No_Task_Termination` and `No_Select_Statements` (no timed entry call), and allows several entries per protected object, pure barriers such as `Count > 0`, and relative `delay`.
- With library tasks that never end, the main procedure's return waits forever. The SPARK way out is a wrapper around `GNAT.OS_Lib.OS_Exit` with `No_Return` and `Program_Exit` (SPARK UG 5.2.8); the main procedure needs `No_Return, Program_Exit` too.
- `Ada.Text_IO` is SPARK-annotated (abstract state `File_System`); `Name_Error`, `Use_Error` and `End_Error` are not modelled. `Ada.Real_Time.Clock` is a volatile function: read it into a constant before passing it on. `Ada.Real_Time.Timing_Events` is not SPARK.
- On native GNAT, Jorvik compiles, binds, runs and is enforced; a two-task program with a protected bounded queue ended with status 0 through `OS_Exit`. GNATprove at `--level=2 --checks-as-errors=on --warnings=error` proved it, including the ceiling priority protocol and the tasks' nontermination, once the `Next + Period` overflow was handled.
- SPARKlib 16.1.0 resolves only when pinned (`alr with sparklib=16.1.0`); a formal vector with Pre/Post proved. AUnit builds and runs under Jorvik. `alr gnatprove` is a built-in alias. `alr test` runs the `[[actions]]` of type `test` in `alire.toml`, through nested `alr exec` because the toolchain is not on their PATH; a failing AUnit test fails it only with `AUnit.Run.Test_Runner_With_Status`.

Which properties fit one component (SPEC.md section 2.2 against `model/LiftBridge.tla`): P9, P12, P13 and P14 are invariants of one controller (road: P9, P12, P14; river: P13; span: P12), the road hardware has `Inv_Phys_P14`, and P11 has a local part (an alarm only on a timeout while moving). P1–P3 need several components. P4–P6 and P8 are bounded responses.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | SPARK everywhere, file I/O included. Only the boundary bodies that open files, end the process and start a run are `SPARK_Mode => Off`, behind SPARK specs; the AUnit tests are not SPARK. | ADR-0014, Scope |
| Q2, Q7 | Gold everywhere. The six decision functions (three controllers, three hardware devices), the queue, the log format and the timing are gold in their first ticket. | Rejected: silver for the scenario reader and the environment. Their contracts restate TEST.md's driver rules, which tracecheck checks end to end, but the owner chose gold everywhere (Q12 phases it) |
| Q3 | `pragma Profile (Jorvik)`. | The only way to put the tasks in SPARK; Jorvik over Ravenscar for several entries per protected object |
| Q4, Q8 | SPARKlib is used. The teachers left libraries to the team's judgment, so AGENTS.md's rule becomes "unless an ADR records the choice"; ADR-0014 records SPARKlib. The rule binds Rust and Java too: Luís Arruda and Diogo Ferreira approve it in the pull request's review. | AGENTS.md, Forbidden |
| Q5 | A new ADR-0014; ADR-0007's Ada row and its "full Ada" sentence say they are amended by it. | Rejected: superseding all of ADR-0007, which also decides the Rust and Java rows |
| Q6 | GNATprove proves the whole project, and any unproved check or warning fails the one command and CI. TEST.md section 3.2 changes to match (ticket 1). | |
| Q9 | Each ghost invariant is named after its TLA+ invariant (`Inv_P9_Structure`, `Inv_P12`, `Inv_P13`, `Inv_P14`, `Inv_Phys_P14`, `Inv_Timers`), with `Implements:` and the model's line, so the review matches code and model by name. | |
| Q10 | Each task polls every `POLL`: `delay until`, non-blocking `Try_Receive`, timer, stop flag; a sender retries `Try_Send` every `POLL`. ADR-0014 says this is how the blocking inbox with a timeout is met under Jorvik. | Rejected: a blocking `Receive` entry opened by an extra timer task per controller (three more tasks, which poll anyway) |
| Q11a | SPEC.md section 3.4 (`Bridge` and `RunContext` rows) and TEST.md (`POLL` row) say `stop()` joins the threads, which Jorvik forbids. An oracle ticket restates it as the guarantee: `stop()` sets the stop flag and returns once every thread has acknowledged it; after that no thread sends, receives or logs; a thread may end or wait forever. Rust and Java still meet it with a join. | Freeze bar: an ambiguity that blocks an implementation. Not a state machine change, so no TLC run. Rejected: reinterpreting "join" in ADR-0014 alone, which leaves the code disagreeing with SPEC.md |
| Q11b | One process per run. The bridge executable runs one scenario file for one run, with the test driver on the main task; after `stop()` the process ends through `OS_Exit`. An AUnit executable starts each run, then scenariocheck checks `ada/target/scenarios/`. | Rejected: parking and restarting the tasks in one process (a reset protocol, and no fresh state per run) |
| Q12 | The scenario reader and the environment reach silver in their first tickets, so every scenario runs early, and gold in later tickets. | |
| Q13 | One Alire crate, `ada/`, with `gnat.adc` (Jorvik, sequential elaboration) for every project, the tests included: `bridge.gpr` and `tests/tests.gpr`. | Switching between a Jorvik and a plain project rebuilds AUnit each time |
| Q14 | `--level=2` by default; a unit raises its own level in `Proof_Switches` only with a reason. If CI timeouts make proofs flaky, add `--steps`. | Every level checks the same conditions with the same provers; a higher level only searches longer, so it can turn a timeout into a proof but never strengthens one |
| Q15 | No `pragma Annotate (GNATprove, ...)` justification in `ada/`; a contract proves the check (a bound on the run's length for `Next + POLL`). The boundary bodies of Q1 are the only exceptions, listed in `ada/AGENTS.md`; another needs an ADR. | |
| Q16 | The tickets are cut in a separate session (`/to-tickets`), from the draft below. | |

## Draft tickets (for the ticketing session to take or change)

| # | Role | Ticket | Blocked by |
| :- | :- | :- | :- |
| 1 | oracles | SPEC.md section 3.4 and TEST.md: the stop guarantee of Q11a. TEST.md section 3.2, `ada/` row: `alr test`, whose test actions build, run the AUnit executable (unit tests and every run), run `alr gnatprove --mode=all --level=2 --checks-as-errors=on --warnings=error`, and run scenariocheck last | none |
| 2 | test driver | Crate skeleton: Alire pins, `gnat.adc`, `ada/AGENTS.md` (architecture, boundary bodies, forbidden constructs, the one command), CI job, `Test_Runner_With_Status`, messages (gold: printed form equals SPEC.md's table), timing (gold: scaling, run bound) | none |
| 3 | test driver | Bounded queue (gold: FIFO and bound against a SPARKlib functional sequence), run context (log, clock, stop flag, acknowledgement count), `Bridge.start` and `stop`, the `OS_Exit` boundary, idle tasks | 2 |
| 4 | test driver | Fake hardware, road, river and span: gold decision functions (`Inv_Phys_P14`) and their tasks; the three hardware unit tests of TEST.md, criterion 1 | 3 |
| 5 | test driver | Scenario reader and environment (silver), actual log writer, launcher per file and run, scenariocheck step; every scenario fails in tracecheck, not in the reader | 3, 4 |
| 6 | controller | Road decision function, gold: `Contract_Cases` per transition, `Inv_P9_Structure`, `Inv_P12`, `Inv_P14`, `Inv_Timers`; one AUnit test per transition | 2 |
| 7 | controller | River decision function, gold: `Inv_P13`, `Inv_Timers`; the unit tests for `T19` and `T35` that TEST.md, criterion 1, requires | 2 |
| 8 | controller | Span decision function, gold: `Inv_P12`, `Inv_Timers` | 2 |
| 9 | controller | Controller tasks (poll every `POLL`, timer, stop acknowledgement); S1 passes | 3, 6, 7, 8 |
| 10a–c | controller | Give-up: S2, S3 (10 runs), S8. Contention: S5, S7, S9–S11, S16, S17, S20, S21. Faults: S12–S15, S18, S19 | 5, 9 |
| 11 | test driver | Scenario reader raised to gold | 5 |
| 12 | test driver | Environment raised to gold | 5 |
| 13 | review | TEST.md criterion 4: the contracts against SPEC.md section 3.3 and `model/LiftBridge.tla`, and the ghost invariants against the TLA+ ones by name; by a session that wrote none of them | 10a–c |

Tickets 1 and 2 can start at once; after 2, tickets 3, 6, 7 and 8 run in parallel. The Rust tickets `#25`–`#32` predate the freeze (S4 and S6 withdrawn, ADR-0008's shared checker) and are no template for these.
