# Implement contention between boats in Rust

- **Who:** Luís Arruda, controller role (the three decision functions and their unit tests)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #32: contention between boats (S7 to S11, S17, S21, S8).
- **Context given:** the issue and its comments (T24 already in from #29; S21 cannot show T22), AGENTS.md, `rust/AGENTS.md`, SPEC.md section 3.3 (the state variables, M1 to M3 and their prose), A2, D18, D20, P8, P9, `model/LiftBridge.tla` (T22, T30 to T34, T17, and the ignore actions), and the seven scenarios' expected logs.
- **Prompt (summary):** `/implement #32 as controller`.
- **Outcome:** accepted by the review sub-agents after small fixes; the pull request is stacked on PR #133 (#31). Test first: the tests for T30, T31, T32 and T34 were written first and did not compile (no `requested`, no `revoked`); T22's failed.
  - River: T22 (`ApproachOccupied` in every state but `Idle`: `waiting = true`).
  - Span: `requested`; T30 (a `Request` kept in `RiverHolds` or `Lowering`); T34 (`Down` with a `Request` kept: `StopTimer`, `Revoke`, `Granted(Road)`, → `Revoking`, D20).
  - Road: `revoked`; T31 (a `Revoke` kept in `Closed`, `Reopening` or `MinOpen`); T32 (`MinOpen`'s `Timeout` with a `Revoke` kept: T3's actions, → `Closing`). T3 and T32 now share one `close()`.
  - 11 unit tests: T22 (the one S21 cannot give), T22 then T24, T30, T34, T31, T32, a whole kept round on the road, and the ignored `Revoke` and `Request` in the states that do not keep them.
  - `PENDING` loses S7 to S11, S17 and S21; what is left is S3 and S20 (#30) and the faults (#124).

  Results: 45 unit tests pass; `cargo test && cargo clippy --all-targets -- -D warnings` passes with 11 scenarios judged by scenariocheck. The review sub-agents compared every new transition with M1 to M3 and `model/LiftBridge.tla` and found none wrong, and traced each of the seven scenarios' expected logs through the machines.
- **Where it was wrong:** small: the span's `on_input` comment still said a `Request` when the road does not hold the span is ignored, which T30 made untrue; the river's tag claimed P6 and P8 whole before S3 is checked; D20 was missing from the road's tag and a test's `Verifies:`; T32 copied T3's outputs instead of sharing them; the ignore tests did not check that `revoked` and `requested` stay false.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents (the comment and the copy by the Standards axis, the ignore tests by the Spec axis, the tags by both).
- **Harness fix:** none.
