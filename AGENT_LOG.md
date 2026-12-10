# Agent log

Overview of the **significant tasks** carried out with AI agents during the project (80 sessions listed). The **full logs for every session** (all 168 individual files with full context, prompt summaries, outcomes, and airlock-adaptation notes) live in the [`agent-log/`](agent-log/) folder.

> **Note:** This overview was generated with an AI agent to simplify parsing and summarizing the entire [`agent-log/`](agent-log/) folder, and reviewed by the team.

## Significant tasks

| Date | Who | Tool and model | Skill | Goal | Outcome | Entry |
| :- | :- | :- | :- | :- | :- | :- |
| 11-12 → 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:grill-with-docs` | Record the initial decisions | accepted | [entry](agent-log/2026-11-26-1138Z-initial-decisions-recorded.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:to-tickets` | Slice the decisions into tickets | corrected | [entry](agent-log/2026-11-26-1152Z-tickets-created.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement` | #3: Install the airlock reference | accepted | [entry](agent-log/2026-11-26-1158Z-airlock-installed.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #4: Write AGENTS.md and the agent-log convention | accepted | [entry](agent-log/2026-11-26-1210Z-agents-md-and-log.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #5: Frame SPEC.md and TEST.md with the decided sections | accepted | [entry](agent-log/2026-11-26-1915Z-spec-and-test-frame.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #6: Specify one opening in SPEC.md | accepted | [entry](agent-log/2026-11-30-1737Z-spec-slice-one-opening.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #7: Write the main scenario S1 and its expected log | accepted | [entry](agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review`, `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` | #8: Specify the boat give-up and its race scenario | corrected | [entry](agent-log/2026-11-30-1830Z-spec-slice-boat-give-up.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #19: Rework the give-up for an approach sensor that reports occupancy | accepted | [entry](agent-log/2026-11-30-1910Z-approach-occupancy-rework.md) |
| 12-01 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #9: Specify contention, road priority and clearance | accepted | [entry](agent-log/2026-12-01-1111Z-spec-slice-contention.md) |
| 12-02 | Luís Arruda | Claude Code, Opus 5.5 | none | Bring the week 3 overview of the agent log up to date | accepted | [entry](agent-log/2026-12-02-0803Z-agent-log-week-3.md) |
| 12-02 | Luís Arruda | Claude Code, Opus 5.5 | none | Fix the wording of a give-up whose boat still passes | accepted | [entry](agent-log/2026-12-02-0817Z-e1-wording-fixed.md) |
| 12-02 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #25: Build the Rust skeleton, with every scenario running and failing | accepted | [entry](agent-log/2026-12-02-0912Z-rust-skeleton.md) |
| 12-02 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #10: Specify faults: movement timeouts, Fault states and the alarm | accepted | [entry](agent-log/2026-12-02-1656Z-spec-slice-faults.md) |
| 12-02 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review` | #11: Add the shared Python safety checker | corrected | [entry](agent-log/2026-12-02-1741Z-shared-safety-checker.md) |
| 12-02 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #36: Run Ruff and the checker tests on CI | accepted | [entry](agent-log/2026-12-02-1830Z-ci-lint-and-checker-tests.md) |
| 12-02 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #12: Choose the implementation languages: Rust, Java and Ada/SPARK | corrected | [entry](agent-log/2026-12-02-1947Z-languages-chosen.md) |
| 12-02 | Alef Keuffer | T3 Code (Antigravity, Gemini 4 Neon, Medium) | `mattpocock-skills:code-review`, `mattpocock-skills:grilling` | Reviewed PR #41 and rejected Claude Code hook-based role fencing (#39) | rejected | [entry](agent-log/2026-12-02-2053Z-role-fencing-rejected.md) |
| 12-03 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:improve-codebase-architecture`, `mattpocock-skills:codebase-design`, `mattpocock-skills:grilling` | Reviewed the checkers' architecture: one Python step checks every implementation | accepted | [entry](agent-log/2026-12-03-1133Z-architecture-review-checkers.md) |
| 12-03 | Alef Keuffer, Diogo Ferreira | T3 Code (Claude Code), Opus 5.5 | `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` | Decision to drop the clearance time | accepted | [entry](agent-log/2026-12-03-1305Z-drop-clearance-time.md) |
| 12-03 | Alef Keuffer | T3 Code (Claude Code), Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #47: The safety checker replays the log once into bridge states | accepted | [entry](agent-log/2026-12-03-1342Z-safetycheck-bridge-replay.md) |
| 12-03 | Alef Keuffer, Diogo Ferreira | T3 Code (Claude Code), Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #48: scenariocheck gives one verdict per implementation's folder of logs | accepted | [entry](agent-log/2026-12-03-1350Z-scenariocheck.md) |
| 12-03 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:implement`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review` | #47: The safety checker sets the span position on every span message | corrected | [entry](agent-log/2026-12-03-1422Z-safetycheck-stricter-span-position.md) |
| 12-03 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` | Decided that the road keeps its minimum open time, and that the checker checks every property | accepted | [entry](agent-log/2026-12-03-1520Z-road-keeps-minimum-open-time.md) |
| 12-03 | Alef Keuffer | T3 Code (Antigravity, Gemini 4 Neon) | `mattpocock-skills:grilling` | #76: Spec hardening, TLA+ pre-freeze gate and pure-safety checker boundary | accepted | [entry](agent-log/2026-12-03-1755Z-spec-hardening-and-freeze.md) |
| 12-03 | Alef Keuffer | T3 Code (Antigravity, Gemini 4 Neon) | none | TLA+ pre-freeze gate, TLC CI step, and spec audits (#92) | accepted | [entry](agent-log/2026-12-03-1816Z-tla-pre-freeze-gate.md) |
| 12-06 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`, `mattpocock-skills:writing-for-agents` | Runtime contracts record landed, #88 checklist moved into the body, and sessions now commit and push | accepted | [entry](agent-log/2026-12-06-1049Z-runtime-contracts-landed.md) |
| 12-06 | Alef Keuffer | Antigravity (gemini-pro-orchestrator subagent) | none | Pre-freeze specification, test plan, and glossary pass for `#88` | accepted | [entry](agent-log/2026-12-06-1321Z-spec-and-test-pre-freeze-pass.md) |
| 12-06 | Alef Keuffer | Antigravity (gemini-pro-orchestrator subagent) | `airlock:add-scenario`, `airlock:derive-expected-log` | Pre-freeze coverage scenarios S16 to S21 for `#96` | accepted | [entry](agent-log/2026-12-06-1344Z-scenarios-s16-to-s21.md) |
| 12-06 | Alef Keuffer | Antigravity (gemini-pro-orchestrator subagent) | `mattpocock-skills:tdd` | #91: Tighten P2 and check P13 and P14 in the safety checker | accepted | [entry](agent-log/2026-12-06-1355Z-checker-p2-p13-p14.md) |
| 12-06 | Alef Keuffer | T3 Code (Claude Code), Opus 5.5 | `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` | ADR-0014: the Ada implementation is SPARK throughout | accepted | [entry](agent-log/2026-12-06-1555Z-ada-spark-throughout.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | none | #24: Reformulate the Rust tickets for the frozen spec | accepted | [entry](agent-log/2026-12-07-0651Z-rust-tickets-reformulated.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #25: Bring the Rust skeleton up to the frozen spec | accepted | [entry](agent-log/2026-12-07-0716Z-rust-skeleton-frozen-spec.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #26: Implement the transitions of the main scenario S1 in Rust | accepted | [entry](agent-log/2026-12-07-0743Z-rust-s1-passes.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #29: Implement the boat give-up in Rust | accepted | [entry](agent-log/2026-12-07-0811Z-rust-give-up.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #31: Implement a car on the span when the road closes in Rust | accepted | [entry](agent-log/2026-12-07-0838Z-rust-car-on-span.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #32: Implement contention between boats in Rust | accepted | [entry](agent-log/2026-12-07-0907Z-rust-contention.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #124: Implement the faults in Rust | accepted | [entry](agent-log/2026-12-07-0951Z-rust-faults.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #30: Judge every scenario in Rust: the give-up race and the combined run | accepted | [entry](agent-log/2026-12-07-0952Z-rust-every-scenario-judged.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | Ada/SPARK crate scaffold, proved core runtime, and proved fake hardware (#137) | accepted | [entry](agent-log/2026-12-07-1037Z-ada-crate-core-runtime.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #138: Ada/SPARK silver test driver, Bridge_Main, and AUnit scenario harness | accepted | [entry](agent-log/2026-12-07-1058Z-ada-silver-driver.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #140: Implement Ada/SPARK main scenario S1 controllers, ghost invariants, and T35 unit test | accepted | [entry](agent-log/2026-12-07-1136Z-ada-s1-main.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #141: Ada/SPARK boat give-up (S2) in River_Controller | accepted | [entry](agent-log/2026-12-07-1249Z-ada-s2-give-up.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #142: Ada/SPARK: cars on the span when the road closes (S5, S16) | accepted | [entry](agent-log/2026-12-07-1330Z-ada-s5-s16-car-span.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #143: Ada/SPARK: contention between boats (S7–S11, S17, S21) | accepted | [entry](agent-log/2026-12-07-1413Z-ada-s7-s11-s17-s21-contention.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #144: Ada/SPARK: faults, stuck or late barriers and span (S12–S15, S18, S19) | accepted | [entry](agent-log/2026-12-07-1434Z-ada-s12-s15-s18-s19-faults.md) |
| 12-07 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | Java implementation plan written for isolated agent sessions | accepted | [entry](agent-log/2026-12-07-1452Z-java-implementation-plan.md) |
| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #145: Ada/SPARK: give-up race (S3, 10 runs), combined stress (S20), T19 unit test, and final scenariocheck cutover | accepted | [entry](agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #28: CI runs the Rust one command | accepted | [entry](agent-log/2026-12-07-2130Z-rust-ci-job.md) |
| 12-07 | Luís Arruda | Claude Code, Opus 5.5 | none | The root README names the Rust implementation | accepted | [entry](agent-log/2026-12-07-2215Z-readme-rust.md) |
| 12-08 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | Java implementation plan reviewed and aligned with project docs | accepted | [entry](agent-log/2026-12-08-1258Z-java-plan-review-fixes.md) |
| 12-08 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | Created GitHub issues for the Java implementation (#169–#178) | accepted | [entry](agent-log/2026-12-08-1648Z-java-tickets-created.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java scaffold, core runtime, fake hardware, and controller thread skeletons (#170) | accepted | [entry](agent-log/2026-12-08-1714Z-java-scaffold-runtime-hardware.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java scenario parser, single-thread test driver, and BridgeTest harness (#171) | accepted | [entry](agent-log/2026-12-08-1758Z-java-scenario-driver-harness.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java CI job running mvn --batch-mode verify (#172) | accepted | [entry](agent-log/2026-12-08-1839Z-java-ci-job.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java main scenario S1 and T35 unit test (#173) | accepted | [entry](agent-log/2026-12-08-1917Z-java-s1-main-t35.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java boat give-up scenario S2 and T18/T20 unit tests (#174) | accepted | [entry](agent-log/2026-12-08-1947Z-java-s2-boat-give-up.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java cars-on-span scenarios S5/S16 and T5/T6 unit tests (#175) | accepted | [entry](agent-log/2026-12-08-2021Z-java-s5-s16-car-span.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java boat contention and road minimum open time (S7–S11, S17, S21) (#176) | accepted | [entry](agent-log/2026-12-08-2055Z-java-contention.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java faults: stuck or late barriers and span (S12–S15, S18, S19) (#177) | accepted | [entry](agent-log/2026-12-08-2125Z-java-faults.md) |
| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java give-up race (S3), combined stress (S20), T19 unit test, and final scenariocheck cutover (#178) | accepted | [entry](agent-log/2026-12-08-2148Z-java-s3-s20-cutover.md) |
| 12-09 | Alef Keuffer | Claude Code, Opus 5.5 | none | #135: Found the missing gold follow-up for the Ada test driver and ticketed it (#189–#191) | corrected | [entry](agent-log/2026-12-09-1707Z-ada-gold-driver-tickets.md) |
| 12-09 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | Raised the Ada environment's step function from silver to gold (#191) | accepted | [entry](agent-log/2026-12-09-1900Z-ada-environment-gold.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #168 Java implementation plan review fixes | corrected | [entry](agent-log/2026-12-09-1901Z-pr168-java-plan-review-fixes.md) |
| 12-09 | Luís Arruda | Claude Code, Opus 5.5 | `mattpocock-skills:code-review` | #206: Faster Rust scenario runs: speed 20, 4 runs at a time | accepted | [entry](agent-log/2026-12-09-1901Z-rust-faster-scenario-runs.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #179 Java scaffold, runtime, and fake hardware review fixes (#170) | corrected | [entry](agent-log/2026-12-09-1942Z-pr179-java-scaffold-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | #179: PR #181 Java test driver review fixes (#171) | corrected | [entry](agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #182 Java CI workflow migration to path-filtered java.yml (#172) | accepted | [entry](agent-log/2026-12-09-2146Z-pr182-java-ci-workflow-split.md) |
| 12-09 | Alef Keuffer | T3 Code (Claude Code), Opus 5.5 | `mattpocock-skills:implement-spec`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review` | #210: Showcase frontend built: replay player, traceability, model page, TLA+ demos, live mode | accepted | [entry](agent-log/2026-12-09-2201Z-showcase-frontend-built.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #183 Java S1 controller review fixes (#173) | corrected | [entry](agent-log/2026-12-09-2216Z-pr183-java-s1-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #184 Java S2 boat give-up review fixes (#174) | corrected | [entry](agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #185 Java S5/S16 cars-on-span review fixes (#175) | corrected | [entry](agent-log/2026-12-09-2304Z-pr185-java-s5-s16-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #186 Java boat contention and MinOpen review fixes (#176) | corrected | [entry](agent-log/2026-12-09-2322Z-pr186-java-contention-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #187 Java faults review fixes (#177) | corrected | [entry](agent-log/2026-12-09-2337Z-pr187-java-faults-review-fixes.md) |
| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | PR #188 Java S3/S20 cutover review fixes (#178) | corrected | [entry](agent-log/2026-12-09-2352Z-pr188-java-s3-s20-cutover-review-fixes.md) |
| 12-10 | Alef Keuffer | T3 Code (Claude Code), Opus 5.5 | `mattpocock-skills:implement`, `claude-code:code-review` | #216: Ada: shared GNATprove proof cache for every worktree and CI | accepted | [entry](agent-log/2026-12-10-0840Z-ada-shared-proof-cache.md) |
| 12-10 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) (with subagents) | `mattpocock-skills:implement-spec`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`, `mattpocock-skills:pr` | Source panel built: #220–#224 | accepted | [entry](agent-log/2026-12-10-0914Z-source-panel-built.md) |
| 12-10 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:tdd`, `mattpocock-skills:code-review` | #240: Showcase trace page: every id, its locations and the scenario lines exercising it | accepted | [entry](agent-log/2026-12-10-1545Z-trace-page-ids-locations-scenario-lines.md) |
| 12-10 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:tdd`, `mattpocock-skills:code-review` | #242: Showcase player: time-proportional Play, running timers, keys | accepted | [entry](agent-log/2026-12-10-1615Z-player-play-timers-keys.md) |
| 12-10 | Alef Keuffer | T3 Code (Claude Code, Opus 5.5) | `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` | The site for grading grilled | accepted | [entry](agent-log/2026-12-10-1700Z-site-for-grading-grilled.md) |

## Corrected and rejected, by student

All detailed entries live in [`agent-log/`](agent-log/).

### Alef Keuffer

- 2026-11-26, corrected: [ticket slicing](agent-log/2026-11-26-1152Z-tickets-created.md)
- 2026-11-30, corrected: [boat give-up](agent-log/2026-11-30-1830Z-spec-slice-boat-give-up.md)
- 2026-12-02, corrected: [shared Python safety checker](agent-log/2026-12-02-1741Z-shared-safety-checker.md)
- 2026-12-02, corrected: [language choice and ADR-0007](agent-log/2026-12-02-1947Z-languages-chosen.md)
- 2026-12-02, rejected: [PR #41 hook-based role fencing (#39)](agent-log/2026-12-02-2053Z-role-fencing-rejected.md)
- 2026-12-03, corrected: [stricter span position in `safetycheck` (reworked in #71)](agent-log/2026-12-03-1422Z-safetycheck-stricter-span-position.md)
- 2026-12-09, corrected: [Ada gold driver tickets (#202–#206)](agent-log/2026-12-09-1707Z-ada-gold-driver-tickets.md)

### Diogo Ferreira

- 2026-12-09, corrected: [PR #168 Java implementation plan review fixes](agent-log/2026-12-09-1901Z-pr168-java-plan-review-fixes.md)
- 2026-12-09, corrected: [PR #179 Java scaffold review fixes (#170)](agent-log/2026-12-09-1942Z-pr179-java-scaffold-review-fixes.md)
- 2026-12-09, corrected: [PR #181 Java scenario driver review fixes (#171)](agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md)
- 2026-12-09, corrected: [PR #183 Java S1 review fixes (#173)](agent-log/2026-12-09-2216Z-pr183-java-s1-review-fixes.md)
- 2026-12-09, corrected: [PR #184 Java S2 review fixes (#174)](agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md)
- 2026-12-09, corrected: [PR #185 Java S5/S16 review fixes (#175)](agent-log/2026-12-09-2304Z-pr185-java-s5-s16-review-fixes.md)
- 2026-12-09, corrected: [PR #186 Java contention review fixes (#176)](agent-log/2026-12-09-2322Z-pr186-java-contention-review-fixes.md)
- 2026-12-09, corrected: [PR #187 Java faults review fixes (#177)](agent-log/2026-12-09-2337Z-pr187-java-faults-review-fixes.md)
- 2026-12-09, corrected: [PR #188 Java S3/S20 cutover review fixes (#178)](agent-log/2026-12-09-2352Z-pr188-java-s3-s20-cutover-review-fixes.md)

### Luís Arruda

*(Luís's entries label in-session fixes as `accepted after fixes`; the sessions below record agent mistakes caught and corrected by him or by review before merge.)*

- 2026-12-02, corrected earlier agent wording: [E1/D16 give-up wording contradicting T19 and S4](agent-log/2026-12-02-0817Z-e1-wording-fixed.md)
- 2026-12-02, accepted after fixes: [Rust skeleton (`send` ignored errors, missing expected log passed silently)](agent-log/2026-12-02-0912Z-rust-skeleton.md)
- 2026-12-07, accepted after fixes: [Rust skeleton frozen-spec update (`handle_replies` ordering and timing fixes)](agent-log/2026-12-07-0716Z-rust-skeleton-frozen-spec.md)
- 2026-12-07, accepted after fixes: [Rust S1 decision functions (T1/T2 initially kept only in `Open`)](agent-log/2026-12-07-0743Z-rust-s1-passes.md)
- 2026-12-07, accepted after fixes: [Rust give-up (missing T19 causing a P2 violation path)](agent-log/2026-12-07-0811Z-rust-give-up.md)
