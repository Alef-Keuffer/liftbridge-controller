# Java claims

- **Revision:** `3893561af2d66472879f394ce5385bbb298f2be0`, 2026-12-16. The
  GitHub pull requests, their comments and the issues were read on
  2026-12-16, after that revision.
- **Context:** a fresh agent session dedicated to this scope, which read
  no other review record (`ada.md`, `rust.md` and `shared.md` did not
  exist at the revision). Its log entry is
  `agent-log/2026-12-16-2304Z-java-claims-reviewed.md`.
- **Re-review:** a changed wording of a claim marked `partly supported`
  below needs re-review against the passages its section quotes. A change
  to `RETROSPECTIVE.md:99–119` or to a cited agent-log entry needs
  re-review of every claim that quotes it.

Scope: every claim with lane `Java` in `showcase/process/claims.json`,
`showcase/process/corrections/claims.json` and
`showcase/process/people/claims.json`, in that order: 17 claims.

## timeline/java-plan

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-07-1452Z-java-implementation-plan.md:5`: "Draft `java/implementation-plan.md` breaking the Java 21 implementation into small, single-role, isolated agent sessions starting with GitHub issue creation"
  - `AGENT_LOG.md:57`: "| 12-07 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | Java implementation plan written for isolated agent sessions | accepted |"
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/java-give-up-race

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:71`: "| 12-08 | Diogo Ferreira | Antigravity, Gemini 4 Neon (Medium) | none | Java give-up race (S3), combined stress (S20), T19 unit test, and final scenariocheck cutover (#178) | accepted |"
  - `agent-log/2026-12-08-2148Z-java-s3-s20-cutover.md:10`: "Implemented `T19` (`Confirming` + `ChannelOccupied` → `Passing`, preserving `waiting` and `confirmed`, with no outputs and no `StopTimer`), completing all 35/35 active transitions across M1–M3."
  - PR #188, `mergedAt` 2026-12-10T11:03:35Z (GitHub).
- **Finding:** None. The dated session did the work on 2026-12-08 on its
  stacked branch; the cutover reached `main` with PR #188 on 2026-12-10,
  after the review fixes of 2026-12-09. The date follows the agent-log
  entry, as every timeline claim does.
- **Resolution:** published unchanged.

## timeline/java-driver-review-fixes

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md:5`: "Apply the PR `#179` restack adaptations and all 10 review fixes from `Alef-Keuffer` on PR `#181`"
  - `AGENT_LOG.md:77`: "| 12-09 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | #179: PR #181 Java test driver review fixes (#171) | corrected |"
  - PR #181 comment by artmear, 2026-12-09T19:31:16Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7563255811): "**Speculative Generality, `BridgeTest.java:137-140`**: the `PYTHON` environment-variable override for the interpreter is not asked for by TEST.md section 3.2"
  - `java/src/test/java/liftbridge/BridgeTest.java:125`: "String python = Optional.ofNullable(System.getenv("PYTHON"))"
  - PR #181 comment by diogo-febra-ferreira, 2026-12-09T21:35:05Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7566567408): "Addressed all review feedback on PR #181"
- **Finding:** None. The claim credits the fixes to Alef Keuffer, as the
  entry does. Note for the author: artmear's two reviews of PR #181 also
  preceded the session, and Diogo's PR comment says "all review feedback",
  but at least one finding only artmear raised was not applied: the
  `PYTHON` override is still in `BridgeTest.java` at the revision. Do not
  widen the claim to artmear's review.
- **Resolution:** published unchanged.

## corrections/java-waiting-cars-and-run-limit

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md:13`: "ran the waiting-car `continue` path before checking `RUN_LIMIT` (allowing an infinite retry loop past `RUN_LIMIT`), appended `Stopped` cars to the back of `waitingCars` via `addLast` (breaking FIFO arrival order behind later arrivals)"
  - `agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md:14`: "- **Caught by:** PR review by Alef-Keuffer on PR `#181`."
  - `agent-log/2026-12-08-1758Z-java-scenario-driver-harness.md:3–4`: "Diogo Ferreira (`diogo-febra-ferreira`), role: `test driver`" and "Antigravity, Gemini 4 Neon (Medium); skills: none"
  - `TEST.md:81`: "A run that has not ended `RUN_LIMIT` = 300 000 ms after the last time in its scenario file stops there and fails"
  - PR #181 comment by Alef-Keuffer, 2026-12-09T07:37:39Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7543951751): "`RUN_LIMIT` does not end the waiting-car path." and "A `Stopped` car loses its place. `handleRoadReply` does `waitingCars.addLast(car)`, so the next `Green` sends a later arrival first."
  - PR #181 comment by artmear, 2026-12-09T19:33:11Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7563306296): "On a road `Stopped`, the car goes to the back of `waitingCars` (`addLast`), behind cars that arrived after it." and "`RUN_LIMIT` is not enforced on the waiting-car path." and "_Automated review by Claude Code (code-review skill)._"
  - Commit `8b481f4` (on `main`), "fix(java): fix RUN_LIMIT waiting-car check, FIFO Stopped ordering, …", adds `PriorityQueue<CarTracker> waiting = new PriorityQueue<>(ARRIVAL_ORDER)`; commit `af8e6ff` (on `main`) adds `stoppedCarsKeepArrivalOrderAcrossMultipleInFlightEnters`.
- **Finding:** None. The entry names commits `dd65cd7` and `f7a80fd`,
  which are not on `main`; the claim links their rebased copies
  `8b481f4` and `af8e6ff`, which carry the same subjects. artmear's
  review adds that the log was not affected ("`Enter` carries no car id");
  the claim does not say otherwise.
- **Resolution:** published unchanged.

## corrections/java-t20-confirmation

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md:14`: "dropped `confirmed = true` on `Confirming` + `SignalRed` when `waiting == true` while tagging the whole arm `T20`"
  - `agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md:15`: "- **Caught by:** PR review by Alef-Keuffer (and artmear)."
  - `agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md:9`: "`T20` now applies `state.withConfirmed(true)` unconditionally before entering `boatWaits(...)`"
  - `SPEC.md:401–402`: "Confirming --> boatWaits: T20 SignalRed / confirmed = true" and "boatWaits --> Waiting: T24 [waiting] / Request, Release"
  - `SPEC.md:519`: "| D14 | Messages with no transition in the current state are ignored, and still logged."
  - `scenarios/s2_give_up.txt:5`: "boat 1 at 0 turns back at 10000", the only boat, so no boat waits.
  - PR #184 comment by Alef-Keuffer, 2026-12-09T07:37:25Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/184#issuecomment-7543946277): "**(a) Partial, since fixed.** In this PR, `T20` when `waiting == true` was not implemented." and "Fixed in https://github.com/Alef-Keuffer/liftbridge-controller/pull/186, commit `46451c0`, `RiverController.java`." and "`S2` turns back first, so `waiting` is false and that scenario does not catch this."
  - Commit `46451c0` (not on `main`), 2026-12-08T20:45:08Z, "feat(java): implement T22, T24, T30, T31, T32, and T34 for boat contention and MinOpen"; its rebased copy `eb7d7ac` is on `main`.
  - Commit `746a84d` (on `main`): `case Confirming -> boatWaits(state.withConfirmed(true));`
- **Finding:** The defect, detection and fix match the sources, and S2
  has one boat, so it does not reach the path. What the claim leaves out:
  the review itself reports the gap as "since fixed" upstack, by commit
  `46451c0` of PR #186, written in Diogo's controller session for #176 on
  2026-12-08, before any review. The review-fix session of 2026-12-09 then
  set `confirmed` in #184 itself (`746a84d`). The resolution's wording
  "PR #186 added T24's Request, then Release" is right; a reader may still
  take the review-fix session as the first fix. The claim's `note` field
  is accurate: `ef578bb` is not in the repository at the revision.
- **Resolution:** corrected in `9a86208`: the resolution now says PR #186 had already set `confirmed` upstack, in a controller session before the review, and the review-fix session then closed the gap in PR #184. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/alef-reviewed-java

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md:5`: "all 10 review fixes from `Alef-Keuffer` on PR `#181`"
  - `agent-log/2026-12-09-2216Z-pr183-java-s1-review-fixes.md:18`: "- **Caught by:** PR review by `Alef-Keuffer` and `artmear`."
  - GitHub: Alef-Keuffer commented on PRs #168, #179 and #181 to #188 between 2026-12-09T07:33:56Z and 07:37:53Z, and approved #168 at 07:12:58Z.
- **Finding:** None. The PRs' comments establish the reviews
  independently of the entries.
- **Resolution:** published unchanged.

## people/diogo-java-ownership

- **Verdict:** supported
- **Sources:**
  - `docs/adr/0007-three-implementations-one-owner-each.md:8`: "| `java/` | Java 21 | Diogo Ferreira | JUnit 5 | `javac -Xlint:all -Werror`, as in the airlock, and SpotBugs |"
  - The ADR was added in commit `da37ab0`, 2026-12-02T19:47:52Z.
  - `RETROSPECTIVE.md:99` (testimony, Diogo Ferreira): "I owned the Java 21 implementation"
- **Finding:** None.
- **Resolution:** published unchanged.

## people/diogo-java-tickets-to-cutover

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:62`: "| 12-08 | Diogo Ferreira | Antigravity (Gemini 4 Neon) | none | Created GitHub issues for the Java implementation (#169–#178) | accepted |"
  - `AGENT_LOG.md:71`: "Java give-up race (S3), combined stress (S20), T19 unit test, and final scenariocheck cutover (#178)"
  - GitHub: issues #169 to #178 were all opened by diogo-febra-ferreira on 2026-12-08 between 16:38:26Z and 16:46:14Z.
- **Finding:** None. As for `timeline/java-give-up-race`, the cutover is
  dated by its session; it merged on 2026-12-10 (PR #188).
- **Resolution:** published unchanged.

## people/diogo-console-visualizer

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-10-1228Z-java-console-visualizer.md:5`: "add an opt-in live console simulation visualizer and standalone `BridgeConsole` CLI for the Java test driver"
  - GitHub: issue #230 opened by diogo-febra-ferreira on 2026-12-10T12:10:10Z; PR #231 "feat(java): live console simulation visualizer (#230)" merged on 2026-12-10T22:29:32Z.
- **Finding:** None. `AGENT_LOG.md` has no row for this session at the
  revision; the claim cites the entry, which is enough.
- **Resolution:** published unchanged.

## people/diogo-antigravity-without-skills

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:99` (testimony, Diogo Ferreira): "ran my sessions in Antigravity without external skills"
  - `RETROSPECTIVE.md:109` (testimony, Diogo Ferreira): "I ran every session without skills"
  - `RETROSPECTIVE.md:119` (testimony, Diogo Ferreira): "I noticed a huge difference in quality when moving from the free tier of GitHub Copilot to the Plus plan in Gemini (Antigravity)"
  - `agent-log/2026-12-10-1228Z-java-console-visualizer.md:4`: "- **Tools:** Antigravity (Gemini 4 Carbon), `config:pr`"
  - Every other Java entry of Diogo's (2026-12-07 to 2026-12-09) gives Antigravity and "no skill", "skills: none" or "no skills invoked" in its **Tools** line.
- **Finding:** The claim is attributed testimony, and the agent-log
  entries confirm it for every Java session up to 2026-12-09. Two
  passages conflict with "without skills" and "in Antigravity": the
  2026-12-10 entry for #230 names a `config:pr` skill, and Diogo's own
  reflection mentions moving from GitHub Copilot's free tier, though no
  entry records a Copilot session. Narrow the claim to the sessions the
  entries record, or say what `config:pr` was.
- **Resolution:** narrowed in `9a86208` and `add207d`: attributed to his reflection, with the `config:pr` entry and the move from GitHub Copilot's free tier (`RETROSPECTIVE.md:119`) cited beside it. The first re-review left the Copilot point open; the second, of `add207d`: supported.

## people/diogo-plan-single-role-sessions

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-07-1452Z-java-implementation-plan.md:5`: "breaking the Java 21 implementation into small, single-role, isolated agent sessions"
  - No earlier agent-log entry by Diogo concerns Java; his two earlier entries (`2026-12-03-1305Z-drop-clearance-time.md`, `2026-12-03-1350Z-scenariocheck.md`) are shared sessions run by Alef Keuffer.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/diogo-java-role-sessions

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-08-1714Z-java-scaffold-runtime-hardware.md:3`: "role: `test driver`"
  - `agent-log/2026-12-08-1758Z-java-scenario-driver-harness.md:3` and `agent-log/2026-12-08-1839Z-java-ci-job.md:3`: "role: `test driver`"
  - `agent-log/2026-12-08-1917Z-java-s1-main-t35.md:3`: "role: `controller`"; likewise the S2, S5/S16, contention, faults and S3/S20 entries of 2026-12-08.
  - `agent-log/2026-12-07-1452Z-java-implementation-plan.md:3`: "Diogo Ferreira, no bridge role (planning session for `java/implementation-plan.md`; no controller or test code written)"; `2026-12-08-1258Z-java-plan-review-fixes.md`, `2026-12-08-1648Z-java-tickets-created.md` and `2026-12-09-1901Z-pr168-java-plan-review-fixes.md` also say "no bridge role".
- **Finding:** The list of roles (test driver for the scaffold, scenario
  driver and CI; controller for the scenario groups) is right. "His Java
  sessions name one agent role each" is too wide: four Java sessions
  (the plan, its two review fixes and the ticket creation) name no bridge
  role. Narrow to his implementation sessions.
- **Resolution:** narrowed in `9a86208` to his implementation sessions. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/diogo-review-found-desyncs

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:112` (testimony, Diogo Ferreira): "Runtime and driver bugs hidden behind passing tests" … "and appended `Stopped` cars to the back of the waiting list instead of preserving arrival order."
  - `RETROSPECTIVE.md:107` (testimony, Diogo Ferreira): "Peer reviews on my stacked PRs caught what looked correct when I first checked but was in fact not agreeing with the specs."
  - `RETROSPECTIVE.md:41`: "broken waiting-car arrival order on `Stopped` replies; caught by PR reviews and fixed before merging"
  - PR #181 comments by Alef-Keuffer (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7543951751) and artmear (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7563306296), quoted under `corrections/java-waiting-cars-and-run-limit`.
  - Commit `8b481f4`, 2026-12-10T00:16:27Z, before PR #181 merged at 2026-12-10T10:58:36Z.
- **Finding:** The waiting-car defect, its discovery by review and its
  fix before the merge are established by the PR and the commits, apart
  from the testimony. "Passed its tests" is testimony only and overstates
  the record: at the PR's head every scenario was still `PENDING` (Alef's
  standards review of #181: "`BridgeTest` declared `Verifies: S1–S21`
  while every scenario was `PENDING` and `scenariocheck` was skipped"), so
  no scenario judged the driver. Attribute "passed its tests" to Diogo's
  reflection, or say no test covered the waiting-car order.
- **Resolution:** narrowed in `9a86208`: attributed to his reflection, with "looked correct" from `RETROSPECTIVE.md:107` in place of "passed its tests". Re-review of `9a86208` in a fresh context for this scope: supported.

## people/diogo-run-limit-and-t20

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md:13`: "allowing an infinite retry loop past `RUN_LIMIT`"
  - `agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md:14`: "dropped `confirmed = true` on `Confirming` + `SignalRed` when `waiting == true`"
  - PR #181 comment by Alef-Keuffer (https://github.com/Alef-Keuffer/liftbridge-controller/pull/181#issuecomment-7543951751): "`RUN_LIMIT` does not end the waiting-car path."
  - PR #184 comment by Alef-Keuffer (https://github.com/Alef-Keuffer/liftbridge-controller/pull/184#issuecomment-7543946277): "**(a) Partial, since fixed.**" and "Fixed in https://github.com/Alef-Keuffer/liftbridge-controller/pull/186, commit `46451c0`"
- **Finding:** Both findings and both reviewers are right. "Diogo
  Ferreira's review-fix sessions corrected both" holds for the run limit
  (`8b481f4`). For T20, the first fix came from a controller session
  before the review, as found under `corrections/java-t20-confirmation`.
  Say that the T20 gap was found on #184 after a later PR of the stack
  had already closed it.
- **Resolution:** corrected in `9a86208`: the review-fix session is credited with the run limit; the T20 gap had already been closed by a later pull request of the stack before PR #184 was fixed too. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/diogo-java-ci-path-filter

- **Verdict:** partly supported
- **Sources:**
  - `AGENT_LOG.md:78`: "PR #182 Java CI workflow migration to path-filtered java.yml (#172)"
  - `agent-log/2026-12-09-2146Z-pr182-java-ci-workflow-split.md:5`: "Update PR `#182`" and "after rebasing Stack 180 onto `origin/main` (which includes PR `#196` / issue `#195` splitting CI into one path-filtered workflow per job group)"
  - `agent-log/2026-12-09-2146Z-pr182-java-ci-workflow-split.md:6`: "PR `#182` review comments from `Alef-Keuffer` and `artmear`"
  - PR #182 comment by artmear, 2026-12-09T19:30:19Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/182#issuecomment-7563230427): "the `java` job goes into the unfiltered `ci.yml` (hard violation against `main`)"
  - PR #182 comments by Alef-Keuffer, 2026-12-09T07:33:57Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/182#issuecomment-7543863822) and 07:35:07Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/182#issuecomment-7543890852): "No findings." and "No documented-standard violations."
  - PR #182 comment by diogo-febra-ferreira, 2026-12-09T22:03:21Z (https://github.com/Alef-Keuffer/liftbridge-controller/pull/182#issuecomment-7567275921): "after rebasing Stack #180 onto `origin/main` (`79f34a2`, which includes PR #196 / issue #195 splitting CI into path-filtered workflows)"
- **Finding:** The move happened after the reviews, and artmear's review
  asked for it, but the sources give two causes. The entry and Diogo's PR
  comment name the rebase onto `main`, whose split of CI forced the move;
  Alef's reviews of #182 raised nothing about it, though the entry cites
  "review comments from `Alef-Keuffer` and `artmear`". Say the move
  followed the split of CI on `main` (#195), which artmear's review also
  asked for.
- **Resolution:** corrected in `9a86208`: the move followed the split of CI on main (#195), which artmear's review also asked for; the cited line is now the rebase. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/diogo-prs-reviewed

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-09-2322Z-pr186-java-contention-review-fixes.md:20`: "- **Caught by:** PR review by Alef-Keuffer and artmear."
  - `AGENT_LOG.md:80–85`: one row each, "PR #183 Java S1 controller review fixes (#173)" to "PR #188 Java S3/S20 cutover review fixes (#178)", all `corrected`.
  - GitHub: each of PRs #183 to #188 has two comments by Alef-Keuffer (2026-12-09, 07:33Z–07:38Z) and two by artmear (2026-12-09, 19:30Z–19:34Z), then a reply by diogo-febra-ferreira.
- **Finding:** None. The reviews are PR comments, not GitHub review
  objects; artmear's end "_Automated review by Claude Code (code-review
  skill)._".
- **Resolution:** published unchanged.

## people/diogo-account-review-bottleneck

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:107` (testimony, Diogo Ferreira): "It seems that human review is the real bottleneck rather than code generation."
  - `RETROSPECTIVE.md:103` (testimony, Diogo Ferreira): "Having to manage the Java implementation showed me how much faster and simpler agentic coding becomes once the documentation is well defined from the start."
- **Finding:** Testimony, attributed as "In his reflection", but the
  source hedges ("It seems that") and the claim states it flat. Keep the
  hedge, since Q42 asks to preserve the wording of personal accounts.
- **Resolution:** narrowed in `9a86208`: "it seems that" is kept from his reflection. Re-review of `9a86208` in a fresh context for this scope: supported.

