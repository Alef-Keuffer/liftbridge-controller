# Decided how to make `ada/` gold everywhere: five tickets after #191

- **Who:** Alef Keuffer (`Alef-Keuffer`), test driver (planning only; no code written)
- **Tools:** Claude Code (Claude Opus 5.5) in T3 Code; `mattpocock-skills:grill-me`, `mattpocock-skills:grilling`
- **Goal:** Find out whether `ada/` is gold after #191, and plan the tickets for what is not (#135, ADR-0014)
- **Context given:** issues #135, #189–#191; ADR-0014 and `docs/grilling/2026-12-06-ada-spark-throughout.md`; `docs/agents/triage-labels.md`; TEST.md section 3.4; the specs and bodies in `ada/src/`
- **Prompt (summary):** Asked whether the Ada/SPARK implementation is gold after #191, then grilled on the ticket for the rest.
- **Outcome:** Accepted. After #191, `Log_Writer`, `Run_Context`, the `Bridge` endpoints and `Start`, `Environment.Run` and `Bridge_Main` are still silver. Record: `docs/grilling/2026-12-09-ada-gold-everywhere.md`, with five test driver tickets (A `Log_Writer`, B1 `Run_Context`, B2 `Bridge`, C1 `Bridge_Main` parsing, C2 `Environment.Run` and `Bridge_Main`'s sequence) and their blockers. No ADR, glossary, spec, scenario or code change. The tickets are left to `/to-tickets`.
- **Where it was wrong:** First scoped the work to `Log_Writer` only and read ADR-0014's gold list as exhaustive; first drafted C1 to accept any speed in `1 .. 1000` (TEST.md section 3.4 requires a divisor of `1000`) and to give helpers contracts not tied to TEST.md; missed the `Pre` on `Write_Actual_Log` that ties the log to the post-`stop()` silence. Proposed role oracles for this session, though it read implementation code.
- **Caught by:** the owner's answers (Q2: "gold everywhere means gold everywhere"; Q9 and Q10: asked whether these were the contracts that make the most sense); the role, on reread of AGENTS.md.
- **Harness fix:** none.
