# A showcase frontend for the Ada/SPARK implementation, decided

- **Who:** Alef Keuffer, test driver (Ada)
- **Tools:** T3 Code (Claude Code harness), Claude Opus 5.5; `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` (Matt Pocock's skills plugin)
- **Goal:** decide how to build a frontend that showcases the Ada/SPARK implementation (no issue yet)
- **Context given:** `AGENTS.md`, `ada/AGENTS.md`, `site/`, `.github/workflows/pages.yml` and `tlc.yml`, `ada/src/driver/bridge_main.adb` and `log_writer.adb`, `scenarios/s1_main.*`, `tracecheck/tracecheck.py`, `model/LiftBridge.tla` and `.cfg`, ADR-0014
- **Prompt (summary):** "Could we build a frontend to the Ada SPARK implementation so we can showcase the project?", grilled in six rounds; the owner added traceability to the code and to the TLA+ model.
- **Outcome:** accepted. [ADR-0015](../docs/adr/0015-showcase-replays-captured-runs.md) and the [grilling record](../docs/grilling/2026-12-09-showcase-frontend.md), Q1–Q23: a static replay player for captured Ada actual logs with verdicts, per-line traceability to SPEC.md, TLA+, Ada and AUnit, a model page, TLA+ witness and mutant traces, and a local live mode. Five draft tickets; no code, and no change to `SPEC.md`, `scenarios/`, `model/` or GLOSSARY.md.
- **Where it was wrong:** first said the model's state does not map onto the drawing, and that AUnit links did not belong anywhere; both were withdrawn (the model keeps physical variables; AUnit links belong in the id panel).
- **Caught by:** the owner's questions in the session.
