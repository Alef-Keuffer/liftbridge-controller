# Project rules for AI agents

Every tool reads this one file: Copilot directly, Claude Code through `CLAUDE.md`. These rules hold for any language. When an implementation exists, its folder gets its own `AGENTS.md` with its architecture and forbidden constructs, as in the airlock.

Read `GLOSSARY.md` first, then `SPEC.md`, then `TEST.md`. SPEC.md and TEST.md are the reference: if the code and the specification disagree, stop and say so, and do not change a property to make a test pass. The decisions behind them are in `docs/adr/` and `docs/grilling/`.

## The airlock is the reference

The teachers' worked example is at `reference/airlock` (a submodule pinned at `51eb571`).

- Mirror its structure, architecture, formats and skills: the root layout, the log and scenario formats, `tracecheck/` (copied unchanged), and the skills in `reference/airlock/.github/skills/`.
- Log every copy: say in the session's agent-log entry what was copied from where, and what was changed.
- The airlock has two doors and one token; the bridge has a road, a river and one span. Watch for two-door assumptions that survive the adaptation: symmetry between the sides, one token passed back and forth, a door's open and closed states standing in for the span's down and raised. When a copied part assumes two of something alike, stop and say so.

## Roles and sessions

- Three roles: **oracles** (scenarios and expected logs), **controller**, and **test driver**. The oracles are shared by every member. Each implementation has one owner, who holds its controller and test driver roles. The roles rotate once, by phase: oracles in the documentation phase, then controller and test driver of one's own implementation (ADR-0007).
- One folder per implementation: `rust/`, `java/` and `ada/` (ADR-0007).
- Each agent session works for one role only, and says which in its log entry.
- Each bridge ticket names its role. In a direct session, the prompt repeats it (`/implement #25 as controller`); a session given no role for a bridge ticket asks for one before any work, and refuses work outside its role.
- Oracle sessions never see code. They write scenarios and expected logs from SPEC.md and TEST.md alone; do not open implementation folders in them.

## Architecture, in any language

- One component per active object (road controller, river controller, span controller): its own thread, and one bounded, blocking inbox, read with a timeout so that the thread can fire its timers and see the stop flag, that receives the messages of all its senders. A decision function only decides (no I/O, threads or clock); the thread does what was decided.
- The span controller owns the span. The road holds it at rest; the span controller takes it back with `Revoke`, and the lock messages are `Request`, `Granted`, `Release` and `Revoke` (ADR-0001, ADR-0002).
- One function starts the system, the fake hardware included: it creates the queues, starts the threads, and is given the times and the fake hardware's settings. Components get their queues there, never from each other. It knows nothing of the scenario.
- The controller uses only the real clock. Running faster than real time is the test driver's job: it gives shorter times, speeds up the environment the same way, and converts the log back.
- The environment (cars and boats, played by the test driver) talks only to the fake hardware. Neither decides for the controller.
- Only the queues and the run context (the clock, the event log and the stop flag) are shared. Every message is logged, in the exact format SPEC.md fixes for the expected logs.
- `scenarios/`: scenario files and expected logs (`*.expected.txt`), read by every implementation. One test runs every file there.
- The expected logs come from oracle sessions, approved in review by a member other than their author. Other sessions propose changes, but do not edit them unless asked.
- A Showcase ticket writes only its own page folder and its agent-log entry. The shared modules (`site/source-core.js`, `showcase/overview/shared.js`, `showcase/overview/inspector.js`, `showcase/overview/report.js`, `showcase/overview/report.css`) change only in preparation tickets; a ticket that cannot avoid a shared change says so and stops (parallel tickets, Q10, Q19).
- Before a pull request that changes `showcase/` or `site/` merges, and before a release, run `/site-review` (`.claude/skills/site-review/`): fresh reviewers check screenshots of every page, and each confirmed finding becomes a `needs-triage` issue. It stays out of CI (site polish, Q5, Q6).

## Conventions

- One small task at a time. Before reporting a task as finished, run every test and the linter with `./check` for the shared folders and each implementation's own command (ADR-0007) for its folder, and report any failure as it is. Run `./check` once, on the final tree, before `finishsession.py`; while iterating, run single test files or `--test-name-pattern`. After a clean merge of `main` by `finishsession.py`, do not run `./check` again: the required CI jobs check the merged tree. After resolving a merge conflict, run `./check` again. CI runs each check on the pull requests and pushes to `main` that change its inputs: the Python checks on every one, TLC only when `model/` changes, and each implementation's tests only when its folder or a shared folder changes; `./check` and `ci.yml` name the commands.
- A test file in a shared folder is found by `./check` and `ci.yml` by its name pattern alone (`*.test.js`, `*browser.test.js`, `test_*.py`; `tools/tests/suites.py`), so a ticket never edits either to add a test, and a file named like a test that no suite runs fails the check. A helper module is never named like a test.
- Every timing value is a named constant that matches SPEC.md (required times) or TEST.md (test and implementation values).
- Test first: each task starts from a scenario that fails (its file and expected log, from the specification). Implement just enough for it to pass, then refactor with every scenario passing. Never edit an expected log to make a test pass.
- Every failure found by a test becomes a regression scenario.
- An expected log is written from the specification, never from the program's output. If a test shows they differ, stop and say so: either the code or the specification is wrong.
- Every actual log is also checked whole against the safety properties by the shared Python checker alone (`safetycheck/`), which `scenariocheck/` runs on each implementation's actual logs as the last test of its one command (TEST.md, section 3.2); no implementation has a safety check of its own (ADR-0008). `safetycheck/` checks pure whole-log safety invariants only — no bounded-response "unless" excuse engine (ADR-0012); bounded responses are checked by `tracecheck`'s `within` bounds in the expected logs.
- Design rules for the protocol and docs (ADR-0012):
  - **No timer for causality:** never use a timeout to assume a sensor or peer event has arrived, and never let a `safety` assumption be a timing bound. Verify every state-machine change in `model/LiftBridge.tla` (TLC) before touching `SPEC.md` or `scenarios/`.
  - **Single source of truth:** `SPEC.md` is the only specification for tickets — never copy wording from `docs/grilling/` into tickets. Expected-log headers describe only the scenario, never repeating which properties external tools check.
  - **Spec freeze, until 2026-12-18:** `SPEC.md` and `scenarios/` are frozen for implementation; reopen them only for a real bug that breaks an implementation or a safety property. It ends after the presentation on 2026-12-17; from then on, a change to any file goes through normal triage and review (ADR-0012, amendment of 2026-12-16).
  - **Follow-up ticket bar, until 2026-12-18:** a follow-up that would change `SPEC.md`, `TEST.md`, `scenarios/`, `model/` or `safetycheck/` is opened or accepted only for a broken safety or liveness property, a failing test, or an ambiguity that blocks an implementation. Site, tooling, refactor and other docs tickets go through normal triage. The bar ends with the freeze (ADR-0012, amendment of 2026-12-16; `docs/agents/triage-labels.md`).
- Tests on threads keep wide margins: no scenario may depend on the order of two events less than half a second apart; where events happen together, the expected log lists every order allowed.
- Traceability: every item in SPEC.md and TEST.md has an id (J journeys, A and E flows, P properties, C constraints, AS assumptions, X exclusions, T transitions, D decisions, S scenarios). Code that provides one carries `Implements: P1`, and a test that checks one carries `Verifies: P1`, in the language's comment syntax. Say which ids each change serves.
- Name domain concepts with the glossary's terms in code, logs and docs, and none of the words it says to avoid.

### Comments

For a comment-only change, run `python3 tools/commentdiff/commentdiff.py <base>` from the repo root and show its output in the PR.

Write a comment only for:
- a license header;
- behaviour forced by something outside the repo (browser, platform, library, protocol) that the code cannot make obvious;
- a public contract: an exported function's inputs, outputs and errors;
- a traceability id (`Implements:`, `Verifies:`);
- a bare pointer to an ADR, grilling question or issue, where the code enforces a decision a reader would otherwise undo.

Anything else (narration, restating the code, history, commented-out code, TODO/FIXME/XXX/HACK, justification for our own surprises) is a reason to rename, extract or retype instead. Lint suppressions need a rule that is faulty or style-only. CI catches the mechanical cases (ruff `ERA001`, `FIX001`–`FIX004`, `PGH004`; `site/` comment check). Review catches the rest.

## Forbidden, in any language

- state shared between components other than the run context (clock, event log, stop flag): send a message instead
- unbounded queues
- sleeping or reading the clock in a decision function
- any library beyond the standard one and the test framework, unless an ADR records the choice (the teachers left libraries to the team's judgment)
- risky constructs: `unwrap()` or `expect()` outside tests in Rust, a bare `except:` in Python, a caught and ignored exception in any language, `null` as a message

## Agent log

Every session gets one entry in `agent-log/`, written before the session's work is merged; `agent-log/README.md` has the naming and the template. Summarize the prompt; never paste a raw transcript. Do not add commit trailers that credit the agent. `AGENT_LOG.md` is the weekly overview, drafted from the entries by the prompt it holds.

Before a session ends, commit every file it wrote, the agent-log entry included, on the session's own branch, then run `python3 tools/finishsession/finishsession.py` and report what it prints. It checks the branch against origin and GitHub, merges `main` into the branch when it has moved (on a stack, it stops and says to update with `gh stack`), pushes, and opens the pull request when there is none (pass `--title` and `--body-file`, and `--base` for a branch on a stack, `docs/agents/stacked-prs.md`), assigned to the student who ran the session, with the other members as reviewers. When a session with no PR targets `main` and only changes entries in `agent-log/` (not `agent-log/README.md`), `finishsession.py` opens its pull request with no reviewers and turns on auto-merge, so the pull request merges itself once CI is green. Exit 1 means something is left to do: do what it says and run it again. The Stop hook in `.claude/settings.json`, which Claude Code and Copilot CLI both run, calls it with `--hook` at the end of each turn. When the session's commits are on no pull request (its PR merged or closed without them), it blocks that turn's end once and says what to do. Other unsaved work is normal mid-task: Claude Code shows it as a warning, and Copilot CLI shows nothing. This standing request covers every session, without asking. A grilling session commits its record and log entry this way too. A worktree's untracked files are lost when the worktree is cleaned up.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Stacked PRs

Creating a branch on a stack, linking a branch or PR into one, or a "stack N": see `docs/agents/stacked-prs.md`.

### Triage labels

The five default labels: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
