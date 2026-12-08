# Created GitHub issues for the Java implementation (#169–#178)

- **Who:** Diogo Ferreira (`diogo-febra-ferreira`), no bridge role (planning only)
- **Tools:** Antigravity (Gemini 4 Neon); no skills invoked
- **Goal:** Execute Step 0 of `java/implementation-plan.md` — create the parent tracking issue (`Java implementation`) and 9 single-role sub-issues (J-1 through J-9) with linear `blocked_by` dependencies and stacked PR metadata (#169–#178)
- **Context given:** `AGENTS.md`, `GLOSSARY.md`, `docs/agents/issue-tracker.md`, `docs/agents/stacked-prs.md`, `docs/agents/triage-labels.md`, `java/implementation-plan.md`, `docs/adr/0007-three-implementations-one-owner-each.md`, `docs/adr/0008-one-python-step-checks-every-implementation.md`, `agent-log/README.md`, and existing GitHub issues (`#135`, `#140` as style references)
- **Prompt (summary):** Execute only Step 0 of `java/implementation-plan.md` to create all GitHub issues for the Java 21 implementation following all rules in the plan, without implementing any later steps.
- **Outcome:** Accepted. Verified no existing Java tracking issue existed, then created 10 GitHub issues assigned to `diogo-febra-ferreira` with label `ready-for-agent`, linked via GitHub native sub-issues and linear native `blocked_by` dependencies (`#170` -> `#171` -> `#172` -> `#173` -> `#174` -> `#175` -> `#176` -> `#177` -> `#178`):
  - Parent: `#169` — `Java implementation` (updated with full sub-issue, branch, and stack table)
  - `J-1` (`#170`, `test driver`, `feat/170-java-scaffold` -> `main`): Maven scaffold, core runtime, fake hardware, controller thread skeletons, 3 mandatory Criterion 1 fake-hardware unit tests (`AS1`–`AS3`, `C1`–`C3`, `D1`, `D4`, `D5`, `D8`, `D9`, `D12`, `D15`, `D17`)
  - `J-2` (`#171`, `test driver`, `feat/171-java-driver` -> `feat/170-java-scaffold`): scenario parser, single-thread test driver, `BridgeTest` harness with `PENDING` list and `scenariocheck` (`TEST.md` §3.1–§3.4, `ADR-0008`)
  - `J-3` (`#172`, `test driver`, `feat/172-java-ci` -> `feat/171-java-driver`): Java CI job running `mvn --batch-mode verify` (`TEST.md` §3.2)
  - `J-4` (`#173`, `controller`, `feat/173-java-s1-main` -> `feat/172-java-ci`): `S1`, transitions `T1`–`T4`, `T7`–`T17`, `T23`, `T25`, `T33`, `T35`, `T36`, and Criterion 1 `T35` unit test (`J1`, `J2`, `P1`–`P5`, `P9`, `P11`, `P13`, `P14`)
  - `J-5` (`#174`, `controller`, `feat/174-java-s2-give-up` -> `feat/173-java-s1-main`): `S2`, transitions `T18`, `T20` (`E1`, `P4`, `P6`, `P13`, `D16`)
  - `J-6` (`#175`, `controller`, `feat/175-java-s5-s16-car-span` -> `feat/174-java-s2-give-up`): `S5`, `S16`, transitions `T5`, `T6` (`A1`, `A3`, `P1`, `P4`, `P9`, `P14`, `AS4`, `C8`, `D11`, `D14`, `D21`)
  - `J-7` (`#176`, `controller`, `feat/176-java-contention` -> `feat/175-java-s5-s16-car-span`): `S7`–`S11`, `S17`, `S21`, transitions `T22`, `T24`, `T30`–`T32`, `T34` (`A2`, `P2`, `P5`, `P6`, `P8`, `P9`, `P13`, `P14`, `D7`, `D17`, `D18`, `D20`)
  - `J-8` (`#177`, `controller`, `feat/177-java-faults` -> `feat/176-java-contention`): `S12`–`S15`, `S18`, `S19`, transitions `T26`–`T29` and latched `Fault` (`E2`, `E3`, `P4`, `P5`, `P8`, `P11`, `P12`, `D6`, `D14`, `D19`, `X9`)
  - `J-9` (`#178`, `controller`, `feat/178-java-s3-s20-cutover` -> `feat/177-java-faults`): `S3` (10 runs), `S20`, transition `T19`, Criterion 1 `T19` unit test, `PENDING` removal, final `scenariocheck` cutover, and full Criterion 4 audit (`E1`, `P2`, `P13`)
  - Nothing was copied from `reference/airlock/` and no implementation files or `java/implementation-plan.md` were edited.
