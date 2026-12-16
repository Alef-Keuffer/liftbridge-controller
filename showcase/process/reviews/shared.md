# Shared claims: chronology, specification evolution, practices, assignment alignment and counts

- **Revision:** `3893561af2d66472879f394ce5385bbb298f2be0`, 2026-12-16T22:59:56Z. The claims and every `path:line` below were read at this revision. GitHub records (pull requests, reviews, comments, issues) were read on 2026-12-16 and are cited by URL.
- **Context:** a fresh agent session dedicated to this scope (#317), run outside GitHub Actions, which read none of the Ada/SPARK, Java or Rust review records (none existed at the revision). Agent-log entry: `agent-log/2026-12-16-2308Z-shared-claims-reviewed.md`.

Scope: every claim with lane `Shared` in `showcase/process/claims.json`, `showcase/process/people/claims.json` and `showcase/process/corrections/claims.json`, in that order; then the give-up page (`showcase/process/give-up/index.html`), whose passages have no claim ids; then the counts and the observations that belong to no single claim. Claims of the Ada/SPARK, Java and Rust lanes are left to their own reviews (#314–#316).

`testimony` marks a first-person account: an agent-log entry's own summary of its session, a row of AGENT_LOG.md drafted from those entries, a reflection in RETROSPECTIVE.md, or a decision a student reports in a grilling record. Git history, GitHub records and the content of files are established facts.

## timeline/first-decisions-grilled

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-11-26-1138Z-initial-decisions-recorded.md:5` (testimony): "Settle the decisions that shape SPEC.md, TEST.md and the process, from 2026-11-12 to 2026-11-26, before any spec or code."
  - `agent-log/2026-11-26-1138Z-initial-decisions-recorded.md:8` (testimony): "[GLOSSARY.md](../GLOSSARY.md), ADRs [0001](../docs/adr/0001-span-controller-drives-the-span.md) to [0005](../docs/adr/0005-shared-safety-checker.md), and the [grilling record](../docs/grilling/2026-11-26-initial-decisions.md), merged in #1."
  - git: `1738ceb` (2026-11-26 11:38:43Z, Alef Keuffer) "Record initial decisions: glossary, ADRs 0001-0005, grilling record". The only earlier SPEC.md content is `ecbf18f` (11:38:38Z, Diogo Ferreira) "Add required file templates": section headings with the brief's instructions, no requirement. No implementation folder exists before `4e0a817` (2026-12-02).
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/agents-md-and-log

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-11-26-1210Z-agents-md-and-log.md:5` (testimony): "Issue #4: one complete AGENTS.md for every tool, and the agent log in the LES two-layer convention."
  - `AGENTS.md:3`: "Every tool reads this one file: Copilot directly, Claude Code through `CLAUDE.md`."
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/s1-oracle-session

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md:5` (testimony): "the main scenario S1 as an independent oracle, a scenario file and its complete expected log, written from SPEC.md alone."
  - `agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md:6` (testimony): "the issue, GLOSSARY.md, SPEC.md and TEST.md as left by #6, the grilling record, the previous agent-log entry, the airlock's `TEST.md` (sections 2 and 3), its `scenarios/s1_main.txt`, `s1_main.expected.txt` and `s2_stuck_closing.txt`, and `tracecheck/README.md`. No implementation folder was opened, the airlock's included."
  - `agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md:3` (testimony): "Alef Keuffer, oracles role"
- **Finding:** "from SPEC.md alone" is the goal as the entry states it. The same entry's context shows the session also read TEST.md, the glossary, the grilling record and the airlock's example scenarios and expected log. None of these is code, so the oracle claim stands, but "alone" overstates. Narrow it to "from SPEC.md and TEST.md, with no implementation opened" (AGENTS.md:21's own wording).
- **Resolution:** narrowed in `9a86208`: "from SPEC.md and TEST.md, with no implementation folder opened", each cited from the entry. Re-review of `9a86208` in a fresh context for this scope: supported.

## timeline/shared-safety-checker

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:5` (testimony): "Issue #11: a shared Python checker, next to tracecheck, that reads an actual log whole and reports every violation of the safety properties (D10, ADR-0005)."
  - `AGENT_LOG.md:25` (testimony): "#11: Add the shared Python safety checker | corrected"
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/35: opened by Alef-Keuffer 2026-12-02T17:46:06Z, merged 18:45:51Z.
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/three-languages-one-owner

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:27` (testimony): "#12: Choose the implementation languages: Rust, Java and Ada/SPARK | corrected"
  - `docs/adr/0007-three-implementations-one-owner-each.md:1`: "# Three implementations, in Rust, Java and Ada/SPARK, one owner each"
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/spec-hardening-grilling

- **Verdict:** supported
- **Sources:**
  - count: 29 files in `agent-log/` start with `2026-12-03-` at the revision, which matches `count.value` 29.
  - `agent-log/2026-12-03-1755Z-spec-hardening-and-freeze.md:3` (testimony): "Alef, oracles"
  - `agent-log/2026-12-03-1755Z-spec-hardening-and-freeze.md:8` (testimony): "Recorded Q1–Q18 in [docs/grilling/2026-12-03-spec-hardening-and-freeze.md](../docs/grilling/2026-12-03-spec-hardening-and-freeze.md) and [docs/adr/0012-tla-model-and-safety-only-checker.md](../docs/adr/0012-tla-model-and-safety-only-checker.md)"
  - `docs/adr/0012-tla-model-and-safety-only-checker.md:1`: "# Verify the protocol in TLA+, keep `safetycheck/` safety-only, and freeze the spec"
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/tla-model-checked

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-03-1816Z-tla-pre-freeze-gate.md:8` (testimony): "Added [model/LiftBridge.tla](../model/LiftBridge.tla) and [model/LiftBridge.cfg](../model/LiftBridge.cfg) modelling M1–M3, single-thread FIFO road/river/span hardware, nondeterministic timers, cars, boats, and movement faults (`T1`–`T36`, excluding withdrawn `T21`). Verified with TLC (`v1.7.4`, 5,400 distinct states, depth 45)"
  - git: `f94ba19` (2026-12-03 18:16:41Z) "Add TLA+ pre-freeze model, TLC CI job, and agent log (#92)".
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/pre-freeze-scenarios

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-06-1344Z-scenarios-s16-to-s21.md:3` (testimony): "Alef Keuffer, oracles"
  - `agent-log/2026-12-06-1344Z-scenarios-s16-to-s21.md:5` (testimony): "Author the six additive pre-freeze coverage scenarios (`S16`–`S21`: `.txt` and gapless `.expected.txt`)"
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/pre-freeze-gate

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:8` (testimony): "The TLA+ pre-freeze gate ([ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md)) froze the controllers' state machines on 2026-12-06 and 2026-12-07, while the implementations were already under way."
  - `agent-log/2026-12-06-1321Z-spec-and-test-pre-freeze-pass.md:5` (testimony): "Implement issue `#88` end-to-end across [GLOSSARY.md](../GLOSSARY.md), [SPEC.md](../SPEC.md), and [TEST.md](../TEST.md) before the spec freeze"
  - `agent-log/2026-12-07-0651Z-rust-tickets-reformulated.md:5` (testimony): "Bring the Rust tickets (#24 to #32) in line with SPEC.md and TEST.md as frozen by ADR-0012"
  - git, first commit in each implementation folder: `rust/` `4e0a817` 2026-12-02 09:09Z; `ada/` `4abfa95` 2026-12-07 10:40Z; `java/` `1217544` 2026-12-07 16:37Z. Last pre-freeze changes: `model/` `7f9ac7f` 2026-12-06 14:27Z; `SPEC.md` `d99de2d` 2026-12-07 10:11Z (#136, runtime wording for Ada/SPARK).
- **Finding:** The dates agree with the records. The only source is the team's retrospective. "the implementations were already under way" holds only for Rust: on 2026-12-06 neither `ada/` nor `java/` existed, and both started on 2026-12-07, during the second day of the freeze. Narrow it to "while the Rust implementation was already under way", and cite the commits or the #88 entry beside the retrospective.
- **Resolution:** narrowed in `9a86208` to the Rust implementation, citing the retrospective's Rust skeleton. Re-review of `9a86208` in a fresh context for this scope: supported. The `ada/` and `java/` commits of 2026-12-07 are not cited: a dated record of another day cannot be evidence for this claim's date.

## timeline/showcase-frontend

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:79` (testimony): "#210: Showcase frontend built: replay player, traceability, model page, TLA+ demos, live mode | accepted"
- **Finding:** None.
- **Resolution:** published unchanged.

## timeline/site-for-teacher

- **Verdict:** supported
- **Sources:**
  - `docs/grilling/2026-12-16-grader-experience.md:11`: "| Q1 | Design first for a teacher reviewing the project independently. Give the oral demonstration its own guided route. | Revises Site for grading Q1. |"
- **Finding:** None.
- **Resolution:** published unchanged.

## people/shared-documentation-phase

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:23` (testimony, the team's shared section): "The three of us collaborated on [`SPEC.md`](SPEC.md), [`TEST.md`](TEST.md), [`GLOSSARY.md`](GLOSSARY.md), and [`scenarios/`](scenarios/) during the documentation phase."
  - git, non-merge commits by author: `SPEC.md` Alef Keuffer 27, Diogo Ferreira 1 (`ecbf18f`, the template), artmear (Luís Arruda) 1 (`918ce69`, the E1 wording); `scenarios/` Alef Keuffer 24, no other author; `GLOSSARY.md` Alef Keuffer 8, artmear 1.
  - agent-log entries dated 2026-11-26 to 2026-12-06 whose Who line names Luís Arruda: 3 (`agent-log/2026-12-02-0803Z-agent-log-week-3.md`, `agent-log/2026-12-02-0817Z-e1-wording-fixed.md`, `agent-log/2026-12-02-0912Z-rust-skeleton.md`); naming Diogo Ferreira: 2, both as Alef Keuffer's coauthor (`agent-log/2026-12-03-1305Z-drop-clearance-time.md:3`, `agent-log/2026-12-03-1350Z-scenariocheck.md:3`).
  - GitHub reviews on pull requests merged before 2026-12-07 that change SPEC.md, TEST.md, GLOSSARY.md or `scenarios/`: diogo-febra-ferreira approved #15, #49, #54, #55, #58 and #64; Alef-Keuffer approved #2 (Diogo's) and #23 (Luís's).
- **Finding:** Conflicting accounts. The retrospective says the three collaborated. The records show Alef Keuffer wrote nearly all of the oracle files. Diogo Ferreira took part through one oracle grilling, the coauthored scenariocheck, and six approving reviews. Luís Arruda made one SPEC.md and GLOSSARY.md wording change, in a session that named the controller role. Attribute it as the team's account, or narrow it to who did what.
- **Resolution:** narrowed in `9a86208`: attributed as the team's account. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/specification-is-the-reference

- **Verdict:** supported
- **Sources:**
  - `AGENTS.md:5`: "SPEC.md and TEST.md are the reference: if the code and the specification disagree, stop and say so, and do not change a property to make a test pass."
  - git: the sentence first appears in `308f3af` (2026-11-26 12:00Z, "Write AGENTS.md and the agent-log convention (#4)"), which matches the claim's date.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/oracles-shared-and-reviewed

- **Verdict:** partly supported
- **Sources:**
  - `docs/adr/0007-three-implementations-one-owner-each.md:13`: "The oracles (SPEC.md, TEST.md, `scenarios/` and the expected logs) are shared by every member: anyone may write them, in an oracle session, and a member other than the author approves them in the pull request's review."
  - `AGENTS.md:32`: "The expected logs come from oracle sessions, approved in review by a member other than their author."
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/78, /pull/80, /pull/112 and /pull/113 (the expected logs for the road's minimum open time, for `SignalRed`, and S16–S21), all merged after ADR-0007 (2026-12-02): no GitHub review, merged by their author Alef-Keuffer; comments on #112 and #113 are only by Alef-Keuffer. #58 (expected logs without the clearance time) was approved by diogo-febra-ferreira. #17 (S1, 2026-11-30, under the earlier rule "approved by the oracles' owner") has no review and was merged by artmear.
- **Finding:** The rule is quoted correctly. In the People section, the present tense reads as practice, and the records contradict that practice for four of the five expected-log pull requests merged after the rule: no other member's review is on record. Present it as the plan, or say that it held for #58 and not for #78, #80, #112 and #113.
- **Resolution:** narrowed in `9a86208` to ADR-0007's plan. The practice, a review by another member for #58 but not #78, #80, #112 or #113, is reported on the verification page. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/oracles-never-see-code

- **Verdict:** partly supported
- **Sources:**
  - `AGENTS.md:21`: "Oracle sessions never see code. They write scenarios and expected logs from SPEC.md and TEST.md alone; do not open implementation folders in them."
  - `agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md:5` (testimony): "written from SPEC.md alone."
  - `agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md:6` (testimony): "No implementation folder was opened, the airlock's included."
  - git: S1 merged in #17 on 2026-11-30; the first implementation commit is `4e0a817` on 2026-12-02.
- **Finding:** "before any implementation existed" is established. "from SPEC.md alone" overstates for the reason given under `timeline/s1-oracle-session`: the session also read TEST.md, the grilling record and the airlock's example scenarios.
- **Resolution:** narrowed in `9a86208`: "from SPEC.md and TEST.md", each cited from the entry. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/three-implementations-same-oracle

- **Verdict:** supported
- **Sources:**
  - `docs/adr/0007-three-implementations-one-owner-each.md:3`: "Each student implements the controller in a language of their own, against the same SPEC.md, TEST.md, scenarios and expected logs."
- **Finding:** None.
- **Resolution:** published unchanged.

## people/no-specification-per-language

- **Verdict:** supported
- **Sources:**
  - `RETROSPECTIVE.md:129` (testimony, Luís Arruda's section from line 121): "Because SPEC.md, TEST.md and the scenario files were shared and language-independent, the same behavior was implemented in Rust, Ada and Java without rewriting the specification for each language."
  - git: no specification or scenario file is tracked under `rust/`, `java/` or `ada/`. Each implementation runs the root `scenarios/` through `scenariocheck/`.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/scenariocheck-judges-every-implementation

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-03-1350Z-scenariocheck.md:8` (testimony): "It runs `tracecheck.check` and `safetycheck.check` on each, both imported"
  - `AGENTS.md:43`: "which `scenariocheck/` runs on each implementation's actual logs as the last test of its one command (TEST.md, section 3.2)"
- **Finding:** None.
- **Resolution:** published unchanged.

## people/three-implementations-cross-check

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:3` (testimony, the team's introduction): "Running three implementations against one oracle also cross-checked the specification itself."
  - git: one SPEC.md change after the first `ada/` and `java/` commits: `d99de2d` (2026-12-07, "Align SPEC.md and TEST.md wording for Ada/SPARK Jorvik runtime (#136)").
- **Finding:** The claim is rendered as a fact, but its only source is the team's account. At the revision, I found no record of a specification defect that comparing the implementations revealed. The one later SPEC.md change aligns runtime wording for Ada/SPARK. Attribute it as the team's view, or cite an instance.
- **Resolution:** narrowed in `9a86208`: attributed as the team's view. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/plan-rotation-by-phase

- **Verdict:** supported
- **Sources:**
  - `docs/adr/0007-three-implementations-one-owner-each.md:13`: "The roles rotate once, by phase: every member worked as an oracle in the documentation phase (weeks 1 to 3), and then works as controller and test driver of their own implementation."
  - `agent-log/2026-12-02-1947Z-languages-chosen.md:9` (testimony): "the first draft said owners never rotate, against the brief (\"rotate the roles at least once\")"
  - `docs/assignment/brief.md:104`: "Split the work between the oracles (properties, scenarios, expected logs), the controller and the test driver, and rotate the roles at least once."
- **Finding:** None.
- **Resolution:** published unchanged.

## people/independence-from-sessions

- **Verdict:** supported
- **Sources:**
  - `docs/adr/0007-three-implementations-one-owner-each.md:15`: "Independence comes from sessions, not people: each agent session serves one role and names it in its log entry, oracle sessions never see code, and no session writes both an implementation's controller and its tests."
- **Finding:** None.
- **Resolution:** published unchanged.

## people/no-rotation-between-students

- **Verdict:** supported
- **Sources:**
  - `RETROSPECTIVE.md:3` (testimony): "Each of us owned one implementation of the lift bridge controller"
  - `docs/grilling/2026-12-16-grader-experience.md:39` (testimony): "Each student kept their implementation. Alef reports no rotation between students and confirms separate agent roles for Ada/SPARK."
  - git, non-merge commits by author: `rust/` artmear 20, Alef Keuffer 1 (`2b34d7c`, CI workflows); `java/` Diogo Ferreira 64, Alef Keuffer 1 (same commit); `ada/` Alef Keuffer 22, no other author.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/luis-ada-owner-showcase-tickets

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-11-0230Z-site-for-grading-built.md:3` (testimony): "Luís Arruda, test driver, working the Ada owner's test-driver tickets of #255 (no file in `ada/src/`, `java/`, `rust/`, `SPEC.md` or `scenarios/` touched)"
  - https://github.com/Alef-Keuffer/liftbridge-controller/issues/255: assigned to Alef-Keuffer; "Every child is test-driver work of the Ada owner and touches no file in `ada/src/`, `java/` or `rust/`."
  - git: no commit by artmear from 2026-12-10 to 2026-12-11 touches `ada/`, `java/`, `rust/`, `SPEC.md` or `scenarios/`.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/alef-specified-opening-and-give-up

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:16` (testimony): "#6: Specify one opening in SPEC.md | accepted"
  - `AGENT_LOG.md:18` (testimony): "#8: Specify the boat give-up and its race scenario | corrected"
  - `AGENT_LOG.md:17` (testimony): "#7: Write the main scenario S1 and its expected log | accepted"
  - git: `1432fe9` (2026-11-30, Alef Keuffer) "Specify the boat give-up and its race scenario (#8)".
- **Finding:** None.
- **Resolution:** published unchanged.

## people/alef-tla-gate

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-03-1755Z-spec-hardening-and-freeze.md:8` (testimony): "Recorded Q1–Q18 in [docs/grilling/2026-12-03-spec-hardening-and-freeze.md](../docs/grilling/2026-12-03-spec-hardening-and-freeze.md) and [docs/adr/0012-tla-model-and-safety-only-checker.md](../docs/adr/0012-tla-model-and-safety-only-checker.md)"
  - `agent-log/2026-12-03-1816Z-tla-pre-freeze-gate.md:7` (testimony): "Implement `#92` as oracles."
  - `agent-log/2026-12-03-1816Z-tla-pre-freeze-gate.md:8` (testimony): "Verified with TLC (`v1.7.4`, 5,400 distinct states, depth 45)"
- **Finding:** Two sessions are merged into one. The grilling decided on the TLA+ gate (ADR-0012). A separate session for #92, also run by Alef Keuffer, built the model and checked it with TLC. Say that the grilling "decided on" the model, as `timeline/spec-hardening-grilling` and `timeline/tla-model-checked` already keep the two apart.
- **Resolution:** corrected in `9a86208`: the grilling decided on the model; a later session of his built it and checked it with TLC. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/alef-grilling-loop

- **Verdict:** partly supported
- **Sources:**
  - `RETROSPECTIVE.md:48` (testimony): "I ran most of the agent sessions (140 of the 177 entries in [`agent-log/`](agent-log/)) and own the Ada/SPARK implementation."
  - `RETROSPECTIVE.md:52` (testimony): "Almost every piece of work went through the same loop, built on Matt Pocock's skills:"
  - count: at `92351a5` (2026-12-10 22:43Z), the commit that wrote the sentence, `agent-log/` holds 177 dated entries, and 140 of them have a Who line that starts with Alef Keuffer or "Alef,". Both numbers match.
- **Finding:** The number is established. The loop is Alef Keuffer's own account, but the claim renders it as a fact. Attribute that half ("by his account, almost all through one loop"; grader experience Q42, `docs/grilling/2026-12-16-grader-experience.md:55`). Also, the 140 are entries, not sessions: the metrics page counts entries for the same reason.
- **Resolution:** narrowed in `9a86208`: attributed as his account, in his wording ("ran most of the agent sessions"); the metrics page counts entries. Re-review of `9a86208` in a fresh context for this scope: supported.

## people/alef-safety-checker-timing

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:11` (testimony): "The first timing helper put every line of an expected log with no `after` bounds at 0 ms, so P10 failed on six correct expected logs."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:15` (testimony): "the test that runs every gapless expected log for the first; the spec review sub-agent for the others."
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/35: commits at 17:41Z and 17:43Z ("Apply review fixes and log the session (#11)"), both before the PR was opened at 17:46Z.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/alef-rejected-role-fencing

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-02-2053Z-role-fencing-rejected.md:3` (testimony): "Alef Keuffer, tooling/process review (not a bridge role)"
  - `agent-log/2026-12-02-2053Z-role-fencing-rejected.md:8` (testimony): "Closed PR #41 unmerged and Issue #39 as not planned"
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/41: author Alef-Keuffer, opened 2026-12-02T20:13Z, closed unmerged 20:52Z; all three commits by Alef-Keuffer.
  - PR #41's own entry, never merged (head `36491630bc132c620324a8ed500a90a46e8fc7d4`, `agent-log/2026-12-02-2004Z-roles-as-fenced-subagents.md`, line 3, testimony): "Alef Keuffer, no role of the bridge: agent tooling"
- **Finding:** Attribution of PR #41 is incomplete. Alef Keuffer did not only review the pull request: his own Claude Code session wrote it, for his issue #39, about an hour before he reviewed it in another tool. "he reviewed PR #41" lets a reader assume someone else proposed it. `corrections/pr-41-role-fencing` states it correctly ("opened by Alef Keuffer"). Say it here too.
- **Resolution:** corrected in `9a86208`: his own agent session opened PR #41 for his issue #39, and he reviewed it in another tool. Re-review of `9a86208` in a fresh context for this scope: supported. The authorship rests on GitHub, linked from `corrections/pr-41-role-fencing`; a People claim carries no links.

## people/alef-account-prose-authority

- **Verdict:** supported
- **Sources:**
  - `RETROSPECTIVE.md:64` (testimony): "Writing code was fast; getting the specification right took most of the project."
  - `RETROSPECTIVE.md:68` (testimony): "If I did this again, I would not make a prose document the authority."
- **Finding:** None.
- **Resolution:** published unchanged.

## people/diogo-clearance-time-grilling

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-03-1305Z-drop-clearance-time.md:3` (testimony): "Alef Keuffer, with Diogo Ferreira; oracles"
  - `agent-log/2026-12-03-1305Z-drop-clearance-time.md:8` (testimony): "GLOSSARY.md drops **Clearance time** and places the road light at the span's edge."
- **Finding:** None.
- **Resolution:** published unchanged.

## people/diogo-scenariocheck-coauthor

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-03-1350Z-scenariocheck.md:3` (testimony): "Alef Keuffer, with Diogo Ferreira as coauthor; test driver"
  - git: `bd2a625` and `8e3c8f6` (#48) carry "Co-authored-by: Diogo Ferreira". https://github.com/Alef-Keuffer/liftbridge-controller/pull/61 was approved by diogo-febra-ferreira.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/luis-give-up-wording

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-0817Z-e1-wording-fixed.md:8` (testimony): "accepted, pending the oracles' owner's approval in the pull request. [SPEC.md](../SPEC.md): E1 and D16 now separate the give-up's two outcomes"
  - git: `918ce69` (artmear, 2026-12-02) "Say that a boat passing the signal at a give-up still passes (E1, D16)". https://github.com/Alef-Keuffer/liftbridge-controller/pull/23 was approved by Alef-Keuffer.
- **Finding:** None.
- **Resolution:** published unchanged.

## people/luis-agent-log-overview

- **Verdict:** supported
- **Sources:**
  - `AGENT_LOG.md:21` (testimony): "| 12-02 | Luís Arruda | Claude Code, Opus 5.5 | none | Bring the week 3 overview of the agent log up to date | accepted |"
- **Finding:** None.
- **Resolution:** published unchanged.

## people/ada-spark-if-one-required

- **Verdict:** supported
- **Sources:**
  - `docs/grilling/2026-12-16-grader-experience.md:40` (testimony): "Alef reports the group's agreement that if a single canonical implementation is required, it is Ada/SPARK."
  - `docs/grilling/2026-12-16-grader-experience.md:51`: "Present the implementations equally and select Ada/SPARK by default for demonstrations."
- **Finding:** None.
- **Resolution:** published unchanged.

## corrections/safety-checker-timing-helper

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:3` (testimony): "Alef Keuffer, test driver role"
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:11` (testimony): "The first timing helper put every line of an expected log with no `after` bounds at 0 ms, so P10 failed on six correct expected logs."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:15` (testimony): "the test that runs every gapless expected log for the first; the spec review sub-agent for the others."
  - `agent-log/2026-12-02-1741Z-shared-safety-checker.md:16` (testimony): "the helper also times each `Timeout` no sooner than its `StartTimer` (D15). The three checker faults are fixed, each with a test."
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/35: merged 2026-12-02T18:45Z, after every commit.
- **Finding:** None.
- **Resolution:** published unchanged.

## corrections/pr-41-role-fencing

- **Verdict:** supported
- **Sources:**
  - `docs/grilling/2026-12-02-role-fencing.md:5`: "PR #41 tried to enforce role separation by running a parent Claude Code session that spawns `oracles`, `controller`, and `test-driver` subagents, policed by a `PreToolUse` hook (`.claude/hooks/role_fence.py`)."
  - `docs/grilling/2026-12-02-role-fencing.md:6`: "Hard isolation is not possible in a shared repo where `controller` and `test-driver` compile and run the same code"
  - `docs/grilling/2026-12-02-role-fencing.md:8`: "A `.claude/` hook only runs in Claude Code, whereas the team uses multiple tools (Claude Code, T3 Code, Copilot)"
  - `docs/grilling/2026-12-02-role-fencing.md:9`: "Guessing ownership across Rust, Java, and Ada from `*controller*` / `*hardware*` / `tests/` substrings misclassified non-`tests/` test-driver files as `shared`."
  - `docs/grilling/2026-12-02-role-fencing.md:18` and `:19`: "Close PR #41 unmerged and close Issue #39 as not planned"; "Keep the tool-agnostic `Role: **oracles**.` / `Role: **controller**.` / `Role: **test driver**.` convention"
  - `agent-log/2026-12-02-2053Z-role-fencing-rejected.md:4` (testimony): "T3 Code with Antigravity (Gemini 4 Neon, Medium)"
  - `docs/adr/0007-three-implementations-one-owner-each.md:17`: "We also rejected enforcing roles via a parent Claude Code session"
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/41 (author Alef-Keuffer, closed unmerged) and /issues/39 (closed, state reason NOT_PLANNED).
- **Finding:** None.
- **Resolution:** published unchanged.

## Give-up page passages

The give-up page's "Reviewed history" passages have no claim ids, so a finding cannot cite them as `reviews/README.md` asks, and `metrics/reviewed.json` cannot record them. The page states its own revision as `data-revision="7fadd5efce89f50e0a72b30f931cc9a3e593fbeb"`. That revision is an ancestor of the one reviewed here, and none of its eight cited files changed between the two. The passages are named below by the page's heading and date.

### give-up: 30 November, issue #8

- **Verdict:** supported
- **Sources:**
  - `SPEC.md` at `1432fe9`, line 47 (the superseded draft the passage is about, so not at the revision; `…` marks elided text): "The river controller turns the boat signal red, then waits the channel clearance time, `CHANNEL_CLEARANCE`, in case a boat was passing the signal as it turned red (AS6) … The boat has lost its turn"
  - `docs/grilling/2026-11-30-boat-give-up.md:3`: "after the first draft of issue #8 (commit `1432fe9`), because \"a boat loses its turn\" was unclear."
  - `docs/grilling/2026-11-30-boat-give-up.md:12`: "A boat still at the approach when an opening ends at the give-up time gets the next opening"
  - `docs/grilling/2026-11-30-boat-give-up.md:16`: "The channel clearance time stays: `CHANNEL_CLEARANCE` = 5 s after a give-up's red"
- **Finding:** None.
- **Resolution:** published unchanged.

### give-up: 2 December, Luís Arruda

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-02-0817Z-e1-wording-fixed.md:9` (testimony): "the earlier wording, from the agent sessions of #8 and #19, said that every give-up ends with no boat passing, which contradicted E1's own previous sentence, T19, S4 and S3's third and fourth alternatives."
  - git: `918ce69` by artmear, 2026-12-02.
- **Finding:** None.
- **Resolution:** published unchanged.

### give-up: 3 December, ADR-0011

- **Verdict:** supported
- **Sources:**
  - `docs/grilling/2026-12-03-channel-starts-at-boat-signal.md:5`: "A boat slower than that is not yet seen when the river gives the span back, and the span lowers on it (P2 violated, P7 kept)."
  - `docs/grilling/2026-12-03-channel-starts-at-boat-signal.md:12`: "After a give-up the river gives the span back on `SignalRed`, with no timer."
  - `docs/adr/0011-channel-starts-at-boat-signal.md:5`: "This reverses boat give-up, Q9"
- **Finding:** None.
- **Resolution:** published unchanged.

### give-up: Reviews, Rust

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-07-0811Z-rust-give-up.md:16` (testimony): "a reachable path to breaking P2 (the span lowering on a boat)"
  - `agent-log/2026-12-07-0811Z-rust-give-up.md:17` (testimony): "It also left T24 out, so a boat still waiting at a `SignalRed` in `Confirming` left the river stuck there for good (P8)."
  - `agent-log/2026-12-07-0811Z-rust-give-up.md:20` (testimony): "the Standards axis found the P2 path, the tags and the copied choice; the Spec axis found the stall"
- **Finding:** None.
- **Resolution:** published unchanged.

### give-up: Reviews, Java

- **Verdict:** supported
- **Sources:**
  - `agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md:14` (testimony): "dropped `confirmed = true` on `Confirming` + `SignalRed` when `waiting == true` while tagging the whole arm `T20`"
  - `agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md:15` (testimony): "PR review by Alef-Keuffer (and artmear)."
  - https://github.com/Alef-Keuffer/liftbridge-controller/pull/184, comments by Alef-Keuffer (2026-12-09T07:37Z): "This PR dropped `SignalRed` instead: same state, no outputs, `confirmed` stays false." and by artmear (19:30Z): "T20's `confirmed = true` is not applied"
  - `agent-log/2026-12-08-2148Z-java-s3-s20-cutover.md:15` (testimony): "alternative 1: 0, alternative 2: 10, alternative 3: 0, alternative 4: 0"
- **Finding:** None.
- **Resolution:** published unchanged.

### give-up: Reviews, Ada/SPARK

- **Verdict:** partly supported
- **Sources:**
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:4` (testimony): "T3 Code with the Antigravity harness, Gemini 4 Neon (delegated implementation sub-agent)"
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:7` (testimony): "perform a full whole-system criterion 4 audit of M1–M3 (`T1`–`T36` excluding withdrawn `T21`), write the session agent-log entry, and leave all changes uncommitted for orchestrator review."
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:25` (testimony): "35/35 active transitions and all sneak paths conform 100% to `SPEC.md` §3.3 and `model/LiftBridge.tla` with zero discrepancies."
  - `agent-log/2026-12-07-1518Z-ada-s3-s20-t19-cutover.md:12` (testimony): "(live `T19` race path hit in alternative 3)"
- **Finding:** The prompt asked the same delegated sub-agent that wrote T19 to perform the "design review". The review is a self-audit, not an independent one, and the entry names no review of it by another context. Under the heading "Reviews that shaped the two outcomes", say so, so that it is not read beside the Rust and Java panels as an independent review.
- **Resolution:** corrected in `9a86208` and `add207d`: the panel says the design review is the sub-agent's own, not an independent one. Re-review of `9a86208` in a fresh context for this scope: supported.

## Counts

- `timeline/spec-hardening-grilling`: 29 entries on 2026-12-03, recounted at the revision. Matches.
- `showcase/process/metrics/quoted.json`, "140 of the 177 entries" (`RETROSPECTIVE.md:48`): recounted at `92351a5`, the commit that wrote it. Matches (see `people/alef-grilling-loop`).
- `showcase/process/metrics/quoted.json`, "from 239 s to 3.8 s" (`RETROSPECTIVE.md:94`): matches `agent-log/2026-12-09-2130Z-ada-proof-cache-grilling.md:8` (testimony), "a cold proof of 2720 checks takes 239 s wall (2257 s CPU), a fresh `obj/` with a filled shared cache 3.8 s".
- `showcase/process/metrics/quoted.json`, "from about 8.5 minutes to about 1.5" (`RETROSPECTIVE.md:143`): the 8.5 minutes matches `agent-log/2026-12-09-1901Z-rust-faster-scenario-runs.md:5` (testimony), "The Rust `rust` CI job took about 8.5 minutes". The entry records Rust's result as scenario runs only, at line 14 (testimony): "the scenario runs went from 484 s to 63 s". 8.5 minutes less 421 s is about 1.5 minutes, so the figure agrees, but it is derived rather than measured as a job time. The "about 1.5 minutes" at line 5 is the Ada job, not this result. Left to the Rust review (#316) to confirm against the CI runs.

## Observations

These findings belong to no single claim. The author may add claims for them or leave them out.

- **Earlier AGENTS.md (attribution).** AGENTS.md existed from `be6d98b` (2026-11-12, Alef Keuffer, agent skills). On 2026-11-26 at 11:38:29Z, Diogo Ferreira added a one-line summary of its intended content (`dde01dc`, "update agents.md"), and 9 seconds later the SPEC.md, TEST.md and RETROSPECTIVE.md templates (`ecbf18f`). These are Diogo Ferreira's first commits, and no Process claim mentions them.
- **Rust before the language decision (chronology and overlap).** The Rust skeleton (`4e0a817`, 2026-12-02 09:09Z) was committed ten hours before ADR-0007 chose the languages and owners (`agent-log/2026-12-02-1947Z-languages-chosen.md`, 19:47Z). Its context names "the issue and its comment (Rust by Luís Arruda, #24)" (`agent-log/2026-12-02-1947Z-languages-chosen.md:6`, testimony), so Rust was claimed before it was decided. The timeline shows the skeleton preceding the freeze, but not preceding the decision.
- **Assignment alignment, roles.** The brief asks to "rotate the roles at least once" (`docs/assignment/brief.md:104`). ADR-0007 counts the change of phase, oracles then implementation, as that rotation, and the grader experience record asks the site not to claim formal student rotation (`docs/grilling/2026-12-16-grader-experience.md:40`). The records give that phase change thin support for two members. Up to 2026-12-06, Luís Arruda's only oracle-file change was made in a session that named the controller role (`agent-log/2026-12-02-0817Z-e1-wording-fixed.md:3`, testimony: "Luís Arruda, controller role (a wording fix to SPEC.md and GLOSSARY.md, for the oracles' owner to approve"). Diogo Ferreira's oracle work is one grilling as coauthor and six reviews. One cross-owner role is on record: Luís Arruda worked the Ada owner's test-driver tickets for the site (#255). A reader comparing the brief with Process sees no statement of how the team reads its rotation requirement. That statement belongs to #318's "How we verified this account" or to the People section's plan-against-practice passage.
- **PR #41's authoring session.** Its agent-log entry exists only on the unmerged branch (`36491630bc132c620324a8ed500a90a46e8fc7d4`, `agent-log/2026-12-02-2004Z-roles-as-fenced-subagents.md`). Linking it at that commit would show the proposal in the authoring session's own words.
- **Assignment alignment, review.** The brief asks for pull requests "reviewed by another member" (`docs/assignment/brief.md:104`). Several oracle pull requests were merged without such a review (`people/oracles-shared-and-reviewed`), as was PR #35 (the shared safety checker). No Process claim says this.

## Handed to the author

For resolution in #318. Each of these claims or passages needs a change, and a fresh review of the changed wording in this scope (grader experience, Q40):

- partly supported: `timeline/s1-oracle-session`, `timeline/pre-freeze-gate`, `people/shared-documentation-phase`, `people/oracles-shared-and-reviewed`, `people/oracles-never-see-code`, `people/three-implementations-cross-check`, `people/alef-tla-gate`, `people/alef-grilling-loop`, `people/alef-rejected-role-fencing`, and the give-up page's Ada/SPARK review panel;
- the give-up page's passages, which need claim ids before `metrics/reviewed.json` can record a review of them;
- the observations, if the author turns any of them into a claim.

No claim was found contradicted or unverifiable. The supported claims need no re-review unless a cited line changes (`metrics/README.md`, "Changed evidence"). The claims are not recorded in `metrics/reviewed.json` here: that file is shared by the four parallel reviews, so #318 records them once their resolution is settled.
