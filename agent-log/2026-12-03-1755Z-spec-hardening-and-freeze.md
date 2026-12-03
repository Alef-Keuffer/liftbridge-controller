# Spec hardening, TLA+ pre-freeze gate and pure-safety checker boundary

- **Who:** Alef, oracles
- **Tools:** T3 Code (Antigravity, Gemini 4 Neon); `mattpocock-skills:grilling` (invoked as `$mattpocock-skills:grill-with-docs`)
- **Goal:** Stop recurring protocol/race ADRs (ADR-0006, 0009, 0010, 0011) and follow-up ticket churn (#76 spawning #82–#86) before building Rust, Java and Ada
- **Context given:** `GLOSSARY.md`, `SPEC.md`, `TEST.md`, ADR-0006, ADR-0009, ADR-0010, PR #81 (ADR-0011), PR #87 (#76), issues #82–#86 and #88–#91
- **Prompt (summary):** Grill why design bugs and follow-up issues keep popping up, whether the spec can be structured more formally, whether our properties are complete, and whether the system itself can be simplified further.
- **Outcome:** Accepted. Recorded Q1–Q18 in [docs/grilling/2026-12-03-spec-hardening-and-freeze.md](../docs/grilling/2026-12-03-spec-hardening-and-freeze.md) and [docs/adr/0012-tla-model-and-safety-only-checker.md](../docs/adr/0012-tla-model-and-safety-only-checker.md); updated `AGENTS.md` and `docs/agents/triage-labels.md`. Identified missing safety property P14 (road light green only while barriers are confirmed up, closing D13's gap). Closed PR #87, `#76`, and `#82`–`#86` as `wontfix`; filed the TLA+ pre-freeze gate ticket and updated `#88`–`#91` to run in one consolidated pass before freezing `SPEC.md` and `scenarios/`.
