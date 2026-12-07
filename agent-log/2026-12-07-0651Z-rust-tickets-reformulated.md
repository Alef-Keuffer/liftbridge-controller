# Reformulate the Rust tickets for the frozen spec

- **Who:** Luís Arruda, no bridge role (planning the Rust tickets; no code written, `rust/` not opened in this session)
- **Tools:** Claude Code (Claude Opus 5.5), no skill
- **Goal:** Bring the Rust tickets (#24 to #32) in line with SPEC.md and TEST.md as frozen by ADR-0012, and review the ground before the implementation starts.
- **Context given:** the 114 commits merged since 2026-12-03, ADR-0008 to ADR-0014, SPEC.md (sections 2.2, 2.4, 3.1, 3.3, 3.4), TEST.md (sections 1 to 3), the scenario files and expected logs, the open issues and pull requests.
- **Prompt (summary):** read the repository and its new commits, say whether the Rust issues need reformulating, reformulate everything needed to start the Rust implementation, with pull requests to `main`, and review the work once more before the implementation.
- **Outcome:** accepted. On GitHub:
  - #24 rewritten: 19 scenarios, no safety check in Rust (ADR-0008), one pull request to `main` per ticket, `main` kept green by a pending list of scenarios not yet implemented.
  - #25 rewritten as the skeleton for the frozen spec (PR #33 to be reworked): the new messages, times, run context, eight queues, fake hardware, test driver rules of TEST.md section 3.1, 10 run files, and scenariocheck as the last step of the one test.
  - #26, #28, #29, #30, #31, #32 rewritten with the current transitions (T1 to T36, T21 withdrawn) and scenarios (S4, S6 withdrawn; S16 to S21 added); T19 and T35 get the mandatory unit tests of TEST.md criterion 1.
  - #27 closed as not planned (ADR-0008).
  - #124 created: faults (S12 to S15, S18, S19; T26 to T29), a sub-issue of #24.
  - Dependencies: #25 → #26 → #29 and #31; #29 → #32; #32 → #124; #29, #31, #32 → #30; #25 → #28.

  Review before the implementation: the safetycheck, scenariocheck and finishsession tests pass, CI on `main` is green, tracecheck reads every expected log, and S1's expected log matches M1 to M3 transition by transition. Every transition and every scenario is in exactly one ticket. Three pitfalls were written into #25: stale actual logs (such as S4's) make scenariocheck fail, so the test clears the folder first; cargo does not order tests, so scenariocheck runs at the end of the one test that runs the scenarios; and pull requests to `main` with scenarios still unimplemented would turn `main` red, hence the pending list.
