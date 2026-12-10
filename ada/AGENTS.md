# Ada/SPARK implementation rules

Read the root `AGENTS.md`, `GLOSSARY.md`, `SPEC.md`, `TEST.md`, and `docs/adr/0014-ada-implementation-is-spark-throughout.md` first. This folder implements the lift bridge in SPARK/Ada 2022 proved by GNATprove throughout under the Jorvik tasking profile.

## Architecture

- **Directory layout.** Sources live in three folders under `src/` (`src/system/`, `src/driver/`, `src/boundaries/`) built by `bridge.gpr`, plus non-SPARK AUnit tests in `tests/src/` built by `tests/tests.gpr`. Package names are flat top-level `Snake_Case` matching `SPEC.md` Figure 7, enforcing its dependency directions (`Messages` depends on nothing; controllers share nothing except `Queues` and `Run_Context`).
- **Task isolation.** All six controller and fake-hardware packages are pure SPARK with zero `task` declarations. All six library-level Jorvik worker tasks live solely in `Bridge`'s body (`src/system/bridge.adb`). Under `Partition_Elaboration_Policy (Sequential)`, they activate before `Bridge_Main` and block on `Run_Context.Coordinator.Wait_Start`. AUnit tests never `with Bridge`.
- **Flat Jorvik priority scheme.** All seven tasks (six worker tasks and `Bridge_Main`) run at `Run_Context.Worker_Priority`; all ten protected objects (eight bounded FIFO queues of capacity `QUEUE >= 16`, `Coordinator`, and `Event_Log`) run at `Run_Context.Protected_Ceiling`, with zero nested protected calls.
- **One process per run.** `bridge_main` runs one scenario run on the main task, receives run parameters over stdin via `File_IO_Boundary`, stops all six workers via `Bridge.Stop` (stop-acknowledgement barrier guaranteeing zero post-stop sends, receives, or log writes), flushes/closes output, and exits via `OS_Exit_Boundary.Halt`.
- **Permitted `SPARK_Mode => Off` boundary bodies (ADR-0014).** Every unit in `bridge.gpr` compiles with `SPARK_Mode => On` via `spark.adc`. Only these three boundary bodies may set `SPARK_Mode => Off`, each behind a SPARK `.ads` spec with explicit `Global` contracts:
  1. `src/boundaries/os_exit_boundary.adb` (process exit via `GNAT.OS_Lib.OS_Exit`)
  2. `src/boundaries/file_io_boundary.adb` (file open/create and line reads wrapping unmodelled `Name_Error` / `Use_Error` / `End_Error`)
  3. `src/boundaries/process_launcher_boundary.adb` (spawning one bridge child process via `GNAT.OS_Lib.Spawn`)
  Adding any fourth `SPARK_Mode => Off` body requires a new ADR.

## Conventions

- **One command.** Run `alr test` (`alr -n -v test` in CI or for verbose output) from `ada/`. Its sequential `[[actions]]` build `bridge.gpr`, build and run `tests/tests.gpr` (`AUnit.Run.Test_Runner_With_Status`), create the proof cache directory, run `alr -n gnatprove`, and (once scenarios run) execute `scenariocheck` on `target/scenarios/` last.
- **Alire and GPR configuration.** Pin exact dependency versions (`gnatprove = "=16.2.0"`, `sparklib = "=16.1.0"`, `aunit = "=26.0.0"`) in `alire.toml`, ignore `alire/` in `.gitignore` (Alire 2.1.1 writes platform-specific binary origins into `alire/alire.lock`; exact `=` pins in `alire.toml` plus `alire-index@stable-1.4.0` lock versions cross-platform), set `[configuration] auto_gpr_with = false`, and keep `project-files = ["bridge.gpr"]` as the sole entry. `gnat.adc` (`Profile (Jorvik)` and `Partition_Elaboration_Policy (Sequential)`) is `Builder.Global_Configuration_Pragmas` in both `bridge.gpr` and `tests/tests.gpr`; `spark.adc` (`SPARK_Mode (On)`) is `Compiler.Local_Configuration_Pragmas` in `bridge.gpr` only.
- **Compiler and proof switches.** Compile with `-gnat2022 -gnatwa -gnatwe -gnata -g` (all warnings are errors). Prove with `--mode=all --level=2 --checks-as-errors=on --warnings=error -U --no-subprojects -j0 --memcached-server=file:<dir>`, `<dir>` from `external ("GNATPROVE_CACHE_DIR")`, defaulting to `$HOME/.cache/gnatprove` and shared by every worktree. The cache switch is tooling, not part of the proof contract: a cached result is the same result. Any per-unit `.adb` `--level` or `--memlimit` bump in `bridge.gpr` requires a justifying comment; add `--steps=<N>` only if CI timeouts become flaky.
- **Contracts and traceability.** Decision functions use pure `Step (S, Event) return Decision` with one `Contract_Cases` branch per transition/event plus an `others` catch-all. Tag code with `-- Implements: <ID>` and tests with `-- Verifies: <ID>`; name local ghost invariants after `model/LiftBridge.tla` (`Inv_P9_Structure`, `Inv_P12`, `Inv_P13`, `Inv_P14`, `Inv_Phys_P14`, `Inv_Timers`) citing their model lines. Use `GLOSSARY.md` terms strictly.

## Forbidden

- `pragma Annotate (GNATprove, ...)` anywhere in `ada/`
- `pragma Assume` anywhere in `ada/`
- `SPARK_Mode => Off` outside the three boundary bodies listed above, or in any `.ads` specification
- `Ada.Command_Line`
- `Ada.Real_Time.To_Duration` for timestamps (rounds away from zero instead of truncating toward zero)
- `Ada.Unchecked_Conversion`, `Ada.Unchecked_Deallocation`, and `Address` overlays
- Heap allocation (`new`)
- `select` statements and dynamic tasking
- Nested protected calls (a protected operation calling another protected object)
- `with Bridge;` anywhere in `tests/`
- All constructs forbidden by the root `AGENTS.md` (shared state outside `Queues` and `Run_Context`, unbounded queues, sleeping or reading the clock in a decision function, extra third-party libraries beyond `SPARKlib` recorded in ADR-0014, caught-and-ignored exceptions)
