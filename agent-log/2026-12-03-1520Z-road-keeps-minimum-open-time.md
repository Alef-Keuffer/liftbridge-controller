# Decided that the road keeps its minimum open time, and that the checker checks every property

- **Who:** Alef Keuffer, oracles (documentation phase)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** Settle three changes proposed in an earlier discussion: who waits between openings (D18), latching unexpected messages (D14), and checking every property in the shared checker
- **Context given:** a handoff note from the earlier discussion; `AGENTS.md`, `GLOSSARY.md`, `SPEC.md`, `TEST.md`; ADR-0002, ADR-0003, ADR-0005, ADR-0008, ADR-0009; `docs/assignment/brief.md` and `kickoff.md`; the grilling record on dropping the clearance time
- **Prompt (summary):** Grill topics A, B and C of the handoff, and record the decisions.
- **Outcome:** Accepted. Q1–Q19: the road keeps its minimum open time and the river asks again at once (M1 `MinOpen`, T30–T34, `BetweenOpenings` and `NEXT_OPENING_DELAY` gone; P4, P8 reworded, `NEXT_BOAT_LIMIT` still 85 s); topic B dropped; the checker extended to P4, P5, P6, P8, P11 and renamed `propertycheck/`. Recorded [ADR-0010](../docs/adr/0010-road-keeps-its-minimum-open-time.md), a closing line in ADR-0008, and the [grilling record](../docs/grilling/2026-12-03-span-controller-wait.md) with three tickets. No SPEC.md, TEST.md, scenario or code change.
- **Where it was wrong:** The handoff placed the wait in the span controller; the agent proposed the road instead, which the owner took. Its questions first used `CLEARANCE_TIME`, the `Clearing` state and 88 s, withdrawn by ADR-0009 earlier the same day.
- **Caught by:** the agent, rereading `docs/` before writing the record; the record states the decisions after ADR-0009.
