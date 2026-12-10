# Raised the Ada Log_Writer from silver to gold (#200)

- **Who:** Alef Keuffer (`Alef-Keuffer`), test driver
- **Tools:** Claude Code (Claude Opus 5.5); `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** `#200`: gold contracts for `Log_Writer` (`ada/src/driver/log_writer.ad[sb]`), as ADR-0014 requires
- **Context given:** issue `#200`, `AGENTS.md`, `ada/AGENTS.md`, `docs/grilling/2026-12-09-ada-gold-everywhere.md` (Q3, Q4), `ada/src/system/messages.ads` (`Format_Natural`, `Parse_Natural`), `ada/src/system/timing.ads`
- **Prompt (summary):** `/implement #200 as test driver`.
- **Outcome:** Accepted. Nothing copied from the airlock.
  - `Format_Line (E, Speed)`, pure and local to the body, with three `Contract_Cases`: a received copy gives `""` (the received-copy filter, on the pure `Messages.Is_Received_Copy`); a `StartTimer` gives `Format_Message` of the entry with its duration unscaled, then `" # "`, `Format_Bridge_Ms (To_Bridge_Ms (...))`, `" ms"`; any other entry the same without unscaling. `Implements: D8, D9`.
  - `Format_Bridge_Ms` keeps local, gets `Format_Natural`'s postcondition (digits only, no leading zero, `Messages.Parse_Natural (Result) = N`) over 11 digits. `Implements: D9`.
  - A bridge time reaches `Max_Elapsed_Us` = 86_400_000_000 ms, 11 digits, but `Parse_Natural` took 10. The student chose to widen the ghost `Pow10` and `Parse_Natural` to 11 digits; `Format_Natural` itself is not widened. Its proof then timed out at level 2; one `pragma Assert` after its loop brings it back, with no level bump.
  - `Format_Message` gets a `Post` (`'First = 1`, `'Length <= 34`) so that `Format_Line`'s concatenation range checks prove.
  - `Write_Actual_Log` gets `Post => (if Log_Overflowed then not OK)`. SPARK forbids a protected function call in a postcondition (SPARK RM 7.1.3(9)), so `Bridge_Main` reads `Event_Log.Has_Overflowed` after `Bridge.Stop` and passes it in. Proof limit commented at the contract: the file's contents (`Ada.Text_IO` models none), covered by `tracecheck` and `safetycheck` through `scenariocheck`.
  - Behaviour kept: each line is now one `Put_Line` of `Format_Line` instead of four `Put`s, the same bytes.
  - `alr test` passes: 33 unit tests, every scenario `ok` in `scenariocheck`; a forced `alr -n gnatprove -f` proves all 2767 checks of `ada/` (2720 before). Zero `pragma Annotate`, zero `pragma Assume`, level 2.
- **Where it was wrong:** It first put `Has_Overflowed'Old` in the `Post`, which SPARK rejects. A Python string replace with an empty slice duplicated the loop body throughout `log_writer.adb`; the file was restored and rewritten. It first raised `messages.adb` to `--level=3` rather than finding the one `Assert` that suffices.
- **Caught by:** GNATprove, a line count of the edited file, and a forced re-proof at level 2.
- **Harness fix:** None.
