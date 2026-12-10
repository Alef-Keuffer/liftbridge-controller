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

- **Standardize agent skills and workflow from the start.** Agreeing upfront on the exact skills, dev pipeline, and `agent-log/` entry format across all tools (Claude Code, Antigravity, Copilot) would have eliminated friction and made cross-member reviews smoother.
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

### Luis Arruda

Fast programming, controlling the AI's context was hard, but once it was done the code was easily made in the three programming language

