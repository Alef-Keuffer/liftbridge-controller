# Retrospective

Each of us owned one implementation of the lift bridge controller, in a language we write ([ADR-0007](docs/adr/0007-three-implementations-one-owner-each.md)): **Rust** ([`rust/`](rust/)), **Java 21** ([`java/`](java/)) and **Ada/SPARK** ([`ada/`](ada/)). All three run against the same specification ([`SPEC.md`](SPEC.md)), test plan ([`TEST.md`](TEST.md)), glossary ([`GLOSSARY.md`](GLOSSARY.md)), scenario files and expected logs ([`scenarios/`](scenarios/)). Running three implementations against one oracle also cross-checked the specification itself.

## What worked well

- **Grilling before writing specs or code.** Using Matt Pocock's [`grill-with-docs`](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs) skill to interrogate every design question before writing [`SPEC.md`](SPEC.md) prevented vague requirements from leaking into code. We documented our grilling records in [`docs/grilling/`](docs/grilling/).
- **Documentation first.** [`SPEC.md`](SPEC.md), [`TEST.md`](TEST.md) and [`scenarios/`](scenarios/) came first, but the Rust skeleton ([#25](https://github.com/Alef-Keuffer/liftbridge-controller/issues/25)) started on 2026-12-02, before they were frozen. The TLA+ pre-freeze gate ([ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md)) froze the controllers' state machines on 2026-12-06 and 2026-12-07, while the implementations were already under way. From then on, Rust, Java and Ada/SPARK were aligned to one frozen specification.
- **Shared verification tooling across all three languages.** We kept [`tracecheck/`](tracecheck/) unchanged from [`reference/airlock`](https://github.com/joaopascoalfariafeup/airlock/tree/51eb571), and added one shared Python safety checker ([`safetycheck/`](safetycheck/)) and one unified runner ([`scenariocheck/`](scenariocheck/)). Every implementation was judged by the exact same oracle standard, with no duplicated safety logic in any language.
- **Deep PR stacks, small PRs.** Our deepest stack reached 12 pull requests (Ada, [#152](https://github.com/Alef-Keuffer/liftbridge-controller/pull/152) to [#163](https://github.com/Alef-Keuffer/liftbridge-controller/pull/163)). Each PR stayed small enough for one agent session to review against the specification. The cost was rebasing the whole stack whenever a lower PR changed.

## What didn't work well

- **Token limits and review overhead.** In our experience, reviewing pull requests consumed more tokens than generating the implementations themselves, and slowed iteration whenever we hit rate limits.
- **Slow scenario suites.** The scenario suites ran at the reference `speed = 10` ([`TEST.md`](TEST.md#34-testing-on-real-threads), section 3.4), one scenario at a time, which took about 8 minutes per suite. Ada ([#160](https://github.com/Alef-Keuffer/liftbridge-controller/issues/160), [PR #162](https://github.com/Alef-Keuffer/liftbridge-controller/pull/162)) and Rust ([#206](https://github.com/Alef-Keuffer/liftbridge-controller/issues/206), [PR #207](https://github.com/Alef-Keuffer/liftbridge-controller/pull/207)) then moved to `speed = 20`, the safe upper bound, with 4 runs in parallel. The Rust runs went from 484 s to 63 s.

## What we would improve

- **Agree on one agent workflow from the start.** We shared [`AGENTS.md`](AGENTS.md) and the [`agent-log/`](agent-log/README.md) entry format from day one, but not the skills. One member ran every session in Antigravity with no skill, outside the grilling, ticket, implement and review loop the others used (described in [Diogo Ferreira's reflection](#diogo-ferreira)). Agreeing on that loop upfront would likely have made our sessions and cross-member reviews more uniform.

## How collaboration between people and agents worked

- **Shared contract, isolated roles.** The three of us collaborated on [`SPEC.md`](SPEC.md), [`TEST.md`](TEST.md), [`GLOSSARY.md`](GLOSSARY.md), and [`scenarios/`](scenarios/) during the documentation phase. Then each student owned one implementation ([`rust/`](rust/), [`java/`](java/), [`ada/`](ada/)). Each feature became a GitHub issue naming its role, and each agent session served only one role.
- **Context files as the shared prompt.** Root [`AGENTS.md`](AGENTS.md) plus per-language `AGENTS.md` files ([`rust/AGENTS.md`](rust/AGENTS.md), [`java/AGENTS.md`](java/AGENTS.md), [`ada/AGENTS.md`](ada/AGENTS.md)) were our standard requirements for agentic work. They pointed agents to [`SPEC.md`](SPEC.md) and [`TEST.md`](TEST.md) as the source of truth and listed the constructs we forbade.
- **External skills instead of `.github/skills/`.** The airlock keeps custom skills in [`.github/skills/`](https://github.com/joaopascoalfariafeup/airlock/tree/51eb571/.github/skills), and [`AGENTS.md`](AGENTS.md) asks us to mirror it. We used external [`mattpocock-skills:*`](https://github.com/mattpocock/skills) plugin skills instead, such as [`grill-with-docs`](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs), [`to-tickets`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-tickets), [`implement`](https://github.com/mattpocock/skills/tree/main/skills/engineering/implement), and [`code-review`](https://github.com/mattpocock/skills/tree/main/skills/engineering/code-review). The exact skills used in each session are recorded in [`agent-log/`](agent-log/) and summarized in [`AGENT_LOG.md`](AGENT_LOG.md).
- **Models.** Sessions ran on Claude Opus 5.5 (Claude Code and T3 Code, 113 entries), Gemini 4 Neon (Antigravity, 60 entries) and Gemini 4 Carbon (Antigravity, 1 entry), and three entries name no model. Each entry's `Tools` line in [`agent-log/`](agent-log/) names its model and skills.
- **Human decisions.** In each grilling the agent proposed a recommended answer and a human chose. The choices are recorded in [`docs/grilling/`](docs/grilling/), and the decisions that are hard to reverse in [`docs/adr/`](docs/adr/).

## Agents' mistakes and how they were caught

Each is described in [Alef Keuffer's reflection](#alef-keuffer):

- `...` gaps written into four expected logs ([PR #80](https://github.com/Alef-Keuffer/liftbridge-controller/pull/80)), caught on a reread. See [What I would change](#what-i-would-change-the-prose-as-the-authority).
- A give-up rule that stranded a waiting boat, caught by a question and a grilling. See [What I would change](#what-i-would-change-the-prose-as-the-authority).
- A GNATprove cache saved only on success ([PR #163](https://github.com/Alef-Keuffer/liftbridge-controller/pull/163)), caught when a failed run's rerun started cold. See [First drafts work, but are not tuned](#first-drafts-work-but-are-not-tuned).
- A proof close to the step limit, caught by a CI timeout. See [First drafts work, but are not tuned](#first-drafts-work-but-are-not-tuned).
- A grilling record reported as recorded but never committed, caught later and answered by [`finishsession.py`](tools/finishsession/finishsession.py). See [The overhead paid for itself](#the-overhead-paid-for-itself).

Described in [Diogo Ferreira's reflection](#diogo-ferreira):

- Plan, runtime and test-driver mismatches in the Java stack ([PR #168](https://github.com/Alef-Keuffer/liftbridge-controller/pull/168), [PR #179](https://github.com/Alef-Keuffer/liftbridge-controller/pull/179), [PR #181](https://github.com/Alef-Keuffer/liftbridge-controller/pull/181)), including `ADR-0007` role-boundary slips, `null` movement state, swallowed `InterruptedException`s, and broken waiting-car arrival order on `Stopped` replies; caught by PR reviews and fixed before merging. See [Mistakes and running without skills](#mistakes-and-running-without-skills).
- Controller and traceability drift across the Java PRs ([PR #183](https://github.com/Alef-Keuffer/liftbridge-controller/pull/183) to [PR #188](https://github.com/Alef-Keuffer/liftbridge-controller/pull/188)), including duplicated transition logic (such as `boatWaits` across `T12` and `T20`), over-claimed traceability tags (`P6`, `P11`, `D18`), and stale test/CI leftovers after rebasing; caught by PR reviews and fixed before merging. See [Mistakes and running without skills](#mistakes-and-running-without-skills).

## Personal reflections

### Alef Keuffer

I ran most of the agent sessions (140 of the 177 entries in [`agent-log/`](agent-log/)) and own the Ada/SPARK implementation.

#### The process that worked

Almost every piece of work went through the same loop, built on Matt Pocock's skills:

1. A grilling session ([`grill-with-docs`](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs)) questioned me on one design question at a time, each with a recommended answer, until nothing was left assumed. It ended by recording the decisions: terms in [`GLOSSARY.md`](GLOSSARY.md), an ADR when a decision was hard to reverse, and a record in [`docs/grilling/`](docs/grilling/).
2. [`/to-spec`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-spec) or [`/to-tickets`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-tickets) cut the decisions into GitHub issues, each naming its role.
3. A fresh session per ticket ran [`/implement`](https://github.com/mattpocock/skills/tree/main/skills/engineering/implement), test first, with the role named in the prompt.
4. A review session read the pull request against the specification.
5. Each session committed its own work, and [`finishsession.py`](tools/finishsession/finishsession.py) pushed it and opened the pull request.

Grilling and implementation never shared a session, so the design was settled before any code existed, and each implementing agent started from a small, written ticket instead of a long conversation.

#### The specification was the hard part

Writing code was fast; getting the specification right took most of the project. [`SPEC.md`](SPEC.md) has 29 commits, 10 of them on a single day (2026-12-03). Of our 15 ADRs, 10 change or clarify it. We kept finding gaps: a boat that gave up its turn could strand the boat waiting behind it ([ADR-0006](docs/adr/0006-approach-sensor-reports-occupancy.md)). The race bugs behind [ADR-0006](docs/adr/0006-approach-sensor-reports-occupancy.md), [0009](docs/adr/0009-span-sensor-starts-at-road-light.md), [0010](docs/adr/0010-road-keeps-its-minimum-open-time.md) and [0011](docs/adr/0011-channel-starts-at-boat-signal.md) were, in [ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md)'s words, "found reactively, one at a time, by reading prose". What ended that was the TLA+ model ([`model/LiftBridge.tla`](model/LiftBridge.tla)) and a pre-freeze gate: no state-machine change enters [`SPEC.md`](SPEC.md) or [`scenarios/`](scenarios/) until TLC passes. After the gate landed, the controllers' state machines in [`SPEC.md`](SPEC.md) did not change. The later edits were wording, property restatements, and the environment's messages, which the model was aligned to within the hour (2026-12-04).

#### What I would change: the prose as the authority

If I did this again, I would not make a prose document the authority. We did have a formal model: 1226 lines of TLA+, which [ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md) calls "the formal specification", next to the 527 lines of [`SPEC.md`](SPEC.md). It arrived late, after 24 commits to the prose. And [`AGENTS.md`](AGENTS.md) kept [`SPEC.md`](SPEC.md) as the only source for tickets, so the two had to be kept in step by hand. I would start from an executable model (TLA+, or a machine-readable state table) and derive the prose and the expected logs from it. We rejected exactly that generator in [ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md), because the freeze was days away; at the start of the project it would have been worth it.

In my experience, agents are also weak at iterating over a written specification. One wrote `...` gaps into four expected logs ([PR #80](https://github.com/Alef-Keuffer/liftbridge-controller/pull/80)) instead of asking whether the design could avoid the race, which I caught only by rereading them. The answer was a fixed message order ([D20](SPEC.md#35-summary-of-design-decisions)), and the gaps went away. The give-up rule that stranded a waiting boat survived until my own question and a grilling exposed it. I might be wrong about the cause: our specification was spread over [`SPEC.md`](SPEC.md), [`TEST.md`](TEST.md), the ADRs and the grilling records, and that is many places for any reader, human or agent, to keep consistent.

#### My token budget was the limit

Agents are quick, but my token budget decided how far the Ada implementation went. I wanted SPARK's platinum level, full functional correctness. [ADR-0014](docs/adr/0014-ada-implementation-is-spark-throughout.md) settled for gold everywhere: each decision function has one contract case per transition, and each property local to one component is a ghost invariant named after its TLA+ invariant. Proof is expensive to iterate on. The project has 2720 checks, and a cold proof of them all takes 239 s of wall time and 2257 s of CPU. Platinum would have taken the tokens I needed for everything else, and I doubt I had enough tokens to reach it at all.

At delivery (2026-12-10), gold everywhere is decided but not finished. The controllers, the fake hardware, the scenario reader, the environment's step function and [`Log_Writer`](ada/src/driver/log_writer.ads) are at gold. Four tickets remain open:

- [#201](https://github.com/Alef-Keuffer/liftbridge-controller/issues/201): [`Run_Context`](ada/src/system/run_context.ads)
- [#202](https://github.com/Alef-Keuffer/liftbridge-controller/issues/202): the [`Bridge`](ada/src/system/bridge.ads) tasks, queue endpoints and [`Start`](ada/src/system/bridge.ads)
- [#203](https://github.com/Alef-Keuffer/liftbridge-controller/issues/203): [`Bridge_Main`](ada/src/driver/bridge_main.adb)'s speed parsing
- [#204](https://github.com/Alef-Keuffer/liftbridge-controller/issues/204): [`Environment.Run`](ada/src/driver/environment.ads) and the run sequence

#### First drafts work, but are not tuned

The agents' CI and tooling setups worked on the first try but were rarely efficient, and I had to ask for each improvement. The first GNATprove cache in CI ([PR #163](https://github.com/Alef-Keuffer/liftbridge-controller/pull/163)) used [`actions/cache`](https://github.com/actions/cache), which saves only when the job succeeds, so a failed proof run left nothing for its rerun. That was fixed only on 2026-12-10, in [PR #208](https://github.com/Alef-Keuffer/liftbridge-controller/pull/208). The cache did not help agents working in worktrees on my machine either, until a separate grilling and ticket gave every worktree and CI one shared cache ([#216](https://github.com/Alef-Keuffer/liftbridge-controller/issues/216), [PR #225](https://github.com/Alef-Keuffer/liftbridge-controller/pull/225)).

Proof time behaved the same way. The gold contracts for [`Log_Writer`](ada/src/driver/log_writer.ads) ([PR #208](https://github.com/Alef-Keuffer/liftbridge-controller/pull/208)) proved locally. But one loop invariant needed 5975 Z3 steps, close to the level-2 limit, and the slower CI runner timed out. A second session added ghost constants and asserts, each proved, and the invariant then took one step. My question in that session was whether those asserts were cheating. They were not, but checking that the agent made the proof faster without weakening it was my job, as [ADR-0014](docs/adr/0014-ada-implementation-is-spark-throughout.md)'s ban on `pragma Annotate` intends. I would add a step to [`ada/AGENTS.md`](ada/AGENTS.md), after [`/implement`](https://github.com/mattpocock/skills/tree/main/skills/engineering/implement), that finds the checks close to the step limit and tightens their proofs before the pull request goes up.

#### The overhead paid for itself

The rules, hooks and logging we added cost time, but each one answered a real failure:

- [`finishsession.py`](tools/finishsession/finishsession.py) came after an agent reported a grilling record as recorded but never committed it.
- The shared proof cache cut a fresh proof from 239 s to 3.8 s.
- The TLC gate stopped the specification's race bugs from being found one at a time.

### Diogo Ferreira

I owned the Java 21 implementation ([`java/`](java/)) and ran my sessions in Antigravity without external skills.

#### Importance of documentation

Having to manage the Java implementation showed me how much faster and simpler agentic coding becomes once the documentation is well defined from the start. Starting after [`SPEC.md`](SPEC.md), [`TEST.md`](TEST.md), [`GLOSSARY.md`](GLOSSARY.md), and [`scenarios/`](scenarios/) were frozen made implementing all 19 scenarios straightforward, but it also showed how easily small contract and specification issues slip past initial test runs.

#### Mistakes and running without skills

Peer reviews on my stacked PRs caught what looked correct when I first checked but was in fact not agreeing with the specs. It seems that human review is the real bottleneck rather than code generation.

A big reason for the volume of review findings was that I ran every session without skills, outside the `grill-with-docs`, `to-tickets`, `implement`, and `code-review` loop the others used. Desyncs with [`SPEC.md`](SPEC.md), [`TEST.md`](TEST.md), and [`java/AGENTS.md`](java/AGENTS.md) slipped into the stack and meant that many PRs ([PR #168](https://github.com/Alef-Keuffer/liftbridge-controller/pull/168), [#179](https://github.com/Alef-Keuffer/liftbridge-controller/pull/179), [#181](https://github.com/Alef-Keuffer/liftbridge-controller/pull/181), [#183](https://github.com/Alef-Keuffer/liftbridge-controller/pull/183)–[#188](https://github.com/Alef-Keuffer/liftbridge-controller/pull/188)) needed dedicated review-fix sessions:

- **Plan desyncs ([PR #168](https://github.com/Alef-Keuffer/liftbridge-controller/pull/168)):** `ADR-0007` role boundaries were mixed (controller loops placed in a `test driver` ticket and tests in `controller` tickets), and `D15` timer rules were incomplete.
- **Runtime and driver bugs hidden behind passing tests ([PR #179](https://github.com/Alef-Keuffer/liftbridge-controller/pull/179), [PR #181](https://github.com/Alef-Keuffer/liftbridge-controller/pull/181)):** The code used `null` movement state against [`java/AGENTS.md`](java/AGENTS.md), swallowed `InterruptedException`s on active runs, omitted `hwBarriers` and `hwSpanPos` tracking ([`SPEC.md`](SPEC.md)), and appended `Stopped` cars to the back of the waiting list instead of preserving arrival order.
- **Controller and traceability drift ([PR #183](https://github.com/Alef-Keuffer/liftbridge-controller/pull/183)–[PR #188](https://github.com/Alef-Keuffer/liftbridge-controller/pull/188)):** Without a `code-review` skill enforcing Criterion 4, the agent over-claimed traceability tags (`P6`, `P11`, `D18`), duplicated transition logic across arms (such as `boatWaits` in `T12` and `T20`), and left stale test and CI artifacts after rebasing.

Because the PRs were stacked, every fix near the bottom of the stack had to be rebased and re-verified all the way up. Adopting the same skill-driven review loop before pushing would have hopefully caught most of these desyncs locally instead of shifting the cost onto peer reviewers.

#### Changing of models

I noticed a huge difference in quality when moving from the free tier of GitHub Copilot to the Plus plan in Gemini (Antigravity), as well as between the Carbon and Neon models inside Gemini. The stronger models followed the frozen specification, [`java/AGENTS.md`](java/AGENTS.md) rules, and multi-file refactoring instructions much more reliably, cutting down the number of manual corrections needed per session.

## Luís Arruda

I owned the Rust implementation ([rust/](https://github.com/Alef-Keuffer/liftbridge-controller/blob/main/rust)). I used to-tickets to cut the work into GitHub issues, and later rewrote them by hand when the specification froze. I used implement to build each ticket, starting from a failing scenario, and code-review at the end of each ticket. The review was where most corrections came from: two sub-agents checked each change, one against the repository's standards and one against the ticket and the specification.

### Programming was the fast part

Once the specification was frozen, the Rust implementation moved quickly. The code itself was rarely the bottleneck. The car-on-the-span ticket (#31, scenarios S5 and S16) needed only small corrections from the review: a traceability tag that claimed too much, and two unit tests that checked too little. No logic changed.

The same was true across the group. Because SPEC.md, TEST.md and the scenario files were shared and language-independent, the same behavior was implemented in Rust, Ada and Java without rewriting the specification for each language.

### Controlling the context was the hard part

I started a Rust skeleton before the specification was frozen. The specification kept changing, so that work went stale. I had to reformulate the Rust tickets and rebuild the skeleton against the frozen version. If I did this again, I would wait for the freeze before writing any implementation code, or keep the early skeleton to the parts that could not change: threads, queues and the log.

The harder problem was deciding what the agent should read. The specification was spread over SPEC.md, TEST.md, GLOSSARY.md, the ADRs, the grilling records and rust/AGENTS.md. Giving the agent everything made sessions slow and expensive, and giving it too little meant it guessed. Small tickets that named the ids they served (T1 to T36, S1 to S21) worked best. Each session got one ticket, one role (controller or test driver), the ids it served and rust/AGENTS.md, and started with only what it needed.

### The agent's mistake I caught

The first scenario runner was correct but slow. It ran the 28 scenario runs one after the other at 10 times real time, so the scenarios took about 8 minutes in CI, against about 1.5 minutes for the Ada implementation. The agent had chosen this to be safe: runs at the same time might delay each other's threads. It never checked the cost. I noticed it from the CI check on a pull request. A separate session made two changes, as the Ada test driver does:
- it raised the speed to 20, the safe upper bound in TEST.md;
- it ran 4 scenario runs at a time.

The Rust CI job went from about 8.5 minutes to about 1.5, with the same 28 runs judged.
