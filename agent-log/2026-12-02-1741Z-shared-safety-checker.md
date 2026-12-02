# Add the shared Python safety checker

- **Who:** Alef Keuffer, test driver role (the shared checker is test tooling; no controller code exists)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement`, `mattpocock-skills:tdd` and `mattpocock-skills:code-review`
- **Goal:** Issue #11: a shared Python checker, next to tracecheck, that reads an actual log whole and reports every violation of the safety properties (D10, ADR-0005).
- **Context given:** the issue, AGENTS.md, GLOSSARY.md, SPEC.md (sections 2.2 and 3.1), TEST.md, ADR-0005, the scenarios and their expected logs, `tracecheck/`, and the airlock's P1 check (`both_doors_open` in `reference/airlock/rust/tests/airlock_test.rs`). Stacked on PR #34 (issue #10), whose P12 and fault scenarios it checks.
- **Prompt (summary):** `/implement #11, stacked on #34`.
- **Outcome:** corrected; [`safetycheck/safetycheck.py`](../safetycheck/safetycheck.py) checks P1 to P3, P7, P9, P10 and P12 over each whole log, which is every safety property of SPEC.md, section 2.2. The issue names only P1 and P2, but TEST.md, section 3.2, asks for all of them. It names the property and the line of each violation, and rejects a line that is not in SPEC.md's table of the messages. It runs as `python safetycheck/safetycheck.py --dir <implementation>/target/scenarios`; its exit codes are those of tracecheck. [`safetycheck/test_safetycheck.py`](../safetycheck/test_safetycheck.py) (`python -m unittest discover safetycheck`) passes every expected log with no gap: the 14 gapless logs, S1 included, each line timed as early as its `after` bounds and timers allow. It also fails hand-made logs that break each property. TEST.md, section 3.2, says how to run both.
- **Copied:** `.gitignore` from `reference/airlock/.gitignore`, unchanged. The checker lives in `safetycheck/`, a sibling of `tracecheck/`, so that `tracecheck/` holds only the airlock's copy; it imports `TIME` from `tracecheck.py`, which stays unchanged. It was first put inside `tracecheck/`, and moved there in review. The shape of the P1 check (state updated line by line, a violation reported where it happens) follows the airlock's `both_doors_open`. The airlock checks one property for two doors that are alike. Here the road and the river are not alike, so each property is checked on its own.
- **Where it was wrong:**
  - The first timing helper put every line of an expected log with no `after` bounds at 0 ms, so P10 failed on six correct expected logs.
  - The checker failed P10 on an `Out(Road, Release)` with no road light red before it, a rule SPEC.md does not state.
  - It accepted received copies (`In(Span, Request)`), which SPEC.md, section 3.1, leaves out of the actual log.
  - It stopped at the first unreadable file in `--dir`.
- **Caught by:** the test that runs every gapless expected log for the first; the spec review sub-agent for the others.
- **Harness fix:** the helper also times each `Timeout` no sooner than its `StartTimer` (D15). The three checker faults are fixed, each with a test.
