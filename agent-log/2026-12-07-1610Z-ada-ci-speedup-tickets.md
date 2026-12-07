# Ada CI duration diagnosis and speedup tickets (#160, #161)

- **Who:** Alef Keuffer, no bridge role (CI diagnosis and ticket planning session; no code written)
- **Tools:** T3 Code (Gemini 4 Neon)
- **Goal:** Diagnose why CI on PR #159 took ~20 minutes and file follow-up `ready-for-agent` tickets under `#135` stacked on `#145`.
- **Context given:** PR #159 (`feat/145-ada-s3-s20-t19-cutover`, CI run `47855294908`), `.github/workflows/ci.yml`, `ada/alire.toml`, `ada/bridge.gpr`, `ada/tests/src/scenario_runner_tests.adb`, `ada/src/system/timing.ads`, `ada/src/boundaries/process_launcher_boundary.ads`, `TEST.md` (§3.2, §3.4), `docs/agents/issue-tracker.md`, and `#135`/`#139`/`#145`.
- **Prompt (summary):** Asked why CI for PR #159 took more than 20 minutes and whether it will always take that long, then requested filing tickets (`$to-tickets`) to optimize it on top of the existing Ada stack.
- **Outcome:** accepted. Identified the two bottlenecks in the `ada` job (`tests/bin/test_runner` at 7m 57s running sequentially at `speed = 10`, and uncached `alr -n gnatprove` at 10m 50s for 2,218 checks). After confirming slicing choices with the user, filed two `ready-for-agent` sub-issues of `#135` with native `blocked_by` edges on `#145` (both `Role: test driver`, stacked on PR #159):
  - `#160`: Ada/SPARK faster scenario runner (`speed = 20` per `TEST.md` §3.4 and bounded parallel process execution).
  - `#161`: Ada/SPARK split CI into parallel `ada-test` / `ada-prove` jobs (keeping local `alr test` unchanged per `TEST.md` §3.2) and cache GNATprove proof results.
