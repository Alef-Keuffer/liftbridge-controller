# Model checking page with TLC witnesses and the broken barrier rule

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code, Claude Code (Claude Opus 5.5), skills `implement` (user), `mattpocock-skills:tdd`, `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** #306, Showcase 16/34: explore TLC witnesses and a broken barrier rule.
- **Context given:** AGENTS.md, issue #306, ADR-0015, ADR-0016, the grader experience grilling record, `overview/`, `simulation/`, the Classic `site/model.html` and the player's model mode.
- **Prompt (summary):** Implement #306 as test driver, then open its pull request.
- **Outcome:** Accepted. New `verification/model.html` in the redesign, outside the Pages artifact, built by `pages/offline.py`: the captured TLC run's invariants, properties, counts, date and revision, each name opening its captured source; untimed steps through BoatPasses and SpanFault (witnesses on the unchanged model) and BrokenBarriers (mutant), drawn from the physical variables, with each controller's variables and the changed ones per step, the mutated action marked, and `Inv_Phys_P1` failing at the last step (P1, J2). Traces and the model run show their own capture revisions. Source inspection returns to the same trace and step. A browser test checks all three traces offline. The report navigation now marks Verification on this page, and Overview links to it. No controller, model, specification or capture changed. Reused `overview/shared.js`'s drawing, `overview/inspector.js` and `SourceCore.modelRows`; no airlock material copied.
