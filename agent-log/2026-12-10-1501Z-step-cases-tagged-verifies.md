# Ada Step contract cases tagged with Verifies:

- **Who:** Alef Keuffer; controller role (Ada)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** #234, tag the `Step` postcondition cases of the road, river and span controller specs with `Verifies:` (grilling Q11, `docs/grilling/2026-12-10-player-traceability.md`)
- **Context given:** issue #234; AGENTS.md, `ada/AGENTS.md`; the grilling record's Q11 and Q12; `site/capture.py`'s tag parsing
- **Prompt (summary):** implement #234 as controller, test first, run every test and the linter, review the diff since `main` and fix the findings, then open the PR.
- **Outcome:** accepted. Each labelled `Contract_Cases` branch of `Step` in `ada/src/system/road_controller.ads`, `river_controller.ads` and `span_controller.ads` now ends its comment block with `--  Verifies: <ids>`, the ids its label names: the transition ids (`T12_T24` gives `T12, T24`; `T31a-T31c` gives `T31`, as SPEC.md has no sub-ids) plus any ids after `;` in the label. That is 35 transition cases, plus the three `others` cases (`D6, D14`; river `D14`), which the review asked for since SPARK proves them too. Comments only: 38 added lines, no contract or code change. The red/green check was a throwaway script that parsed each label and compared it with its tag (35 bad, then 0); no lasting test, since the consumer is `capture.py` (ticket #236, test driver role). `alr test`: 33 AUnit tests pass, 2720 proof checks proved, scenariocheck ok; Ruff clean; Python and node tests pass. Nothing was copied from the airlock.
- **Where it was wrong:** the ticket and Q11 count 29 cases (road 12, river 9, span 8); the code has 35 (road 13, river 13, span 9). All were tagged; the grilling record is left as it is, for its owners to correct.
- **Caught by:** the throwaway check's count, then the spec review.
