# Specify faults: movement timeouts, Fault states and the alarm

- **Who:** Alef Keuffer, oracles role (spec and scenarios only; no code exists, none was opened)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #10: a component that commanded a movement and saw no confirmation in time faults safely (ADR-0003; grilling record, Q8).
- **Context given:** the issue, GLOSSARY.md, SPEC.md, TEST.md, the scenarios S1 to S11 and their expected logs, both grilling records, ADRs 0001 to 0006, `tracecheck/README.md`, the previous agent-log entries, and the airlock's SPEC.md (E1, P3, M1, D7), TEST.md (S2, S3, the `stuck` item) and its `s2_stuck_closing` and `s3_stuck_opening` scenarios. No implementation folder was opened, the airlock's included.
- **Prompt (summary):** `/implement #10`: name the movement timeouts, specify the fault (latched, alarm, span kept, no reset), say which faults stop each bounded response, and write the fault scenarios with their expected logs.
- **Outcome:** accepted by the review sub-agents after fixes. It is waiting for the oracles' owner to approve it in the pull request. Changes to [SPEC.md](../SPEC.md):
  - The timeouts are the times of AS5: `BARRIER_TIME` for the barriers and `SPAN_TIME` for the span, from each command to its confirmation (D19). AS5 now says "in less than".
  - New exception flows E2 (the barriers stuck) and E3 (the span stuck).
  - New properties P11 (robustness: a movement not confirmed in time raises the alarm then, and only then) and P12 (safety: after its alarm, a controller sends nothing more).
  - P4, P5, P6 and P8 name the alarms under which they no longer hold. P9 no longer relies on AS5: a slower movement is a fault, after which the road does not reopen.
  - Message table: `Alarm` from the road and from the span controller, and the span controller's timer. Figure 2 and Figure 3 updated; the protocol gains a **Fault** bullet.
  - M1: T21 and T7 start the barriers' timer, T4, T5 and T8 stop it, and the new state `Fault` is reached by T26 and T27. M3: T14 and T16 start the span's timer, T15 and T17 stop it, and `Fault` is reached by T28 and T29. The "cannot happen" sentences, the limitation paragraph and D14's example now agree with the `Fault` states.
  - D19 added.

  In [TEST.md](../TEST.md): the `stuck` item (movements counted from the start of the run, both ways alike), the limitation that only a stuck movement is simulated, rows S12 to S15, and the transition id ranges.

  Scenarios:
  - S1 to S11 gain the road's and the span controller's movement timers (`StartTimer(5000)`, `StartTimer(20000)`, `StopTimer`), inserted by a script after each movement and each confirmation. S1's Verifies line gains P11 and D19.
  - New: [S12](../scenarios/s12_barriers_stuck_down.expected.txt), the barriers stuck going down, with a car that leaves the span after the fault (T26); [S13](../scenarios/s13_barriers_stuck_up.expected.txt), the barriers stuck going up, with a second boat whose `Revoke` the road ignores (T27); [S14](../scenarios/s14_span_stuck_raising.expected.txt), the span stuck rising (T28); [S15](../scenarios/s15_span_stuck_lowering.expected.txt), the span stuck lowering, with a second boat whose `Request` the span controller ignores (T29).

  tracecheck accepts hand-timed logs of S1 and S12 to S15. It rejects an S12 log whose alarm comes 4 s after the barriers' timer starts, and an S14 log with a message from the span controller after its alarm. These scratch files were not committed.

  Copied from the airlock and adapted: the `stuck = <device> <n>` scenario item (its doors became `barriers` and `span`), the `Fault` state reached on a movement's `Timeout` with the action `Alarm`, the `Alarm` message row, and the robustness kind of its P3 as P11. Two-door assumption removed: the airlock's doors each time their own movements, and both can fault alike; here only the road controller (barriers) and the span controller (span) move anything, the river controller never faults, and a fault on either side has different effects (E2, E3). The airlock's separate timeout (`MOVE_TIMEOUT`, above `TRAVEL`) was not copied: AS5's times are already a working device's worst case (D19).
- **Where it was wrong:**
  - P11 first said a movement with no confirmation "after" its command raises the alarm, which a late confirmation, logged and ignored, would contradict.
  - The Verifies lines of S13 and S15 left out P4, which their bounds check; S14 bounded the barriers' confirmation less than S13 and S15 did.
  - D19 first cited only the grilling record, which does not decide that the timeouts equal AS5's times.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents, both axes. The spec sub-agent worked out S12 to S15 independently from SPEC.md and TEST.md and found them identical.
- **Harness fix:** none.
