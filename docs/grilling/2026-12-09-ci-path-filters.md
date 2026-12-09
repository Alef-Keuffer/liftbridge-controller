# Grilling record: CI runs each job only when its inputs change

Held on 2026-12-09 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer, after the spec freeze. It decides how CI is triggered, not what the bridge does: no change to a state machine, a property or a scenario. Cite its questions as "CI path filters, Q1".

**The problem.** `.github/workflows/ci.yml` runs every job (`safetycheck`, `tlc`, `rust`, `ada-test`, `ada-prove`) on every pull request and every push to `main`, whatever the change touches. The Ada jobs install Alire and GNAT and run GNATprove; a change to `rust/` or to an agent-log entry still pays for them.

**Facts checked before deciding.**

- `main` has no branch protection and no rulesets: no check is required, so a skipped workflow cannot block a merge.
- The Ada jobs read `ada/**` and run `scenariocheck/scenariocheck.py` on `scenarios/` (`ada/alire.toml`, the `Run scenariocheck` step). The Rust job reads `rust/**`, `../scenarios` and `../scenariocheck/scenariocheck.py` (`rust/tests/bridge_test.rs`). `scenariocheck` imports `safetycheck` and `tracecheck`.
- The `tlc` job reads only `model/LiftBridge.tla` and `model/LiftBridge.cfg`.
- `AGENTS.md` (Conventions) and `TEST.md` section 3.2 say CI runs the tests on every pull request and every push to `main`; `TEST.md` section 3.2 also says TLC runs "in CI on every pull request"; `TEST.md` says each implementation adds its jobs to `ci.yml`.
- Open issue `#172` (Java CI, blocked by `#171`) adds a `java` job to `ci.yml`.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Filter the Ada and the Rust jobs by the paths they read; Java follows (Q9). | |
| Q2 | One workflow file per filtered group, with `on.pull_request.paths` and `on.push.paths`. | Rejected: `dorny/paths-filter` (a third-party action and a gating job), a `git diff` step (more YAML). The pending-required-check drawback of `paths:` does not apply: no check is required |
| Q3, Q6 | `ada.yml` (`ada-test`, `ada-prove`) and `rust.yml` (`rust`) trigger on their folder, `scenarios/**`, `scenariocheck/**`, `safetycheck/**`, `tracecheck/**` and their own workflow file. The jobs move unchanged. | `SPEC.md`, `TEST.md` and `model/**` are not inputs of these jobs |
| Q4 | Pushes to `main` use the same filter as pull requests. | The pull request run already covers each merged change |
| Q7 | `tlc.yml` (`tlc`) triggers on `model/**` and its own workflow file. | |
| Q8 | The `safetycheck` job stays in `ci.yml`, unfiltered. | Seconds long, lints all Python (`finishsession/` too), and keeps one check on every pull request |
| Q9 | `#172` is edited to add `.github/workflows/java.yml`, filtered on `java/**`, the four shared folders and its own file, instead of a job in `ci.yml`. | Not started yet (blocked by `#171`), so the change costs nothing |
| Q5, Q10 | `AGENTS.md` (Conventions), `TEST.md` section 3.2 (TLC only when `model/` changes; each implementation adds its own filtered workflow) are reworded in the same pull request as the workflows. No ADR, no glossary change. | Easy to reverse; no domain term |

## Draft ticket (for the ticketing session to take or change)

| Role | Ticket | Blocked by |
| :- | :- | :- |
| none (CI) | Split `ci.yml`: move `tlc`, `rust` and `ada-test`/`ada-prove` unchanged into `tlc.yml`, `rust.yml` and `ada.yml` with the paths of Q3, Q6 and Q7 on `pull_request` and `push` to `main`; keep `safetycheck` in `ci.yml`; reword `AGENTS.md` and `TEST.md` section 3.2 (Q10). Done when each workflow runs on a pull request touching its paths and is skipped on one that does not. | — |
