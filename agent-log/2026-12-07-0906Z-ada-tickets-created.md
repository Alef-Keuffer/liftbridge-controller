# Ada/SPARK vertical-slice tickets created from #135

- **Who:** Alef Keuffer, no bridge role (planning-only session for `ada/` tickets; no code written, `rust/` and `java/` not opened)
- **Tools:** T3 Code (Gemini 4 Neon), 3 parallel drafting subagents
- **Goal:** Cut `#135` ("Ada/SPARK implementation") into single-role vertical-slice GitHub sub-issues with full scenario, transition, criterion 1, and `#135` §1–§10 coverage and native `blocked_by` dependencies.
- **Context given:** `#135`, `#120`, `#24` and its sub-issues (`#25`, `#26`, `#28`–`#32`, `#124`), `AGENTS.md`, `GLOSSARY.md`, `SPEC.md`, `TEST.md`, `docs/agents/issue-tracker.md`, `docs/adr/0014-ada-implementation-is-spark-throughout.md`, `scenarios/`, and `model/LiftBridge.tla`.
- **Prompt (summary):** Run a two-phase `$to-tickets` breakdown of `#135`: propose a numbered vertical-slice DAG with a complete coverage check and quiz for approval first, then draft the approved ticket bodies in parallel batches, review for glossary compliance, role headers, and consistent cross-references, and publish sequentially as `ready-for-agent` sub-issues of `#135` with native GitHub `blocked_by` edges.
- **Outcome:** accepted. After user approval of all three slicing choices (splitting the `test driver` foundation into crate/core-runtime/fake-hardware vs. silver driver/harness, blocking CI on the crate/core-runtime slice for early Linux `--memlimit=1000` proof parity, and making `S3`/`S20`/`T19` the single final cutover sink), drafted in 3 parallel batches, audited against `GLOSSARY.md` and `model/LiftBridge.tla` (normalizing `Phase` naming, `Part of #135`, agent-log acceptance items, and `#143`'s title), and published 10 `ready-for-agent` sub-issues of `#135`:
  - `#136` (`oracles`, blocked by none): Spec and test-plan wording alignment for Ada/SPARK Jorvik runtime (`#120`, `#135` §1).
  - `#137` (`test driver`, blocked by `#136`): Crate scaffold, proved core runtime, and proved fake hardware (`#135` §2–§8; 3 mandatory `TEST.md` criterion 1 fake-hardware AUnit checks).
  - `#138` (`test driver`, blocked by `#137`): Silver test driver, `Bridge_Main`, and AUnit scenario harness (`#135` §9; temporary 19-scenario pending list + staging helper).
  - `#139` (`test driver`, blocked by `#137`): Linux x86_64 CI job running `alr -n -v test` (`#135` §10).
  - `#140` (`controller`, blocked by `#138`): Main scenario `S1` and `T35` unit test (`T1`–`T4`, `T7`–`T17`, `T23`, `T25`, `T33`, `T35`, `T36`; enables staged `scenariocheck`).
  - `#141` (`controller`, blocked by `#140`): Boat give-up `S2` (`E1`; `T18`, `T20`).
  - `#142` (`controller`, blocked by `#140`): Cars on the span when the road closes `S5`, `S16` (`A1`, `J1`, `C8`, `D21`; `T5`, `T6`).
  - `#143` (`controller`, blocked by `#141`): Contention between boats `S7`–`S11`, `S17`, `S21` (`A2`, `D18`, `D20`; `T22`, `T24`, `T30`–`T32`, `T34`).
  - `#144` (`controller`, blocked by `#143`): Faults, stuck or late barriers and span `S12`–`S15`, `S18`, `S19` (`E2`, `E3`, `P11`, `P12`; `T26`–`T29`).
  - `#145` (`controller`, blocked by `#142`, `#144`): Give-up race `S3` (10 runs), combined stress `S20`, `T19` unit test, and final `scenariocheck` cutover directly against `../scenarios`.

  Coverage verified with zero gaps or overlaps: 19/19 active scenarios (`S1`–`S3`, `S5`, `S7`–`S21`), 35/35 active transitions (`T1`–`T36` excluding withdrawn `T21`), 5/5 mandatory `TEST.md` criterion 1 deterministic checks, and `#135` §1–§10.
