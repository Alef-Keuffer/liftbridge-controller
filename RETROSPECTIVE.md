# Retrospective

We decided to build three independent implementations of the lift bridge controller — in **Rust** (`rust/`), **Java 21** (`java/`), and **Ada/SPARK** (`ada/`), using the exact same specification ([`SPEC.md`](SPEC.md)), test plan ([`TEST.md`](TEST.md)), glossary ([`GLOSSARY.md`](GLOSSARY.md)), scenario files, and expected logs (`scenarios/`). Our goal was to compare how AI coding agents behave across very different languages and use the three implementations to cross-check the specification itself.

## What worked well

- **Grilling before writing specs or code.** Using Matt Pocock's `grill-with-docs` skill to interrogate every design question before writing `SPEC.md` prevented vague requirements from leaking into code. We documented our grilling records in (`docs/grilling/`).
- **Documentation first approach.** Freezing `SPEC.md`, `TEST.md`, and `scenarios/` before starting the three implementations made it straightforward to keep Rust, Java, and Ada/SPARK aligned.
- **Shared verification tooling across all three languages.** Keeping `tracecheck/` unchanged from `reference/airlock` and adding one shared Python safety checker (`safetycheck/`) and one unified runner (`scenariocheck/`) meant every implementation was judged by the exact same oracle standard, with no duplicated safety logic in any language.

## What didn't work well

- **Token limits and review overhead.** Reviewing pull request consumed more tokens than generating the implementations themselves, and occasionally slowed down iteration when hitting rate limits.
- **Real-time test execution in early runs.** An early test run used unaccelerated (real-time) timing, making the suite far too slow in CI until we noticed the CI duration and enforced accelerated time (`speed = 10` to `20`) across the test drivers.

## What would we improve

- **Agree on one agent workflow from the start.** We shared `AGENTS.md` and the `agent-log/` entry format from day one, but not the skills: one member ran every session in Antigravity with no skill, outside the grilling, ticket, implement and review loop the others used. Agreeing on that loop upfront would likely have made our sessions and cross-member reviews more uniform.
- **Keep PR stacks shorter.** Large 8–10 PR stacks were expensive to rebase and re-review. keeping stacks to 2–3 PRs would give faster feedback loops.

## How collaboration between people and agents worked

- **Shared contract, isolated roles.** The three of us collaborated on `SPEC.md`, `TEST.md`, `GLOSSARY.md`, and `scenarios/` during the documentation phase, and then each student owned one implementation (`rust/`, `java/`, `ada/`). Each feature became a GitHub issue naming its role, and each agent session served only one role.
- **Context files as the shared prompt.** Root `AGENTS.md` plus per-language `AGENTS.md` files (`rust/AGENTS.md`, `java/AGENTS.md`, `ada/AGENTS.md`) were our standard requirements for agentic work, pointing agents to `SPEC.md` and `TEST.md` as the source of truth, listing limitations we wanted, etc.
- **External skills instead of `.github/skills/`.** Rather than keeping custom skills in `.github/skills/`, we used external `mattpocock-skills:*` plugin skills (such as `grill-with-docs`, `to-tickets`, `implement`, and `code-review`), with the exact skills used for each session recorded in `agent-log/` and summarized in `AGENT_LOG.md`.
- **Matching models and tools to tasks.** Using different agents and models for different jobs was the most effective way to manage token budgets: stronger reasoning models for grilling, specification slicing, and PR reviews, and focused single-ticket sessions for generating code and unit tests.
- **Human decisions.** Humans made every architectural and domain decision (recorded in `docs/adr/` and `docs/grilling/`).

## Agent's mistakes and how they were caught

- **Real-time test execution slowing CI:** Early test runs used real-time durations instead of accelerated time, which made CI runs excessively slow until caught by observing CI run times and enforcing `speed` scaling.

## Personal reflections

### Diogo Ferreira

Having to manage the Java implementation showed me how much faster and simpler agentic coding becomes once the documentation is well defined from the start, but also how easily small issues slip past initial test runs. Peer reviews on my stacked PRs caught what looked correct when I first checked but was in fact not agreeing with the specs. It seems that human review is the real bottleneck rather than code generation.

### Alef Keuffer

I ran most of the agent sessions (132 of the 169 entries in `agent-log/`) and own the Ada/SPARK implementation.

#### The process that worked

Almost every piece of work went through the same loop, built on Matt Pocock's skills. A grilling session (`grill-with-docs`) questioned me on one design question at a time, each with a recommended answer, until nothing was left assumed. It ended by recording the decisions: terms in `GLOSSARY.md`, an ADR when a decision was hard to reverse, and a record in `docs/grilling/`. Then `/to-spec` or `/to-tickets` cut the decisions into GitHub issues, each naming its role. Then a fresh session per ticket ran `/implement`, test first, with the role named in the prompt. A review session read the pull request against the specification, and `finishsession.py` committed, pushed and opened the pull request. Grilling and implementation never shared a session, so the design was settled before any code existed, and each implementing agent started from a small, written ticket instead of a long conversation.

#### The specification was the hard part

Writing code was fast; getting the specification right took most of the project. `SPEC.md` has 29 commits, 10 of them on a single day (2026-12-03), and 10 of our 15 ADRs change or clarify it. We kept finding gaps: a boat that gave up its turn could strand the boat waiting behind it (ADR-0006), and the race bugs behind ADR-0006, 0009, 0010 and 0011 were, in ADR-0012's words, "found reactively, one at a time, by reading prose". What ended that was the TLA+ model (`model/LiftBridge.tla`) and a pre-freeze gate: no state-machine change enters `SPEC.md` or `scenarios/` until TLC passes. After the gate landed, the controllers' state machines in `SPEC.md` did not change; the later edits were wording, property restatements, and the environment's messages, which the model was aligned to the same morning.

#### What I would change: the prose as the authority

If I did this again, I would not make a prose document the authority. We did have a formal model, a 1226-line TLA+ model that ADR-0012 calls "the formal specification", next to a 527-line `SPEC.md`. But it arrived late, after 24 commits to the prose, and `AGENTS.md` kept `SPEC.md` as the only source for tickets, so the two had to be kept in step by hand. I would start from an executable model (TLA+, or a machine-readable state table) and derive the prose and the expected logs from it. We rejected exactly that generator in ADR-0012, because the freeze was days away; at the start of the project it would have been worth it.

In my experience, agents are also weak at iterating over a written specification. One wrote `...` gaps into four expected logs (PR #80) instead of asking whether the design could avoid the race, which I caught only by rereading them; the answer was a fixed message order (D20), and the gaps went away. The give-up rule that stranded a waiting boat survived until my own question and a grilling exposed it. I might be wrong about the cause: our specification was spread over `SPEC.md`, `TEST.md`, the ADRs and the grilling records, and that is many places for any reader, human or agent, to keep consistent.

#### My token budget was the limit

Agents are quick, but my token budget decided how far the Ada implementation went. I wanted SPARK's platinum level, full functional correctness. ADR-0014 settled for gold everywhere: each decision function has one contract case per transition, and each property local to one component is a ghost invariant named after its TLA+ invariant. Proof is expensive to iterate on: a cold proof of the crate's 2720 checks takes 239 s of wall time and 2257 s of CPU. Platinum would have taken the tokens I needed for everything else, and I doubt I had enough tokens to reach it at all.

At delivery (2026-12-10), gold everywhere is decided but not finished. The controllers, the fake hardware, the scenario reader, the environment's step function and `Log_Writer` are at gold; four tickets remain open: #201 (`Run_Context`), #202 (the `Bridge` tasks, queue endpoints and `Start`), #203 (`Bridge_Main`'s speed parsing) and #204 (`Environment.Run` and the run sequence).

#### First drafts work, but are not tuned

The agents' CI and tooling setups worked on the first try but were rarely efficient, and I had to ask for each improvement. The first GNATprove cache in CI (PR #163) used `actions/cache`, which saves only when the job succeeds, so a failed proof run left nothing for its rerun; that was fixed only on 2026-12-10, in PR #208. The cache did not help agents working in worktrees on my machine either, until a separate grilling and ticket gave every worktree and CI one shared cache (#216, PR #225).

Proof time behaved the same way. The gold contracts for `Log_Writer` (PR #208) proved locally, but one loop invariant needed 5975 Z3 steps, close to the level-2 limit, and the slower CI runner timed out. A second session added ghost constants and asserts, each proved, and the invariant then took one step. My question in that session was whether those asserts were cheating; they were not, but checking that the agent made the proof faster without weakening it was my job, as ADR-0014's ban on `pragma Annotate` intends. I would add a step to `ada/AGENTS.md`, after `/implement`, that finds the checks close to the step limit and tightens their proofs before the pull request goes up.

#### The overhead paid for itself

The rules, hooks and logging we added cost time, but each one answered a real failure: `finishsession.py` came after an agent reported a grilling record as recorded but never committed it, the shared proof cache cut a fresh proof from 239 s to 3.8 s, and the TLC gate stopped the specification's race bugs from being found one at a time.

### Luis Arruda

Fast programming, controlling the AI's context was hard, but once it was done the code was easily made in the three programming language

