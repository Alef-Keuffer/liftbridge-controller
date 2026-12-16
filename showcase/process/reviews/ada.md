# Ada/SPARK claims

- **Revision:** `3893561af2d66472879f394ce5385bbb298f2be0`, 2026-12-16T22:59:56Z.
- **Context:** a fresh agent session dedicated to this scope, started for #314 with no part in writing the claims or in the other three reviews; its log entry is [`agent-log/2026-12-16-2320Z-ada-claims-review.md`](../../../agent-log/2026-12-16-2320Z-ada-claims-review.md).

The scope is Alef Keuffer's continuing ownership of `ada/`, the separate agent roles, the safety checker's timing helper, the GNATprove investigation on PR #208 and the proof claims: every claim in the Ada/SPARK lane, and the two claims on the safety checker's timing helper. Each claim was compared with the files at the revision and with GitHub's records of the issues and pull requests it names. `RETROSPECTIVE.md` and the grader experience record are cited as `testimony` where they give a student's own account; the agent-log entries, ADRs, commits and GitHub records are dated records.

Passages to re-review after resolution: the claims marked `partly supported` below (`people/alef-ada-ownership`, `people/alef-confirms-ada-agent-roles`, `people/alef-proof-asserts-question`, `people/alef-ada-stack`, `corrections/gnatprove-near-the-limit`).

## timeline/ada-spark-throughout

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-06-1555Z-ada-spark-throughout.md:7`: "propose a ticket split for the Ada/SPARK implementation; then, through a grilling session, make it prove as much as it can, with SPARK everywhere"
  - `agent-log/2026-12-06-1555Z-ada-spark-throughout.md:8`: "accepted. [ADR-0014](../docs/adr/0014-ada-implementation-is-spark-throughout.md); ADR-0007's Ada row and sentence amended"
  - `docs/adr/0014-ada-implementation-is-spark-throughout.md:3`: "`ada/` is written in SPARK and proved by GNATprove everywhere, not only in its decision functions."
  - Commit `bf0eedf`, 2026-12-06T15:56:49Z: "docs: ADR-0014, the Ada implementation is SPARK throughout"
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/ada-give-up-race

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:58`: "#145: Ada/SPARK: give-up race (S3, 10 runs), combined stress (S20), T19 unit test, and final scenariocheck cutover"
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:16`: "implemented `T19` (`Confirming -> Passing` on `Channel_Occupied`"
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:17`: "added mandatory `TEST.md` criterion 1 `Test_River_T19_Channel_Occupied_Confirming`"
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:18`: "removed the temporary `Active_Scenarios` table, `Pending` flag, `Expected_Dir`, and `Stage_Expected`"
  - GitHub, PR #159 ("Implement Ada T19, S3/S20, mandatory T19 test, and final scenariocheck cutover"): merged 2026-12-07T18:15Z.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/alef-ada-ownership

- **Verdict:** partly supported
- **Sources:**
  - `docs/adr/0007-three-implementations-one-owner-each.md:9`: "| `ada/` | Ada 2022 with SPARK, built with Alire and GNAT | Alef Keuffer | AUnit | GNAT warnings as errors; GNATprove proves every unit (amended by [ADR-0014](0014-ada-implementation-is-spark-throughout.md)) |"
  - `docs/adr/0007-three-implementations-one-owner-each.md:9` at `da37ab0` (2026-12-02T19:47:52Z, the ADR as first recorded): "| `ada/` | Ada 2022 with SPARK, built with Alire and GNAT | Alef Keuffer | AUnit, `alr test` | GNAT warnings as errors (`-gnatwa -gnatwe`), and GNATprove on the decision functions, written in SPARK |"
  - `docs/adr/0014-ada-implementation-is-spark-throughout.md:3`: "This amends the Ada row of [ADR-0007](0007-three-implementations-one-owner-each.md), which kept the threads, queues and fake hardware in full Ada."
- **Finding:** The ownership and AUnit hold from 2026-12-02. "GNATprove proving every unit" does not: on 2026-12-02, the claim's date, ADR-0007 asked for GNATprove on the decision functions only. Every unit came with ADR-0014 on 2026-12-06. The claim mixes two dates; either drop "GNATprove proving every unit" or say that ADR-0014 extended it on 2026-12-06.
- **Resolution:** narrowed in `9a86208`: ADR-0014 is now said to have extended GNATprove to every unit later, with its line cited. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/alef-ada-scenarios

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:50`: "| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | Ada/SPARK crate scaffold, proved core runtime, and proved fake hardware (#137) | accepted |"
  - `AGENT_LOG.md:58`: "| 12-07 | Alef Keuffer | T3 Code (Antigravity), Gemini 4 Neon (subagent) | none | #145: Ada/SPARK: give-up race (S3, 10 runs), combined stress (S20), T19 unit test, and final scenariocheck cutover | accepted |"
  - GitHub, issues #137 to #145: all created 2026-12-07T09:05Z and closed 2026-12-07T18:15Z; their pull requests #150 to #159 were created and merged on 2026-12-07.
- **Finding:** None. The numbers #137 to #145 are issues, not pull requests; the claim does not say otherwise.
- **Resolution:** published unchanged.

## people/alef-gold-unfinished

- **Verdict:** supported
- **Sources:**
  - `RETROSPECTIVE.md:76` (testimony, Alef Keuffer's personal reflection): "At delivery (2026-12-10), gold everywhere is decided but not finished. The controllers, the fake hardware, the scenario reader, the environment's step function and [`Log_Writer`](ada/src/driver/log_writer.ads) are at gold. Four tickets remain open:"
  - `RETROSPECTIVE.md:78`–`81` (testimony): one line each for #201, #202, #203 and #204, the four open tickets.
  - `docs/adr/0014-ada-implementation-is-spark-throughout.md:7`: "**Proof.** Gold everywhere."
  - GitHub, issues #201 to #204 ("Ada/SPARK: gold contracts for …"): created 2026-12-09T18:13Z and still open at the revision, so open at delivery.
- **Finding:** None. The open issues establish the account independently.
- **Resolution:** published unchanged.

## people/alef-ada-role-sessions

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-07-1037Z-ada-crate-core-runtime.md:3`: "Alef Keuffer, role: test driver"
  - `agent-log/2026-12-07-1058Z-ada-silver-driver.md:3`, `agent-log/2026-12-07-1102Z-ada-linux-ci.md:3`, `agent-log/2026-12-07-1621Z-ada-faster-scenario-runner.md:3`, `agent-log/2026-12-07-1648Z-ada-parallel-ci-gnatprove-cache.md:3`: each "Alef Keuffer, role: test driver"
  - `agent-log/2026-12-07-1136Z-ada-s1-main.md:3`: "Alef Keuffer, role: controller"
  - `agent-log/2026-12-07-1249Z-ada-s2-give-up.md:3`, `agent-log/2026-12-07-1330Z-ada-s5-s16-car-span.md:3`, `agent-log/2026-12-07-1413Z-ada-s7-s11-s17-s21-contention.md:3`, `agent-log/2026-12-07-1434Z-ada-s12-s15-s18-s19-faults.md:3`, `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:3`: each "Alef Keuffer, role: controller"
- **Finding:** None for the implementation sessions of 2026-12-07 that the claim describes. See `people/alef-confirms-ada-agent-roles` for the sessions around them.
- **Resolution:** published unchanged.

## people/alef-confirms-ada-agent-roles

- **Verdict:** partly supported
- **Sources:**
  - `docs/grilling/2026-12-16-grader-experience.md:39` (testimony): "Each student kept their implementation. Alef reports no rotation between students and confirms separate agent roles for Ada/SPARK."
  - `agent-log/2026-12-06-1555Z-ada-spark-throughout.md:3`: "Alef Keuffer, owner of `ada/` (controller and test driver roles), in a design session: no code, and no edit to SPEC.md, TEST.md or `scenarios/`"
  - `agent-log/2026-12-06-1818Z-wayfinder-ada-spark-map.md:3`: "Alef Keuffer, owner of `ada/` (controller and test driver roles), in a design-only Wayfinder charting session"
  - `agent-log/2026-12-07-0750Z-wayfinder-121-jorvik-prototype.md:3`: "Alef Keuffer, owner of `ada/` (controller and test driver roles), in a design-only Wayfinder prototyping session"
  - `agent-log/2026-12-07-1009Z-spec-ada-jorvik-alignment.md:3`–`4`: "Alef Keuffer, role: oracles" and "Gemini 4 Neon (delegated from Orchestrator Neon)"
  - `agent-log/2026-12-07-1037Z-ada-crate-core-runtime.md:4`: "T3 Code with the Antigravity harness, Gemini 4 Neon (delegated from Orchestrator Neon)"
  - `agent-log/2026-12-07-1136Z-ada-s1-main.md:4`: "T3 Code with the Antigravity harness, Gemini 4 Neon (delegated from Orchestrator Neon)"
- **Finding:** The account is attributed and quoted faithfully. The records support it for the implementation sessions (`people/alef-ada-role-sessions`), but two things conflict with it or leave it unproved. Three design sessions name both the controller and the test driver role; they wrote no code, yet AGENTS.md asks each session to work for one role only. On 2026-12-07 one orchestrator session delegated sub-agents in three roles (oracles for #136, test driver for #137 to #139, controller for #140 to #145), and no log entry records that orchestrator's role or what context it held. The author should decide whether the claim keeps the account alone or adds what the records show.
- **Resolution:** published unchanged, as attributed testimony in his own wording. What the records add is a new claim beside it, `people/ada-orchestrator-roles` (`9a86208`): a design session of 2026-12-07 named both owner roles, and sub-agents delegated from one orchestrator name worked in three roles, with no entry for the orchestrator's own role. The first re-review, of `9a86208`, found the claim said one orchestrator session where the records show one shared name; `d93265d` narrowed it, and the re-review of `d93265d`: supported.

## people/alef-spark-throughout

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-06-1555Z-ada-spark-throughout.md:7`: "make it prove as much as it can, with SPARK everywhere"
  - `docs/adr/0014-ada-implementation-is-spark-throughout.md:5`: "Every unit has `SPARK_Mode => On`: messages, timing, run context, bounded queues, the three controllers, the fake hardware, the scenario reader and the environment. … Only three boundary bodies have `SPARK_Mode => Off`, each behind a SPARK spec with its `Global` contract … The AUnit test code is not SPARK."
  - `docs/adr/0014-ada-implementation-is-spark-throughout.md:15`: "the owner chose gold everywhere, phased last"
- **Finding:** None. "Throughout" is the ADR's own word. Its stated exceptions are the non-SPARK AUnit tests and three `SPARK_Mode => Off` boundary bodies (file opening, process exit, the launcher), each behind a SPARK spec; the last two serve the test driver, so "test driver included" holds for its SPARK specs, not for those bodies.
- **Resolution:** published unchanged.

## people/alef-safety-checker-timing

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:3`: "Alef Keuffer, test driver role (the shared checker is test tooling; no controller code exists)"
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:11`: "The first timing helper put every line of an expected log with no `after` bounds at 0 ms, so P10 failed on six correct expected logs."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:15`: "the test that runs every gapless expected log for the first; the spec review sub-agent for the others."
  - Commit `779e96d`, 2026-12-02T17:41:33Z, the first commit of PR #35 (created 2026-12-02T17:46Z): its `timed` helper already times "`Timeout` no sooner than its `StartTimer` set it (D15)", and its test `test_every_gapless_expected_log_is_safe` is present.
- **Finding:** None. The log entry does not say the helper was fixed before the pull request; the first commit of PR #35, which already holds the fixed helper, establishes it.
- **Resolution:** published unchanged.

## people/alef-proof-asserts-question

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:7`: "Why did `ada-prove` fail on `#208`? Are `pragma Assert`s cheating? Then: add the fixes that are not cheating, so that CI passes and `ada-prove` gets faster. Then: CI failed again; continue."
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:9`: "on CI, GNATprove left the second loop invariant of `Format_Bridge_Ms` (`log_writer.adb`) unproved (`medium`)"
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:10`: "two ghost constants (`Old_Buf`, `Old_Rem`) and seven `pragma Assert`s, each proved by GNATprove … Zero `pragma Assume`, zero `pragma Annotate`, level 2."
  - `RETROSPECTIVE.md:87` (testimony, Alef Keuffer's personal reflection): "A second session added ghost constants and asserts, each proved, and the invariant then took one step. My question in that session was whether those asserts were cheating."
- **Finding:** The accounts differ on the order. The retrospective says the asserts were added, then questioned. The session's prompt summary puts the question before the fixes ("Then: add the fixes that are not cheating"), so the asserts may only have been proposed when asked about. "the agent's proposed asserts" fits both. The rest (the unproved loop invariant, each assert proved, no assumption, PR #208) is supported.
- **Resolution:** narrowed in `9a86208`: "the agent's proposed asserts", which fits both orders. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/alef-ada-stack

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:10` (testimony, the team's shared section): "Our deepest stack reached 12 pull requests (Ada, [#152](…/pull/152) to [#163](…/pull/163)). Each PR stayed small enough for one agent session to review against the specification."
  - GitHub, the base branch of each pull request: #149 into `main`, then #150, #152, #153, #154, #155, #156, #157, #158, #159, #162 and #163, each into the previous one's branch: 12 pull requests, the longest chain among all of the repository's pull requests (the next is #243 to #251, 9).
  - GitHub: #160 and #161 are issues, not pull requests; #151 does not exist.
  - GitHub, sizes: #150 adds 4670 lines and #152 adds 2118; #155 to #163 have no GitHub review.
- **Finding:** "Deepest" and the count of 12 hold, but the range does not: the stack runs from #149 to #163, and #152 to #163 holds only 10 pull requests (#160 and #161 are issues). The same wrong range is in `RETROSPECTIVE.md:10`. "Each small enough for one review session" is testimony: no record shows one agent review session per pull request, and #150 (4670 lines added) is large; attribute it to the retrospective or drop it.
- **Resolution:** narrowed in `9a86208`: the wrong range is dropped, and "small enough for one agent session to review" is the team's account. `RETROSPECTIVE.md:10` keeps its range, as the students wrote it. Re-review of `9a86208` in a fresh context for this scope: supported.

## corrections/safety-checker-timing-helper

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:3`–`4`: "Alef Keuffer, test driver role" and "Claude Code (Claude Opus 5.5)"
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:11`: "The first timing helper put every line of an expected log with no `after` bounds at 0 ms, so P10 failed on six correct expected logs."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:12`: "The checker failed P10 on an `Out(Road, Release)` with no road light red before it, a rule SPEC.md does not state."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:13`: "It accepted received copies (`In(Span, Request)`), which SPEC.md, section 3.1, leaves out of the actual log."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:14`: "It stopped at the first unreadable file in `--dir`."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:15`–`16`: "the test that runs every gapless expected log for the first; the spec review sub-agent for the others." and "the helper also times each `Timeout` no sooner than its `StartTimer` (D15). The three checker faults are fixed, each with a test."
  - `AGENT_LOG.md:25`: "#11: Add the shared Python safety checker | corrected"
  - GitHub, PR #35: commits `779e96d`, `89da0dd` ("Apply review fixes and log the session"), `eb37866`, `5ea15c8`; merged 2026-12-02T18:45Z.
- **Finding:** None.
- **Resolution:** published unchanged.

## corrections/gnatprove-near-the-limit

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:11`: "`actions/cache` saves only on success, so the failed run saved nothing for its rerun. `.github/workflows/ada.yml` now restores with `actions/cache/restore@v4` and saves with `actions/cache/save@v4` under `if: always()`"
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:13`: "The next CI run failed on another check near the limit: `Format_Line`'s contract case (`medium: contract case might fail`, provers reached the time limit). … A new expression function `Line_Of (Msg, Bridge_Ms)` … makes each case a match of two identical calls"
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:14`: "The same run confirmed that the cache save on failure works"
  - `agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md:17`–`18`: "It reported the first push as fixing CI after checking only the one VC that had failed. The next CI run failed on another VC that was close to the limit." and "CI on PR `#208`, reported by the student; then a scan of every VC's proof attempts."
  - GitHub, PR #208: commits `4661fb7` (ghost steps), `dc85b55` and `52f0c3e` ("ci(ada): save the GNATprove cache when the proof fails") all at 2026-12-10T20:49:12Z, then `a4694d8` ("prove Format_Line's contract cases through one Line_Of") at 21:11:46Z.
- **Finding:** The claim, proposal, defect and detection are supported. The resolution is not, in part: the cache saved on failure was pushed with the first fix, before the second CI failure, to speed up reruns; it does not resolve this defect. Only `Line_Of` and the scan of every VC's proof attempts answer it. Drop the cache from the resolution, or say it came in the same pull request for another reason.
- **Resolution:** corrected in `9a86208`: the cache saved on failure is now a separate change of the same pull request that does not address this defect. Re-review of `9a86208` in a fresh context for this scope: supported.
