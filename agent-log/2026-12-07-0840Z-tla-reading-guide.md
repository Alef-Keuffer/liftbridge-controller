# A way to read the TLA+ model without learning TLA+

- **Who:** Alef Keuffer, documentation (not a bridge ticket)
- **Tools:** T3 Code (Grok 4.7); no skill
- **Goal:** show the team the protocol in `model/LiftBridge.tla` when nobody writes TLA+
- **Context given:** `model/LiftBridge.tla`, `model/LiftBridge.cfg`, `SPEC.md` Figures 3 to 6 and section 2.2, [ADR-0012](../docs/adr/0012-tla-model-and-safety-only-checker.md), `site/s1.html`, `.github/workflows/ci.yml`
- **Prompt (summary):** asked whether the TLA+ can be visualized, because none of the members know TLA+
- **Outcome:** accepted. [docs/tla-reading.md](../docs/tla-reading.md) points at Figures 4 to 6 and at [site/s1.html](../site/s1.html) as the pictures, maps one transition (`T3`) onto its operator, and says how to read a TLC counterexample. [docs/tla-walkthrough.html](../docs/tla-walkthrough.html) steps through a boat passing, a car still on the span, and a boat that turns back, naming the operator and the five booleans at each step. No third state diagram and no generator (ADR-0012). Nothing was copied from the airlock.
