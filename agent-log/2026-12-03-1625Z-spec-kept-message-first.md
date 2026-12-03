# SPEC.md and TEST.md: the kept message goes first (Q20)

- **Who:** Alef Keuffer, oracles (documentation phase)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:implement` and `mattpocock-skills:code-review` (two review sub-agents, standards and spec)
- **Goal:** Issue #74, section "After Q20", added to its open PR #78
- **Context given:** issue #74; `AGENTS.md`, `GLOSSARY.md`, `SPEC.md`, `TEST.md`; Q20 of the [grilling record on the span controller's wait](../docs/grilling/2026-12-03-span-controller-wait.md) and [ADR-0010](../docs/adr/0010-road-keeps-its-minimum-open-time.md); the scenario files. No implementation folder was opened.
- **Prompt (summary):** `/implement #74 as oracles`. The first part of #74 was already in PR #78, so this session took only the Q20 follow-up, on #78's branch.
- **Outcome:** Accepted, pending review by another member. SPEC.md: M2's T12 and T20 go into the choice with no action, T24 sends `Request` then `Release`, T25 `Release`; M3's T30 is internal in `RiverHolds` and `Lowering`, `Down` takes `StopTimer` into the choice, T34 sends `Revoke` then `Granted(Road)`, T17 `Granted(Road)`; M1's T31 is internal in `Closed` too; new D20; A2, E3, D3 (row and protocol bullets), D18 and Figure 3's text follow the new order. TEST.md: S7 and S15's text, S7, S9 and S11's transitions, and the notes on where T30 and T31 are first taken. `scenarios/s15_span_stuck_lowering.txt`: comment only. Expected logs left to #75.
- **Where it was wrong:** the first pass left D3's row unchanged, cited D20 for the order of every action, and wrote a D20 rationale and two M2 and M3 sentences that were unclear; all fixed after review.
- **Caught by:** the two review sub-agents.
