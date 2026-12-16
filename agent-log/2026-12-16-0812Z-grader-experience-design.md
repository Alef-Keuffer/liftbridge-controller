# Grader experience design

- **Who:** Alef Keuffer, test driver (Ada/SPARK showcase)
- **Tools:** T3 Code, Codex GPT-6.3-astra, local skills `grill-with-docs`, `grilling` and `domain-modeling` from `~/.agents/skills/`
- **Goal:** Agree on a redesign for independent grading and oral demonstration before creating tickets in a separate session.
- **Context given:** GLOSSARY.md, SPEC.md, TEST.md, assignment, ADR-0007 and ADR-0015, earlier site decisions, captured runs, retrospective, agent entries and Pages workflow.
- **Prompt (summary):** Interview the student about the redesign, preserve the current site as a fallback and merge the confirmed record into main.
- **Outcome:** Accepted [61 decisions and the handoff](../docs/grilling/2026-12-16-grader-experience.md) and [ADR-0016](../docs/adr/0016-separate-execution-and-process-evidence.md). The design connects S5 to P1, P4, T5 and T6 and distinguishes the observed S3 outcomes from the permitted ones. All 186 shared Python and 147 Node tests passed, as did Ruff and tracecheck compilation. No airlock material copied.
- **Where it was wrong:** The initial process outline assumed student role rotation from ADR-0007.
- **Caught by:** Alef clarified that ownership stayed with each student. Q29a distinguishes the intended arrangement from actual practice.
