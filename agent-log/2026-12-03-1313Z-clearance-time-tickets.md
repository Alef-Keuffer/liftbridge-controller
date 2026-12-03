# Tickets for dropping the clearance time

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:to-tickets`
- **Goal:** turn the grilling record on dropping the clearance time into tickets
- **Context given:** [grilling record](../docs/grilling/2026-12-03-drop-clearance-time.md), [ADR-0009](../docs/adr/0009-span-sensor-starts-at-road-light.md), SPEC.md, TEST.md, `scenarios/`, `safetycheck/`, open issues #25, #31, #47
- **Prompt (summary):** `/to-tickets` on the grilling record.
- **Outcome:** accepted. Three tickets: #51 (oracles: SPEC.md, GLOSSARY.md, TEST.md), #52 (test driver: the checker stops checking P10, blocked by #51), #53 (oracles: expected logs, blocked by #51 and #52, since the checker's tests run every gapless expected log). Comments on #25, #31 and #47 note the scope ADR-0009 removes from them.
