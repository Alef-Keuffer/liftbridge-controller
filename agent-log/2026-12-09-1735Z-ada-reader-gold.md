# Raised the Ada scenario reader from silver to gold (#189)

- **Who:** Alef Keuffer (`Alef-Keuffer`), test driver
- **Tools:** Claude Code (Claude Opus 5.5); `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** `#189`: gold contracts for `Scenario_Reader` (`Parse_Line`, `Read_File`, `Scaled_Hardware`), as ADR-0014 requires
- **Context given:** issue `#189`, `AGENTS.md`, `ada/AGENTS.md`, TEST.md section 3.1, `docs/adr/0014-ada-implementation-is-spark-throughout.md`, `ada/src/driver/scenario_reader.ads`/`.adb`, `ada/src/system/timing.ads`, `ada/src/system/bounded_queue.ads` (SPARKlib ghost pattern)
- **Prompt (summary):** `/implement #189 as test driver`.
- **Outcome:** Accepted. Nothing copied from the airlock. `scenario_reader.ads` now states the syntax and the effect of each TEST.md section 3.1 directive:
  - `Classify (Line) return Parsed_Line` recognizes the directive; its `Post` (`Is_Parse_Of`) ties each kind to the text of the line: the code before `#`, the first `=`, the trimmed name and value (`Is_Trimmed`), the words (`Is_Words`), each keyword (`Word_Is`) and each number (`Is_Decimal`, via a saturated ghost `Digits_Value`). Blank is exactly "only spaces before `#`"; a malformed line has code.
  - `Parse_Line` has one `Contract_Cases` case per directive (`car_cross`, `boat_enter`, `boat_pass`, `barrier_travel`, `span_travel`, `stuck = barriers`, `stuck = span`, `car`, `boat`, `boat … turns back`), one for comments and blank lines, one for a car or boat beyond `Max_Cars`/`Max_Boats`, and one for malformed lines (`OK = False`, scenario unchanged). Each carries `Implements:` with its directive. `Apply`, `With_Car` and `With_Boat` give the same effects as functions.
  - `Read_File` records each accepted line in a ghost SPARKlib `Infinite_Sequences` (`Lines_Read`, `Ghost => SPARKlib_Full`); its `Post` says that on success the scenario is `Apply_All (Lines_Read, Length)`: `Default_Scenario` with every line applied in file order. `Lemma_Apply_All_Prefix` proves the fold depends only on its prefix.
  - `Scaled_Hardware`'s `Post` says each travel time is `max (1, time / speed)`, equal to `Timing.Scale_Ms`, and the stuck movements are copied.
  - The body was restructured: `Classify_Parameter` and `Classify_Traffic` return a `Parsed_Line` instead of writing the scenario, and `Parse_Line` is `OK := Accepts; Data := Apply`. Accepted and rejected lines are the same as before; all helpers are `Always_Terminates` with loop variants.
  - Limits: the contracts prove that an accepted line means what TEST.md section 3.1 says, and that a blank line is exactly a blank line; they do not prove the converse, that every well-formed directive is accepted (that stays with the unit tests). `Lines_Read` is filled by `Read_File` itself, since `File_IO_Boundary` has no model of the file's contents.
  - Two AUnit tests added (`Test_Classify_Directives`, `Test_Full_Scenario_Rejects_Car`). `alr test` passes: 33 unit tests, every scenario `ok` in `scenariocheck`, and GNATprove proves all 2517 checks of `ada/`. Zero `pragma Annotate` and zero `pragma Assume`; level 2, no per-unit bump.
- **Where it was wrong:** It first wrote `Line'First - 1` for a null `Line`, whose bounds need not be `Positive`, and called procedures from the function `Classify` without proving they terminate. A `--proof-warnings` run found no vacuous reader proof.
- **Caught by:** GNATprove, on the first run.
- **Harness fix:** None.
