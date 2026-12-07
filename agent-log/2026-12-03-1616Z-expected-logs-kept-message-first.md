# Expected logs: the kept message goes first (Q20)

- **Who:** Alef Keuffer, oracles (documentation phase)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:implement` and `mattpocock-skills:code-review` (two review sub-agents, standards and spec)
- **Goal:** Issue #75, section "After Q20", added to its open PR #80
- **Context given:** issue #75 and PR #80; `AGENTS.md`, `SPEC.md` and `TEST.md` as changed by #74 after Q20; Q20 of the [grilling record on the span controller's wait](../docs/grilling/2026-12-03-span-controller-wait.md); the scenario files and expected logs; `tracecheck/README.md`. No implementation folder was opened.
- **Prompt (summary):** `/implement #75 as oracles`. The first part of #75 was already in PR #80, so this session took only the Q20 follow-up, on #80's branch, after merging #74's branch into it (one conflict in TEST.md's S9 to S11 rows: #74's rows kept, with #75's file name `s10_arrives_min_open`).
- **Outcome:** Proposed, pending approval in review by another member (AGENTS.md). S7, S8, S9 and S15 are gapless again: the river logs `Request` then `Release` (T24), and the span controller `Revoke` then `Granted(Road)` (T34), so each line follows its cause and no two controllers log at the same moment. The Verifies headers name T30 in `RiverHolds` (S7, S8, S15) or `Lowering` (S9), T31 in `Closed` (S7, S8, S9), and D20. In S15 the span's timeout is now bounded from its own `StartTimer`. The four logs now enter the safety checker's own tests of gapless expected logs.
- **Where it was wrong:** the `Revoke` line's comment named only the road's T31, not T34; fixed after review.
- **Caught by:** the standards review sub-agent. The agent's own check: actual logs timed from the four expected logs pass tracecheck and safetycheck, and S7 with `Release` before `Request`, or `Granted(Road)` before `Revoke`, fails tracecheck.
