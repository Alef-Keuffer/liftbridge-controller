# Faster Rust scenario runs: speed 20, 4 runs at a time

- **Who:** Luís Arruda, test driver role (how the Rust test runs the scenarios)
- **Tools:** Claude Code (Claude Opus 5.5), skill `mattpocock-skills:code-review`
- **Goal:** Issue #206, opened in this session at the user's request. The Rust `rust` CI job took about 8.5 minutes, of which 484 s were scenario runs. The Ada job takes about 1.5 minutes.
- **Context given:** TEST.md sections 3.1, 3.3 and 3.4, `rust/tests/bridge_test.rs`, `rust/tests/scenario_runner/mod.rs`, `.github/workflows/rust.yml`, and the Ada precedent (#160, `agent-log/2026-12-07-1621Z-ada-faster-scenario-runner.md`).
- **Prompt (summary):** "porque é que o rust demora 8 minutos?", "não tem como acelerar?", "avança".
- **Outcome:** accepted by the review sub-agents. Nothing in `src/`, `scenarios/` or the expected logs changed.
  - `SPEED` goes from 10 to 20, the safe upper bound in TEST.md section 3.4. Every time in the scenario files and the runner divides exactly by 20.
  - Runs go `RUNS_AT_A_TIME` (4) at a time on `std::thread::scope` workers, the same speed and worker count as the Ada driver. Each run is already its own bridge, with its own queues, threads and run context. Before this, runs went one after the other, a choice made in #25 that this session reverses.
  - The actual logs, the `run<k>` names and scenariocheck as the last step are unchanged.
  - scenariocheck's report is also written to `target/scenariocheck.txt`. On every run that is not cancelled, the `rust` workflow prints the report and keeps the actual logs as `rust-actual-logs` for 14 days.

  Results: the scenario runs went from 484 s to 63 s. The one command passed:
  - 4 times locally;
  - twice in the CI container limited to 2 CPUs, half the CI runner (Python 3.8, Rust 1.87.0), in 63 to 67 s.

  Every run had 28 logs `ok` and none failed; S3 ran 10 times and matched alternative 2 every time.
- **Where it was wrong:**
  - The first 2-CPU container run tested nothing, because the rustup binary was saved as `ri` and rustup picks its behaviour from its file name. Exit 127 showed it, and it was redone. The CI step already uses the right name.
  - A `run:` line with ": " broke the YAML. A parse check caught it before commit.
  - The review found a long comment line, a log path built twice, a stale line in `rust/AGENTS.md`, and `always()` where `!cancelled()` fits. All fixed.
- **Caught by:** the run's exit code, a YAML parse check, and the `mattpocock-skills:code-review` sub-agents.
- **Harness fix:** none.
