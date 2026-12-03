# Decision to start the channel at the boat signal

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** remove AS6, so that a slow boat cannot have the span lowered on it
- **Context given:** SPEC.md, GLOSSARY.md, ADR-0009, the grilling records of the boat give-up and of dropping the clearance time
- **Prompt (summary):** "If AS6 is broken the span will lower on top of a boat. That is not acceptable. We should do something similar to what we did to AS7."
- **Outcome:** accepted. [Grilling record](../docs/grilling/2026-12-03-channel-starts-at-boat-signal.md), Q1 to Q9; [ADR-0011](../docs/adr/0011-channel-starts-at-boat-signal.md), and one line in ADR-0009; GLOSSARY.md starts the channel at the boat signal and drops **Channel clearance time**. SPEC.md, TEST.md, the scenarios and `safetycheck/` change in tickets.
- **Where it was wrong:** it first asked whether a broken boat signal should be a fault without saying why `SignalRed` could fail to come; the owner asked, and the answer (only a broken signal) settled it as an exclusion.
- **Caught by:** the owner, in the session
- **Harness fix:** none
