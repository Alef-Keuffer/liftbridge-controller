# Grilling record: gold everywhere in `ada/`

Held on 2026-12-09 in T3 Code (Claude Code harness, Claude Opus 5.5) by the owner of `ada/`. It decides which units of `ada/` still need gold contracts after #191, and how to split that work into tickets under #135. It applies [ADR-0014](../adr/0014-ada-implementation-is-spark-throughout.md) ("Proof. Gold everywhere.") and changes no decision of it: no ADR, no glossary change, no change to `SPEC.md`, `TEST.md` or `scenarios/`. Cite its questions as "Ada gold everywhere, Q1".

**The problem.** After #189 (scenario reader) and #191 (the environment's step function), every unit that ADR-0014's gold paragraph names is gold. The units around them are silver only, proved free of run-time errors and data races but with no functional contracts: `Log_Writer`, `Run_Context`, the `Bridge` endpoints and `Start`, `Environment.Run`, and `Bridge_Main`. No open ticket covers them.

**Facts checked before deciding** (reading the source at `2190a97`; GNATprove was not run):

- `Log_Writer.Write_Actual_Log` has no `Post`, and `Format_Bridge_Ms` (`ada/src/driver/log_writer.adb`) has only a `Pre`. `Timing.To_Bridge_Ms` and `Timing.Unscale_Timer_Ms` are gold.
- `Ada.Text_IO` models no file contents, so no contract can state what a file holds.
- `Messages.Format_Natural` is gold, through the ghost inverse `Messages.Parse_Natural` on `Long_Long_Integer`, but takes a `Natural`. A bridge time reaches `Max_Elapsed_Us * 1000 / 1000` ≈ 8.64e10 ms, above `Natural'Last`.
- The task loops in `Bridge`'s body already carry the controllers' ghost invariants (`Inv_Timers`, `Inv_P9_Structure`, `Inv_P12`, `Inv_P13`, `Inv_P14`) as loop invariants.
- `Queues` only instantiates `Bounded_Queue`, which is gold.
- `Timing.Speed_Factor` is `1 .. 1000` with `Dynamic_Predicate => 1_000 mod Speed_Factor = 0` (TEST.md section 3.4).
- `docs/agents/triage-labels.md` admits a follow-up only for a broken property, a failing test or a blocking ambiguity.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The tickets are part of #135, citing ADR-0014, like #189–#191; not follow-ups under the triage bar. | #135 asks for `ada/` "proved to gold level … throughout"; a missing proof is unfinished scope, not a new defect. |
| Q2 | Gold everywhere means every SPARK unit, the task and I/O shell included, not only the units ADR-0014 lists. | Rejected: `Log_Writer` only, leaving the shell at silver. |
| Q3 | `Log_Writer`: extract a pure `Format_Line (E, Speed) return String` whose `Contract_Cases` prove it equals `Format_Message (<entry, StartTimer unscaled>) & " # " & Format_Bridge_Ms (To_Bridge_Ms (...)) & " ms"`; `Format_Bridge_Ms` gets `Format_Natural`'s postcondition (digits only, no leading zero, `Parse_Natural (Result) = N`); `Write_Actual_Log`'s `Post` covers `OK` (an overflowed `Event_Log` gives `not OK`); the received-copy filter is a `Contract_Cases` case on a pure predicate. | The file's contents cannot be proved, so the line is. |
| Q4 | `Format_Bridge_Ms` stays local to `Log_Writer` and reuses `Messages.Parse_Natural` as its ghost inverse. | Rejected: widening `Messages.Format_Natural` to `Long_Long_Integer`, which reopens a proved gold unit. |
| Q5 | Every ticket: role test driver; zero `pragma Annotate`, zero `pragma Assume`; `--level=2` unless a commented `Proof_Switches` raise; behaviour unchanged; `alr test` passes (19 scenarios, unit tests, `scenariocheck`); an agent-log entry; `ready-for-agent`, assigned to the owner. | Same rules as #191. |
| Q6 | Five tickets: A, B1, B2, C1, C2 (below). | Rejected: three tickets (B and C each one), against "one small task at a time". |
| Q7 | A property SPARK cannot state (file contents, liveness of non-terminating Jorvik tasks, real-time `delay until` behaviour) is recorded once, as a comment at the contract where proof stops, with the reason and the test that covers it (e.g. `--  Not provable in SPARK: file contents; covered by tracecheck`), and listed in the PR body. | Rejected: a "Proof limits" section in `ada/AGENTS.md`, and an ADR-0014 amendment. The warning belongs next to the code it concerns. |
| Q8 | B1 and B2 contracts as listed below. | |
| Q9 | C1 contracts as listed below, stated against TEST.md section 3.4, not against helpers. | First draft accepted any speed in `1 .. 1000` (it let `7` through) and gave `Trim_Line` and the path checks their own contracts; revised. |
| Q10, Q11 | C2 contracts as listed below; `Write_Actual_Log` gets `Pre => all six workers acknowledged stop`. | The `Pre` uses SPEC.md's post-`stop()` silence where it matters: the log is complete and frozen before it is read. |

## The tickets

All five: role **test driver**, part of #135, Q5's rules.

- **A — `Log_Writer`.** Q3 and Q4. Blocked by: none.
- **B1 — `Run_Context`.** `Event_Log` gets public ghost model functions; its `Post`s prove the count stays at or below `Max_Log_Entries`, overflow is sticky, timestamps never decrease, and `Read_Entry (I)` returns the I-th entry appended. `Coordinator`: `Publish_Start` sets started; `Request_Stop` sets stopping; each `Acknowledge_Stop` adds exactly one worker; `Wait_All_Stopped` returns only once all six have acknowledged. Blocked by: none.
- **B2 — `Bridge`.** Each task loop gets a loop invariant: after its own `Acknowledge_Stop`, the task never sends, receives or logs again (SPEC.md's post-`stop()` silence). Each `Try_Send_*`/`Try_Receive_*` gets a `Post` against `Bounded_Queue`'s functional model: `Sent` exactly when the queue was not full, and on success the message appended; a receive takes the queue's first message. `Start` gets `Post => started`. Blocked by: B1.
- **C1 — `Bridge_Main` parsing.** `Parse_Speed` gets `Contract_Cases`: when the trimmed line is all digits and `Parse_Natural (line)` is a `Speed_Factor`, `OK` and `Speed = Parse_Natural (line)`; on every other input, `not OK`. `Trim_Line` gets only what that proof needs; the non-empty path checks get no contract. Blocked by: none.
- **C2 — `Environment.Run` and `Bridge_Main`'s sequence.** `Environment.Run`: #191's ghost invariants hold on every pass of the run loop; `Post`: `OK` exactly when the run ended through `Step`'s `QUIET_TIME` completion case, not through `RUN_LIMIT`. `Write_Actual_Log` gets `Pre => all six workers acknowledged stop` (B1's `Coordinator` model). `Bridge_Main` is `No_Return`: each `Halt` gets a proved `pragma Assert`; `Halt (0)` only when the scenario was read, `Run` returned `OK`, `Stop` acknowledged all six workers and `Write_Actual_Log` returned `OK`; every other path ends in `Halt (1)`. Blocked by: #191, A, B1, B2.

The tickets are filed with `/to-tickets` from this record.
