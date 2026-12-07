# Decision to drop the clearance time

- **Who:** Alef Keuffer, with Diogo Ferreira; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** drop AS7 by moving the span sensor to the road light
- **Context given:** SPEC.md, GLOSSARY.md, docs/grilling/, the agent-log entry of issue #9, `safetycheck/`
- **Prompt (summary):** "We want to drop AS7. We're thinking of moving the sensor to be with the road light such that there's no space between road barrier and the span."
- **Outcome:** accepted. [Grilling record](../docs/grilling/2026-12-03-drop-clearance-time.md), Q1 to Q8; [ADR-0009](../docs/adr/0009-span-sensor-starts-at-road-light.md); GLOSSARY.md drops **Clearance time** and places the road light at the span's edge. SPEC.md, TEST.md, the scenarios and `safetycheck/` change in tickets.
- **Where it was wrong:** it first proposed replacing AS7 with a new assumption on the order of the road hardware's reports; the owner pointed out that the sensor sees the car at once, and the order already follows from the road hardware being one thread with one queue (SPEC.md, section 3.1).
- **Caught by:** the owner, in the session
- **Harness fix:** none
