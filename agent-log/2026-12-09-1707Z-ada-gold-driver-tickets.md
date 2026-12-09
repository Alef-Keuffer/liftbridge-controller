# Found the missing gold follow-up for the Ada test driver and ticketed it (#189–#191)

- **Who:** Alef Keuffer (`Alef-Keuffer`), no bridge role (planning only)
- **Tools:** Claude Code (Claude Opus 5.5); no skills invoked
- **Goal:** Prepare for the oral discussion; check whether #135 (Ada/SPARK implementation) can be closed
- **Context given:** `docs/assignment/brief.md` (evaluation weights), `docs/adr/0014-ada-implementation-is-spark-throughout.md`, issues `#135` and `#138` and their sub-issues, `ada/src/driver/*.ads`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`
- **Prompt (summary):** Suggest how to prepare for the defense; then check whether any ticket takes the Ada test driver from silver to gold, and ticket the gap.
- **Outcome:** Corrected, then accepted. All 12 sub-issues of `#135` are closed and CI is green on `main`, but ADR-0014 promises gold for the scenario reader and the environment "in later tickets", and `#138` deferred them to follow-ups that were never opened: `environment.ads` and `scenario_reader.ads` have no `Post` or `Contract_Cases`. The student chose to open the follow-up rather than amend the ADR, against the follow-up ticket bar (no failing test or broken property), because ADR-0014 commits to gold everywhere. A first single ticket was split, at the student's question, into three `test driver` sub-issues of `#135`, all `ready-for-agent`:
  - `#189`: gold contracts for `Scenario_Reader` (`Parse_Line`, `Read_File`, `Scaled_Hardware`).
  - `#190`: refactor `Environment.Run` so its decisions live in a pure step function, still silver, same logs.
  - `#191`: gold `Contract_Cases` and ghost invariants on that step function, blocked by `#190`.
  - `Log_Writer` and `Bridge_Main` stay at silver, as ADR-0014 asks gold only for the reader and the environment. `#135` stays open until these close. No code, spec or scenario was edited.
- **Where it was wrong:** It first said `#135` was unfinished because the issue was open, without checking its sub-issues. It then bundled the reader and the environment, refactor and proof, into one ticket.
- **Caught by:** The student, who pointed out the closed sub-issues and asked whether one ticket was right.
- **Harness fix:** None.
