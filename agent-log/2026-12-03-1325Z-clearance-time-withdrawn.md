# The clearance time withdrawn from SPEC.md and TEST.md

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** withdraw the clearance time from SPEC.md, GLOSSARY.md and TEST.md, issue #51
- **Context given:** issue #51, [ADR-0009](../docs/adr/0009-span-sensor-starts-at-road-light.md), the [grilling record](../docs/grilling/2026-12-03-drop-clearance-time.md), SPEC.md, TEST.md, GLOSSARY.md, the scenario files (not the expected logs' content beyond their inputs); no implementation folder
- **Prompt (summary):** `/implement #51`; the session asked for its role, and was told oracles.
- **Outcome:** accepted. SPEC.md: `CLEARANCE_TIME`, `Clearing` and T21 removed, so T3 lowers the barriers with the red; P10 and AS7 kept as "withdrawn (ADR-0009)" rows; A3 rewritten with the message-order clause, which section 3.1 also states; X10 added; `BOAT_WAIT_LIMIT` = 30 s and `NEXT_BOAT_LIMIT` = 85 s, P4's worst case without the clearance step; Figures 1, 3 and 4 and D13 updated. TEST.md: S6 withdrawn; S1 and S12's text, S1's transitions, the list of transitions per controller and section 3.2's property list without the clearance time; `car_reach` and `CAR_REACH` removed. GLOSSARY.md already matched ADR-0009, so it is unchanged.
- **Where it was wrong:** the ticket did not say that S11's second boat, at 54 s, now arrives after the road has reopened (the opening ends 3 s sooner), so S11 would no longer test what it says. Its input in TEST.md moves to 51 s, while the barriers rise (49 s to 53 s); the scenario file and its expected log follow in #53.
- **Caught by:** recomputing every scenario's timeline with the clearance time gone.
