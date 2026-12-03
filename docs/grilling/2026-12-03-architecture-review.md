# Grilling record: architecture review of the checkers

Held on 2026-12-03 with `mattpocock-skills:improve-codebase-architecture` and `mattpocock-skills:grilling` in T3 Code (Claude Code). The review looked at `safetycheck/`, the only source that had changed recently (`tracecheck/` is copied unchanged from the airlock), and at how the three implementations (ADR-0007) will check their logs. Its decisions are recorded in [ADR-0008](../adr/0008-one-python-step-checks-every-implementation.md).

**The problem.** Four candidates came out of the review:
- **A.** Each of safetycheck's seven property checks rebuilds its own part of the bridge from the log, with two meanings of the span's position: P1's "not down" (from `Out(Span, Motor(Raise))` to `In(Span, Down)`) and P3's "raised" (from `In(Span, Raised)` to `Out(Span, Motor(Lower))`).
- **B.** The hand-made logs that break each property live as Python strings, so a check in each language (ADR-0005) would retype them, and the agreement ADR-0005 asks for would never be tested.
- **C.** `check(path)` takes only a path, so every test writes a temporary file to reach the logic.
- **D.** Each language's test driver would repeat, as the airlock does, calling tracecheck and safetycheck, the 10 runs of a scenario with alternatives and the tally of their outcomes.

Reopened during the session: whether each language should have its own safety check at all (ADR-0005).

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | safetycheck replays the log once into bridge states, with one span position: `down`, `rising`, `raised` or `lowering`. P1's "not down" and P3's "raised" both come from it. | A. What the checker reports does not change. Reversed: each span message now sets the position, whatever it was before ([checker bug fixes](2026-12-03-checker-bug-fixes.md), Q1). |
| Q2 | Each property is a rule over (state before, message) that returns a violation or nothing. The replay owns every piece of state, the times P7, P9 and P10 need and the controllers that have raised an alarm (P12) included. | A. The give-up keeps SPEC.md's own definition (P7): `In(River, Timeout)` then `Out(River, Signal(Red))`. |
| Q3 | The main check takes the log's lines and a name for its errors; `check(path)` stays as a short function that reads the file. `main` and TEST.md 3.2's commands do not change. | C. Tests stop writing temporary files. |
| Q4 | The languages' checks would not have to copy safetycheck's design. | Made moot by Q12. |
| Q5 | Safety cases as `safetycheck/cases/<name>.actual.txt` with a `<name>.verdict.txt`. | Dropped with B (Q18). |
| Q6 | Safety cases owned by the oracles. | Dropped with B (Q18). |
| Q7 | The test that times every gapless expected log (`timed()`) and checks that it passes stays Python-only; its logs are never written to disk. | They would go stale whenever an expected log changes. |
| Q8 | One central Python script checks every implementation's logs, rather than each test driver calling tracecheck and safetycheck itself. | D, reversed from the first recommendation by the team. Departs from the airlock on purpose. |
| Q9 | Each language's check runs every safety case. | Dropped with B (Q18). |
| Q10 | Safety cases for logs the checker must refuse. | Dropped with B (Q18). |
| Q11 | No new terms in GLOSSARY.md, and no second glossary: the few test-tooling terms (actual log, run, violation log) are defined in TEST.md, section 3. | GLOSSARY.md names the bridge; docs/agents/domain.md: single context. |
| Q12 | No safety check in each language: `safetycheck/` alone checks safety. | Replaces the second half of ADR-0005; see ADR-0008. |
| Q13 | Each implementation's one command (TEST.md 3.2) runs the central script as its last test and fails when it fails. | A local run fails as CI does. |
| Q14 | The central script is a new folder, `scenariocheck/`, next to `tracecheck/` and `safetycheck/`: it pairs the logs, runs `tracecheck.check` and `safetycheck.check`, tallies the alternatives, and reports. tracecheck stays unchanged. | Its only new logic: the pairing, the tally and the report. |
| Q15 | The test driver runs a scenario with alternatives 10 times and writes `<name>.run<k>.actual.txt`, k from 1 to 10; scenariocheck checks every run, reports how often each alternative matched, and fails on fewer than 10 runs. | TEST.md 3.3. |
| Q16 | scenariocheck fails on an expected log with no actual log, and on an actual log with no expected log. | A scenario that silently did not run would otherwise pass. |
| Q17 | `python scenariocheck/scenariocheck.py SCENARIOS ACTUALS`, like tracecheck's `--dir` form; exit 0 if every log passes, 1 if one fails, 2 if a file cannot be read; Python 3.8, standard library only, linted by Ruff, with its own tests on CI. | |
| Q18 | Drop B: the violation logs stay in `test_safetycheck.py`, given as lines (C). | No other checker would read them. |
| Q19 | This session records ADR-0008, a line in ADR-0005, this record and its agent-log entry; TEST.md, AGENTS.md and code change in tickets. | |
| Q20 | Three tickets: (1) TEST.md 3.2 and 3.3 and AGENTS.md, oracles role; (2) A and C, test driver role; (3) `scenariocheck/`, its tests and CI, test driver role. 2 and 3 are independent, both after 1. | Created by the team with `/to-tickets`. |
