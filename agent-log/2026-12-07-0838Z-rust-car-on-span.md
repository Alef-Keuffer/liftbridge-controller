# Implement a car on the span when the road closes in Rust

- **Who:** Luís Arruda, controller role (the road controller's decision function and its unit tests)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #31: cars on the span when the road closes (S5, S16).
- **Context given:** the issue and its comment from #26 (S16 already passes), AGENTS.md, `rust/AGENTS.md`, SPEC.md section 3.3 (M1 and its prose), A1, D11, `model/LiftBridge.tla` (T4, T5, T6), and S5's scenario and expected log.
- **Prompt (summary):** `/implement #31 as controller`.
- **Outcome:** accepted by the review sub-agents after small fixes; the pull request is stacked on PR #131 (#29). Test first: the T5 and T6 tests were written first and did not compile (no `WaitingClear` yet).
  - Road controller: the state `WaitingClear`; T5 (`BarriersDown` with a car on the span: `StopTimer`, → `WaitingClear`) and T6 (`SpanClear` in `WaitingClear`: `clear = true`, `Release`, → `Closed`). T1 and T2 already leave `WaitingClear` out, as M1 and the model do.
  - 3 unit tests: T5, T6, and everything `WaitingClear` ignores (`SpanOccupied`, `Revoke`, `Granted`, `BarriersDown`, `BarriersUp`, `Timeout`).
  - `PENDING` loses `s5_car_stays`; S16 left it in #26.

  Results: 36 unit tests pass; `cargo test && cargo clippy --all-targets -- -D warnings` passes with S1, S2, S5 and S16 judged by scenariocheck. The review sub-agents compared T5 and T6 with M1 and `model/LiftBridge.tla` and found them matching, and checked that S5's expected log follows from the machine.
- **Where it was wrong:** small: the `Implements:` tag still claimed P14 whole, which needs T32 (#32); the T5 test did not check that `clear` stays false; `BarriersUp` was missing from the ignored messages tested in `WaitingClear`.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents (the tag by the Standards axis, the two tests by the Spec axis).
- **Harness fix:** none.
